/**
 * Presenz — User Profile API Route
 * Migration 2026-08-09: Replaced Clerk auth() + Supabase with Better-Auth + Drizzle
 */
import { auth } from "@/lib/auth";
import { db, presenzUserProfiles } from "@/lib/db";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

async function getUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id || null;
}

export async function GET() {
  try {
    const userId = await getUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rows = await db
      .select()
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    return NextResponse.json(rows[0]);
  } catch (err) {
    console.error("Profile GET error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await getUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { full_name, role, primary_goal, active_modules, onboarding_complete, account_type } = body as {
      full_name?: string;
      role?: string;
      primary_goal?: string;
      active_modules?: string[];
      onboarding_complete?: boolean;
      account_type?: "individual" | "enterprise_employee" | "enterprise_admin";
    };

    const profileData: Partial<typeof presenzUserProfiles.$inferInsert> = {
      clerkUserId: userId,
      ...(full_name !== undefined && { fullName: full_name }),
      ...(role !== undefined && { role }),
      ...(primary_goal !== undefined && { primaryGoal: primary_goal }),
      ...(active_modules !== undefined && { activeModules: active_modules }),
      ...(onboarding_complete !== undefined && { onboardingComplete: onboarding_complete }),
      ...(account_type !== undefined && { accountType: account_type }),
    };

    const [data] = await db
      .insert(presenzUserProfiles)
      .values({ clerkUserId: userId, ...profileData })
      .onConflictDoUpdate({
        target: presenzUserProfiles.clerkUserId,
        set: profileData,
      })
      .returning();

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("Profile POST error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
