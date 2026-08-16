/**
 * Presenz — Readiness Score API Route
 * Migration 2026-08-09: Replaced Clerk auth() + Supabase with Better-Auth + Drizzle
 */
import { auth } from "@/lib/auth";
import { db, presenzUserProfiles } from "@/lib/db";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { score } = body;

    if (typeof score !== "number" || score < 0 || score > 100) {
      return NextResponse.json(
        { error: "Invalid score. Must be 0-100" },
        { status: 400 }
      );
    }

    const [data] = await db
      .insert(presenzUserProfiles)
      .values({ clerkUserId: userId, readinessScore: score.toString() })
      .onConflictDoUpdate({
        target: presenzUserProfiles.clerkUserId,
        set: { readinessScore: score.toString() },
      })
      .returning({ readinessScore: presenzUserProfiles.readinessScore });

    return NextResponse.json({
      success: true,
      readiness_score: data?.readinessScore ?? score,
    });
  } catch (err) {
    console.error("Readiness POST error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
