"use client";

/**
 * Presenz — Sign Up Page
 * Migration 2026-08-09: Replaced Clerk <SignUp> with Better-Auth form
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signUp, signIn } from "@/lib/auth-client";
import { PasswordInput } from "@/components/ui/PasswordInput";

interface SignUpClientProps {
  googleAuthEnabled?: boolean;
}

export default function SignUpClient({
  googleAuthEnabled = false,
}: SignUpClientProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleEmailSignUp(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await signUp.email(
        {
          name,
          email,
          password,
          callbackURL: "/dashboard/onboarding",
        },
        {
          onError: (ctx: { error: { message?: string } }) => {
            setError(ctx.error.message || "Sign up failed. Please try again.");
          },
          onSuccess: () => {
            router.push("/dashboard/onboarding");
            router.refresh();
          },
        }
      );
    } catch {
      setError("Sign up failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignUp() {
    setLoading(true);
    setError(null);
    try {
      await signIn.social({ provider: "google", callbackURL: "/dashboard/onboarding" });
    } catch {
      setError("Google sign-up is currently unavailable. Please sign up with email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-obsidian flex">
      {/* Left panel — brand */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_50%,rgba(26,110,255,0.35)_0%,transparent_70%)]" />
        <div className="relative z-10 flex flex-col justify-center px-16">
          <a href="/" className="mb-16 inline-block">
            <img src="/logo-white.png" alt="Presenz" className="h-[72px] w-auto max-w-full object-contain" />
          </a>
          <h2 className="text-4xl font-black text-clean mb-4">
            Your readiness
            <br />
            starts here.
          </h2>
          <p className="text-edge text-lg mb-8">
            Free Beta testing. No credit card. Unlimited sessions across all modules.
          </p>
          <div className="space-y-3">
            {[
              "✓ Mock interviews with AI feedback",
              "✓ Speech coaching that actually works",
              "✓ Pressure simulation — Learning (Included in Free Beta)",
            ].map((feat) => (
              <p key={feat} className="text-edge text-sm">{feat}</p>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-16">
        <a href="/" className="mb-8 lg:hidden">
          <img src="/logo-white.png" alt="Presenz" className="h-16 w-auto max-w-[310px] object-contain" />
        </a>

        <div className="w-full max-w-md bg-chamber border border-edge/10 shadow-2xl rounded-2xl p-8">
          <h2 className="text-clean font-black text-2xl mb-1">Create your account</h2>
          <p className="text-edge text-sm mb-6">Free. No credit card. Start in 30 seconds.</p>

          {googleAuthEnabled && (
            <>
              {/* Google OAuth */}
              <button
                type="button"
                onClick={handleGoogleSignUp}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 border border-edge/20 text-clean hover:border-signal/50 hover:bg-obsidian py-3 rounded-xl text-sm font-medium transition-all mb-4 disabled:opacity-50"
              >
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/><path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/><path fill="#FBBC05" d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z"/><path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/></svg>
                Continue with Google
              </button>

              <div className="flex items-center gap-3 mb-4">
                <div className="flex-1 h-px bg-edge/20" />
                <span className="text-edge/50 text-xs">or</span>
                <div className="flex-1 h-px bg-edge/20" />
              </div>
            </>
          )}

          {/* Email form */}
          <form onSubmit={handleEmailSignUp} className="space-y-4">
            <div>
              <label className="block text-edge text-sm mb-1.5">Full name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-obsidian border border-edge/20 text-clean focus:border-signal rounded-lg px-4 py-2.5 text-sm outline-none transition-colors"
                placeholder="Your name"
              />
            </div>
            <div>
              <label className="block text-edge text-sm mb-1.5">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-obsidian border border-edge/20 text-clean focus:border-signal rounded-lg px-4 py-2.5 text-sm outline-none transition-colors"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label
                htmlFor="signup-password"
                className="block text-edge text-sm mb-1.5"
              >
                Password
              </label>
              <PasswordInput
                id="signup-password"
                required
                minLength={8}
                autoComplete="new-password"
                disabled={loading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-obsidian border border-edge/20 text-clean focus:border-signal rounded-lg px-4 py-2.5 text-sm outline-none transition-colors disabled:opacity-50"
                placeholder="Min. 8 characters"
              />
            </div>

            {error && (
              <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-signal hover:bg-depth text-white font-semibold py-3 rounded-xl text-sm transition-all disabled:opacity-50"
            >
              {loading ? "Creating account..." : "Create Free Account"}
            </button>
          </form>

          <p className="text-edge/50 text-xs text-center mt-3">
            No credit card. No fluff. Just readiness.
          </p>

          <p className="text-edge text-sm text-center mt-4">
            Already have an account?{" "}
            <Link href="/sign-in" className="text-signal hover:text-depth font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
