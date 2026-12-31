/**
 * Presenz — Better-Auth Server Configuration
 * Replaces: @clerk/nextjs (Clerk auth)
 *
 * Migration: 2026-08-09 — Independence Migration
 *
 * Better-Auth docs: https://www.better-auth.com/docs
 * Next.js integration: https://www.better-auth.com/docs/integrations/next-js
 *
 * HOW IT WORKS:
 * - Better-Auth manages its own tables (user, session, account, verification)
 *   in the same PostgreSQL database as Presenz.
 * - presenz_user_profiles.clerk_user_id is populated with the Better-Auth
 *   user.id after the migrate-clerk-users.ts script runs.
 * - The Clerk webhook (app/api/webhooks/clerk/route.ts) is replaced by
 *   Better-Auth hooks (afterSignUp) which handle profile creation natively.
 *
 * ENV VARS REQUIRED:
 *   BETTER_AUTH_SECRET   — random 32+ char string (openssl rand -base64 32)
 *   BETTER_AUTH_URL      — base URL (e.g. https://presenz.tech)
 *   DATABASE_URL         — postgresql://presenz:password@db:5432/presenz
 *   GOOGLE_CLIENT_ID     — from Google Cloud Console
 *   GOOGLE_CLIENT_SECRET — from Google Cloud Console
 */

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "./db";
import { presenzUserProfiles } from "./db/schema";
import { sendPasswordResetEmail } from "./email";
import { eq } from "drizzle-orm";

// Helper: detect .edu email domains
function isEduEmail(email: string): boolean {
  const domain = email.split("@")[1]?.toLowerCase() || "";
  return (
    domain.endsWith(".edu") ||
    domain.endsWith(".edu.au") ||
    domain.endsWith(".ac.uk") ||
    domain.endsWith(".edu.ca")
  );
}

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

export const auth = betterAuth({
  // Database adapter — uses same Drizzle connection as the app
  database: drizzleAdapter(db, {
    provider: "pg",
  }),

  // Base URL for OAuth redirects and email links
  baseURL: process.env.BETTER_AUTH_URL || "https://presenz.tech",

  // Allow apex, www, Vercel production alias, and configured auth URL
  trustedOrigins: [
    "https://presenz.tech",
    "https://www.presenz.tech",
    "https://presenz-beta.vercel.app",
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
  ],

  // Secret for signing sessions and tokens
  secret: process.env.BETTER_AUTH_SECRET,

  // Email/password authentication
  emailAndPassword: {
    enabled: true,
    // Require email verification for new signups
    requireEmailVerification: false, // Set to true when email sending is configured
    async sendResetPassword({ user, url }) {
      try {
        const result = await sendPasswordResetEmail({
          toEmail: user.email,
          toName: user.name,
          resetUrl: url,
        });
        if (!result.sent) {
          console.error(
            "[better-auth] Password reset email failed:",
            result.error || "Unknown email delivery error"
          );
        }
      } catch (err) {
        console.error(
          "[better-auth] Password reset email error:",
          err instanceof Error ? err.message : "Unknown error"
        );
      }
    },
  },

  // Account linking — allow trusted Google OAuth to link smoothly with existing accounts
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
    },
  },

  // Social providers (enabled only when credentials are configured)
  ...(googleClientId && googleClientSecret
    ? {
        socialProviders: {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        },
      }
    : {}),

  // Session configuration
  session: {
    // 30-day session lifetime (matches Clerk's default behavior)
    expiresIn: 60 * 60 * 24 * 30,
    // Update session expiry on activity
    updateAge: 60 * 60 * 24, // refresh if > 1 day old
  },

  // Hooks: replace the Clerk webhook lifecycle
  // Uses databaseHooks.user.create.after — fires whenever a new user row is created
  databaseHooks: {
    user: {
      create: {
        after: async (user: { id: string; email?: string | null; name?: string | null; image?: string | null }) => {
          try {
            const userId: string = user.id ?? "";
            const email: string | null = user.email || null;
            const name: string | null = user.name || null;
            const image: string | null = user.image || null;

            if (!userId) return;

            // Check if profile already exists (idempotent)
            const existing = await db
              .select({ id: presenzUserProfiles.id })
              .from(presenzUserProfiles)
              .where(eq(presenzUserProfiles.clerkUserId, userId))
              .limit(1);

            if (existing.length > 0) return;

            const eduVerified = email ? isEduEmail(email) : false;

            // Check for pending enterprise invitation
            let accountType: "individual" | "enterprise_employee" | "enterprise_admin" =
              "individual";
            let orgId: string | null = null;
            let invitedBy: string | null = null;
            let invitationId: string | null = null;

            if (email) {
              try {
                const { presenzInvitations } = await import("./db/schema");
                const { and } = await import("drizzle-orm");

                const invitations = await db
                  .select()
                  .from(presenzInvitations)
                  .where(
                    and(
                      eq(presenzInvitations.email, email),
                      eq(presenzInvitations.status, "pending"),
                      // expires_at > now() — use raw SQL for timestamptz comparison
                    )
                  )
                  .limit(1);

                const invitation = invitations[0];
                if (invitation && invitation.expiresAt > new Date()) {
                  accountType =
                    invitation.roleInOrg === "admin"
                      ? "enterprise_admin"
                      : "enterprise_employee";
                  orgId = invitation.orgId;
                  invitedBy = invitation.invitedBy;
                  invitationId = invitation.id;
                }
              } catch (invErr) {
                // Non-fatal: invitation lookup failure shouldn't block signup
                console.warn("[better-auth/hook] Invitation lookup failed:", invErr);
              }
            }

            // Create user profile
            const [profile] = await db
              .insert(presenzUserProfiles)
              .values({
                clerkUserId: userId, // Better-Auth user ID goes into this column
                email,
                fullName: name,
                avatarUrl: image,
                accountType,
                orgId: orgId || undefined,
                invitedBy: invitedBy || undefined,
                onboardingComplete: false,
                planTier: accountType.startsWith("enterprise") ? "enterprise" : "free",
                eduVerified,
                readinessScore: "0",
                recruitmentScore: "0",
                developmentScore: "0",
                learningScore: "0",
                activeModules: ["recruitment", "development", "learning"],
              })
              .onConflictDoNothing({ target: presenzUserProfiles.clerkUserId })
              .returning();

            // Mark invitation as accepted
            if (invitationId && profile) {
              const { presenzInvitations } = await import("./db/schema");
              await db
                .update(presenzInvitations)
                .set({
                  status: "accepted",
                  acceptedBy: profile.id,
                  acceptedAt: new Date(),
                })
                .where(eq(presenzInvitations.id, invitationId));
            }

            console.log(
              `[better-auth/hook] Created Presenz profile for ${userId} (${accountType})${eduVerified ? " [EDU]" : ""}`
            );
          } catch (err) {
            // Non-fatal: log and continue. Profile can be auto-created on first dashboard load.
            console.error("[better-auth/hook] Profile creation failed:", err);
          }
        },
      },
    },
  },

  // User deletion hook: soft-delete pattern from old Clerk webhook
  // TODO: Add after: user.deleted hook when Better-Auth exposes account deletion events
});

// Export auth type for use in server components + API routes
export type Auth = typeof auth;
