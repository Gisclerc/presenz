/**
 * Presenz — Better-Auth Middleware
 * Replaces: @clerk/nextjs clerkMiddleware
 *
 * Protects dashboard routes. Public routes pass through.
 * Better-Auth session validation happens inside each route/layout
 * via auth.api.getSession() — middleware just handles routing/redirects.
 *
 * Migration: 2026-08-09 — Independence Migration
 *
 * NOTE: Better-Auth does not require a provider wrapper in layout.tsx.
 * Session state is read via useSession() hook (client) or
 * auth.api.getSession() (server) — both hit the /api/auth/session endpoint.
 */

import { NextRequest, NextResponse } from "next/server";

// Public paths that don't require authentication
const PUBLIC_PATHS = [
  "/",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
  "/pricing",
  "/platform",
  "/products",
  "/faq",
  "/institutions",
  "/security",
  "/api/auth",        // Better-Auth API routes
  "/api/webhooks",    // Stripe webhook (must remain public)
  "/api/resonance",   // Public character manifest
  "/_next",
  "/favicon.ico",
  "/images",
  "/logo",
  "/og-image",
  "/manifest.json",
  "/apple-touch-icon",
  "/icon-192.png",
  "/icon-512.png",
  "/sitemap.xml",
  "/robots.txt",
  "/about",
  "/contact",
  "/how-it-works",
  "/privacy",
  "/terms",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (pub) => pathname === pub || pathname.startsWith(pub + "/") || pathname.startsWith(pub + "?")
  );
}

async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public paths and API routes through (API routes enforce auth and return JSON 401)
  if (isPublicPath(pathname) || pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // For protected paths (/dashboard/*), check for a Better-Auth session cookie
  // Better-Auth stores session as a signed cookie named "better-auth.session_token"
  const sessionToken =
    request.cookies.get("better-auth.session_token")?.value ||
    request.cookies.get("__Secure-better-auth.session_token")?.value;

  if (!sessionToken) {
    // No session — redirect to sign-in
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("redirect_url", pathname);
    return NextResponse.redirect(signInUrl);
  }

  // Session cookie exists — let the route handle deeper validation
  // (The route/layout will call auth.api.getSession() to fully validate)
  return NextResponse.next();
}

export default middleware;

export const config = {
  matcher: [
    // Protect dashboard routes
    "/dashboard/:path*",
    // Exclude Next.js internals and static files
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
