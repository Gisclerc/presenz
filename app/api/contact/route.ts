import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { ensureContactTables } from "@/lib/admin";
import { sendContactNotificationEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const body = rawBody as Record<string, unknown>;

  // Hidden spam honeypot — silently accept without storing or emailing
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return NextResponse.json({ success: true }, { status: 200 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";

  if (name.length < 2 || name.length > 120) {
    return NextResponse.json(
      { error: "Please enter your name (2–120 characters)." },
      { status: 400 }
    );
  }

  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  if (subject.length < 2 || subject.length > 200) {
    return NextResponse.json(
      { error: "Please enter a subject (2–200 characters)." },
      { status: 400 }
    );
  }

  if (description.length < 10 || description.length > 4000) {
    return NextResponse.json(
      { error: "Please enter a message description (10–4000 characters)." },
      { status: 400 }
    );
  }

  try {
    await ensureContactTables();

    // DB rate limit: max 5 messages per email within 10 minutes
    const rateRes = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM presenz_contact_messages
       WHERE email = $1 AND created_at > now() - interval '10 minutes'`,
      [email]
    );

    if ((rateRes.rows[0]?.count ?? 0) >= 5) {
      return NextResponse.json(
        {
          error:
            "Too many messages sent recently. Please wait a few minutes and try again.",
        },
        { status: 429 }
      );
    }

    // Attach signed-in Better-Auth user ID if present (non-fatal for guests)
    let userId: string | null = null;
    try {
      const session = await auth.api.getSession({ headers: await headers() });
      userId = session?.user?.id ?? null;
    } catch {
      userId = null;
    }

    const insertRes = await pool.query<{ id: string; created_at: string }>(
      `INSERT INTO presenz_contact_messages (user_id, name, email, subject, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, created_at`,
      [userId, name, email, subject, description]
    );

    const created = insertRes.rows[0];
    let notificationSent = false;
    let notificationError: string | null = null;

    try {
      const emailRes = await sendContactNotificationEmail({
        messageId: created.id,
        name,
        email,
        subject,
        description,
      });
      notificationSent = emailRes.sent;
      notificationError = emailRes.error ?? null;
    } catch (emailErr) {
      notificationSent = false;
      notificationError =
        emailErr instanceof Error
          ? emailErr.message
          : "Notification send failed";
    }

    await pool.query(
      `UPDATE presenz_contact_messages
       SET notification_sent = $1, notification_error = $2, updated_at = now()
       WHERE id = $3`,
      [notificationSent, notificationError, created.id]
    );

    return NextResponse.json(
      {
        success: true,
        id: created.id,
        notificationSent,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[api/contact] Failed to store contact message:", err);
    return NextResponse.json(
      { error: "Unable to send your message right now. Please try again." },
      { status: 500 }
    );
  }
}
