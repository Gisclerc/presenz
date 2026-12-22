/**
 * Presenz — Readiness Score API Route
 * Direct client score writes are prohibited; scores are computed server-side
 * from completed coaching sessions.
 */
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function POST() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        error:
          "Readiness scores are computed automatically from completed sessions and cannot be set manually.",
      },
      { status: 403 }
    );
  } catch (err) {
    console.error("Readiness POST error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
