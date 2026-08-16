import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

// ─────────────────────────────────────────────────────────────────────────────
// Stripe Webhook Handler — Presenz
// WFO | JDV Labs | Sprint 1 Phase B
//
// Handles billing state machine events:
//   - checkout.session.completed → update user plan in presenz_user_profiles
//   - customer.subscription.deleted → downgrade user to free plan
//   - customer.subscription.updated → sync plan changes
//
// Webhook verification uses STRIPE_WEBHOOK_SECRET env var.
// Get signing secret from: Stripe Dashboard → Webhooks → Signing Secret
// ─────────────────────────────────────────────────────────────────────────────

// Plan mapping: Stripe price IDs → Presenz plan tiers
// TODO: Replace with actual price IDs from Stripe Dashboard
const STRIPE_PRICE_TO_PLAN: Record<string, string> = {
  // price_ready_monthly: "ready",
  // price_pro_monthly: "pro",
  // price_enterprise_monthly: "enterprise",
  // Add actual price IDs here
};

// Default plan when price ID is not mapped
const DEFAULT_PAID_PLAN = "ready";

type StripePlanTier = "free" | "ready" | "pro" | "enterprise";

function getPlanFromPriceId(priceId: string): StripePlanTier {
  return (STRIPE_PRICE_TO_PLAN[priceId] as StripePlanTier) ?? DEFAULT_PAID_PLAN;
}

// Migration 2026-08-09: Uses pg pool adapter (formerly getSupabaseAdmin — renamed to getDb)
// Lightweight query builder shim to minimize code changes in this file
type QueryResult = { data: Record<string,unknown> | null; error: { message: string } | null };
type QueryArrayResult = { data: Record<string,unknown>[] | null; error: { message: string } | null };

function getDb() {
  // Returns a minimal Supabase-API-compatible wrapper over the pg pool
  // Only implements the methods used in this file
  function makeQuery(table: string) {
    let _select = "*";
    let _wheres: string[] = [];
    let _vals: unknown[] = [];
    let _upsertConflict = "";

    const q = {
      select(cols: string) { _select = cols; return q; },
      eq(col: string, val: unknown) {
        _wheres.push(`${col} = $${_vals.length + 1}`);
        _vals.push(val);
        return q;
      },
      update(data: Record<string, unknown>) {
        const sets = Object.entries(data)
          .filter(([k]) => k !== "updated_at")
          .map(([k]) => { _vals.push(data[k]); return `${k} = $${_vals.length}`; });
        sets.push("updated_at = now()");
        return {
          eq(col: string, val: unknown) {
            _vals.push(val);
            return {
              async then(resolve: (v: QueryResult) => void) {
                try {
                  await pool.query(`UPDATE ${table} SET ${sets.join(", ")} WHERE ${col} = $${_vals.length}`, _vals);
                  resolve({ data: null, error: null });
                } catch (err) {
                  resolve({ data: null, error: { message: String(err) } });
                }
              }
            };
          }
        };
      },
      async upsert(data: Record<string, unknown>, opts?: { onConflict?: string }) {
        const cols = Object.keys(data);
        const vals = Object.values(data);
        const phs = cols.map((_,i)=>`$${i+1}`);
        const conflict = opts?.onConflict || "id";
        const updates = cols.filter(c=>c!==conflict).map(c=>`${c} = EXCLUDED.${c}`);
        try {
          await pool.query(
            `INSERT INTO ${table} (${cols.join(",")}) VALUES (${phs.join(",")})
             ON CONFLICT (${conflict}) DO UPDATE SET ${updates.join(",")}`,
            vals
          );
          return { data: null, error: null };
        } catch (err) {
          return { data: null, error: { message: String(err) } };
        }
      },
      async single(): Promise<QueryResult> {
        const where = _wheres.length ? `WHERE ${_wheres.join(" AND ")}` : "";
        try {
          const res = await pool.query(`SELECT ${_select} FROM ${table} ${where} LIMIT 1`, _vals);
          return { data: res.rows[0] || null, error: null };
        } catch (err) {
          return { data: null, error: { message: String(err) } };
        }
      }
    };
    return q;
  }
  return {
    from(table: string) { return makeQuery(table); }
  };
}

async function verifyStripeSignature(req: Request): Promise<Record<string, unknown> | null> {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error("[stripe-webhook] STRIPE_WEBHOOK_SECRET not set");
    return null;
  }

  const stripeSignature = req.headers.get("stripe-signature");

  if (!stripeSignature) {
    console.error("[stripe-webhook] Missing stripe-signature header");
    return null;
  }

  const body = await req.text();

  // Parse the Stripe-Signature header
  // Format: t=timestamp,v1=signature1,v1=signature2
  const sigParts: Record<string, string[]> = {};
  for (const part of stripeSignature.split(",")) {
    const [key, val] = part.split("=", 2);
    if (!sigParts[key]) sigParts[key] = [];
    sigParts[key].push(val);
  }

  const timestamp = sigParts["t"]?.[0];
  const signatures = sigParts["v1"] ?? [];

  if (!timestamp || signatures.length === 0) {
    console.error("[stripe-webhook] Malformed stripe-signature header");
    return null;
  }

  // Validate timestamp is within 5 minutes (prevent replay attacks)
  const now = Math.floor(Date.now() / 1000);
  const ts = parseInt(timestamp, 10);
  if (Math.abs(now - ts) > 300) {
    console.error("[stripe-webhook] Timestamp too old — possible replay attack");
    return null;
  }

  // Compute expected signature: HMAC-SHA256(timestamp + "." + body, webhookSecret)
  const crypto = await import("crypto");
  const toSign = `${timestamp}.${body}`;
  const expectedSig = crypto
    .createHmac("sha256", webhookSecret)
    .update(toSign)
    .digest("hex");

  const isValid = signatures.some((sig) => {
    try {
      return crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expectedSig, "hex"));
    } catch {
      return false;
    }
  });

  if (!isValid) {
    console.error("[stripe-webhook] Signature verification failed");
    return null;
  }

  return JSON.parse(body) as Record<string, unknown>;
}

async function handleCheckoutCompleted(event: Record<string, unknown>): Promise<void> {
  const session = event.data as Record<string, unknown>;
  const sessionData = session.object as Record<string, unknown>;

  const customerId = sessionData.customer as string;
  const customerEmail = sessionData.customer_email as string;
  const subscriptionId = sessionData.subscription as string;
  const clientReferenceId = sessionData.client_reference_id as string; // Clerk user ID if passed

  console.log(`[stripe-webhook] checkout.session.completed — customer: ${customerId}, email: ${customerEmail}`);

  // Determine plan tier from line items
  // For simplicity, we'll get it from metadata or default to "ready"
  const metadata = sessionData.metadata as Record<string, string> | null;
  const planTier = (metadata?.plan_tier as StripePlanTier) ?? DEFAULT_PAID_PLAN;

  const supabase = getDb();

  // Find user by user ID (preferred) or email
  let query = supabase.from("presenz_user_profiles").select("id, clerk_user_id");

  if (clientReferenceId) {
    query = supabase
      .from("presenz_user_profiles")
      .select("id, clerk_user_id")
      .eq("clerk_user_id", clientReferenceId);
  } else if (customerEmail) {
    query = supabase
      .from("presenz_user_profiles")
      .select("id, clerk_user_id")
      .eq("email", customerEmail);
  } else {
    console.error("[stripe-webhook] No client_reference_id or customer_email — cannot find user");
    return;
  }

  const { data: profile, error: fetchError } = await query.single();

  if (fetchError || !profile) {
    console.error("[stripe-webhook] User profile not found for checkout:", fetchError?.message);
    return;
  }

  // Update user plan
  const { error: updateError } = await supabase
    .from("presenz_user_profiles")
    .update({
      plan_tier: planTier,
      stripe_customer_id: customerId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", profile.id);

  if (updateError) {
    console.error("[stripe-webhook] Failed to update plan:", updateError.message);
    return;
  }

  // Also create/update subscription record if table exists
  if (subscriptionId) {
    await supabase
      .from("presenz_subscriptions")
      .upsert(
        {
          user_profile_id: profile.id,
          stripe_subscription_id: subscriptionId,
          stripe_customer_id: customerId,
          plan_tier: planTier,
          status: "active",
          current_period_start: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "stripe_subscription_id" }
      );
  }

  console.log(`[stripe-webhook] ✅ Plan updated to '${planTier}' for user ${profile.clerk_user_id}`);
}

async function handleSubscriptionDeleted(event: Record<string, unknown>): Promise<void> {
  const subscription = event.data as Record<string, unknown>;
  const subscriptionData = subscription.object as Record<string, unknown>;

  const customerId = subscriptionData.customer as string;
  const subscriptionId = subscriptionData.id as string;

  console.log(`[stripe-webhook] customer.subscription.deleted — subscription: ${subscriptionId}`);

  const supabase = getDb();

  // Find user by stripe_customer_id
  const { data: profile, error: fetchError } = await supabase
    .from("presenz_user_profiles")
    .select("id, clerk_user_id")
    .eq("stripe_customer_id", customerId)
    .single();

  if (fetchError || !profile) {
    console.error("[stripe-webhook] User not found for subscription deletion:", customerId);
    return;
  }

  // Downgrade to free plan
  const { error: updateError } = await supabase
    .from("presenz_user_profiles")
    .update({
      plan_tier: "free",
      updated_at: new Date().toISOString(),
    })
    .eq("id", profile.id);

  if (updateError) {
    console.error("[stripe-webhook] Failed to downgrade plan:", updateError.message);
    return;
  }

  // Update subscription record
  await supabase
    .from("presenz_subscriptions")
    .update({
      status: "canceled",
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_subscription_id", subscriptionId);

  console.log(`[stripe-webhook] ✅ User ${profile.clerk_user_id} downgraded to free plan`);
}

async function handleSubscriptionUpdated(event: Record<string, unknown>): Promise<void> {
  const subscription = event.data as Record<string, unknown>;
  const subscriptionData = subscription.object as Record<string, unknown>;

  const customerId = subscriptionData.customer as string;
  const subscriptionId = subscriptionData.id as string;
  const status = subscriptionData.status as string;

  // Get plan from subscription items
  const items = subscriptionData.items as Record<string, unknown> | null;
  const itemsData = items?.data as Array<Record<string, unknown>> | null;
  const priceId = itemsData?.[0]?.price
    ? (itemsData[0].price as Record<string, string>).id
    : null;

  const planTier = priceId ? getPlanFromPriceId(priceId) : DEFAULT_PAID_PLAN;

  console.log(`[stripe-webhook] customer.subscription.updated — status: ${status}, plan: ${planTier}`);

  if (status !== "active" && status !== "trialing") {
    // Non-active subscription — don't update plan here (deletion event handles cancellations)
    return;
  }

  const supabase = getDb();

  const { data: profile, error: fetchError } = await supabase
    .from("presenz_user_profiles")
    .select("id, clerk_user_id")
    .eq("stripe_customer_id", customerId)
    .single();

  if (fetchError || !profile) {
    console.error("[stripe-webhook] User not found for subscription update:", customerId);
    return;
  }

  const { error: updateError } = await supabase
    .from("presenz_user_profiles")
    .update({
      plan_tier: planTier,
      updated_at: new Date().toISOString(),
    })
    .eq("id", profile.id);

  if (updateError) {
    console.error("[stripe-webhook] Failed to update plan:", updateError.message);
    return;
  }

  await supabase
    .from("presenz_subscriptions")
    .update({
      plan_tier: planTier,
      status,
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_subscription_id", subscriptionId);

  console.log(`[stripe-webhook] ✅ Plan synced to '${planTier}' for user ${profile.clerk_user_id}`);
}

export async function POST(req: Request) {
  console.log("[stripe-webhook] Received webhook event");

  // Verify webhook signature
  const event = await verifyStripeSignature(req);
  if (!event) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const eventType = event.type as string;
  console.log(`[stripe-webhook] Processing event: ${eventType}`);

  try {
    switch (eventType) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event);
        break;

      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(event);
        break;

      case "customer.subscription.updated":
        await handleSubscriptionUpdated(event);
        break;

      default:
        console.log(`[stripe-webhook] Unhandled event type: ${eventType}`);
    }

    return NextResponse.json({ received: true, type: eventType });
  } catch (err) {
    console.error(`[stripe-webhook] Error processing ${eventType}:`, err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
