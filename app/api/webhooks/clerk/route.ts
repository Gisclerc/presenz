/**
 * Presenz — Clerk Webhook (DEPRECATED)
 * Migration 2026-08-09: Clerk has been replaced by Better-Auth.
 *
 * This endpoint is intentionally disabled. User lifecycle events
 * (user creation, org joining, EDU detection) are now handled by
 * Better-Auth hooks in lib/auth.ts.
 *
 * This file is kept as a tombstone to prevent 404 errors if Clerk
 * still tries to ping this endpoint during the transition period.
 * Once Clerk is fully decommissioned, delete this file.
 */

import { NextResponse } from "next/server";

export async function POST() {
  console.warn("[clerk-webhook] This endpoint is deprecated. Presenz has migrated to Better-Auth.");
  return NextResponse.json(
    { status: "deprecated", message: "Clerk webhook disabled — migrated to Better-Auth" },
    { status: 200 } // 200 so Clerk doesn't retry
  );
}

export async function GET() {
  return NextResponse.json({
    status: "deprecated",
    message: "Presenz has migrated from Clerk to Better-Auth",
  });
}
