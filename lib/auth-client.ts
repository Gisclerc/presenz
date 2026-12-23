/**
 * Presenz — Better-Auth Client
 * Replaces: @clerk/nextjs client-side hooks
 *
 * Migration: 2026-08-09 — Independence Migration
 *
 * USAGE GUIDE (Clerk → Better-Auth equivalents):
 *
 * CLIENT COMPONENTS:
 *   Clerk: const { isSignedIn, userId } = useAuth();
 *   New:   const { data: session } = useSession();
 *          const isSignedIn = !!session;
 *          const userId = session?.user?.id;
 *
 *   Clerk: const { user } = useUser();
 *   New:   const { data: session } = useSession();
 *          const user = session?.user;
 *
 *   Clerk: <UserButton />
 *   New:   <UserMenu /> (see components/auth/UserMenu.tsx)
 *
 *   Clerk: <SignIn /> / <SignUp />
 *   New:   Use authClient.signIn.email() / authClient.signUp.email()
 *          See app/sign-in and app/sign-up for custom form implementations.
 *
 * SIGN IN:
 *   import { signIn } from "@/lib/auth-client";
 *   await signIn.email({ email, password, callbackURL: "/dashboard" });
 *   await signIn.social({ provider: "google", callbackURL: "/dashboard" });
 *
 * SIGN UP:
 *   import { signUp } from "@/lib/auth-client";
 *   await signUp.email({ email, password, name, callbackURL: "/dashboard/onboarding" });
 *
 * SIGN OUT:
 *   import { signOut } from "@/lib/auth-client";
 *   await signOut({ fetchOptions: { onSuccess: () => router.push("/") } });
 */

import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  // Always use the current browser origin on the client so auth works seamlessly
  // across presenz.tech, www.presenz.tech, Vercel preview URLs, and localhost.
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://presenz.tech",
});

// Named exports for convenience
export const {
  signIn,
  signOut,
  signUp,
  useSession,
  getSession,
  requestPasswordReset,
  resetPassword,
} = authClient;
