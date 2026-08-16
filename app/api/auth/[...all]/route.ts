/**
 * Presenz — Better-Auth API Route Handler
 * Replaces: @clerk/nextjs built-in Clerk routes
 *
 * This single catch-all route handles ALL Better-Auth endpoints:
 *   POST /api/auth/sign-up/email
 *   POST /api/auth/sign-in/email
 *   GET  /api/auth/sign-out
 *   GET  /api/auth/session
 *   GET  /api/auth/callback/google
 *   ...and all other Better-Auth internal endpoints
 *
 * Migration: 2026-08-09 — Independence Migration
 */

import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

export const { POST, GET } = toNextJsHandler(auth);
