"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import { requestPasswordReset } from "@/lib/auth-client";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordClient() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || trimmedEmail.length > 254 || !EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const result = await requestPasswordReset({
        email: trimmedEmail,
        redirectTo,
      });

      if (result && "error" in result && result.error) {
        const status =
          typeof result.error === "object" &&
          result.error !== null &&
          "status" in result.error
            ? Number((result.error as { status?: unknown }).status)
            : null;

        if (status === 429) {
          setError("Too many reset requests. Please wait a few minutes and try again.");
          return;
        }
      }

      // Always show anti-enumeration confirmation so we never reveal whether an email is registered
      setSubmittedEmail(trimmedEmail);
    } catch {
      setError("Network error. Please check your connection and try again.");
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
          <Link href="/" className="mb-16 inline-block">
            <img
              src="/logo-white.png"
              alt="Presenz"
              className="h-[72px] w-auto max-w-full object-contain"
            />
          </Link>
          <div className="space-y-6">
            {[
              "Walk in ready.",
              "Be ready for any room.",
              "Perform when it counts.",
            ].map((quote, i) => (
              <p
                key={i}
                className={`font-bold text-3xl ${
                  i === 0
                    ? "text-clean"
                    : i === 1
                      ? "text-edge"
                      : "text-edge/50"
                }`}
              >
                &ldquo;{quote}&rdquo;
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-16">
        <Link href="/" className="mb-8 lg:hidden">
          <img
            src="/logo-white.png"
            alt="Presenz"
            className="h-16 w-auto max-w-[310px] object-contain"
          />
        </Link>

        <div className="w-full max-w-md bg-chamber border border-edge/10 shadow-2xl rounded-2xl p-8">
          {submittedEmail ? (
            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-cleared/15 border border-cleared/30 flex items-center justify-center mx-auto mb-5">
                <CheckCircle2 className="w-6 h-6 text-cleared" aria-hidden="true" />
              </div>
              <h1 className="text-clean font-black text-2xl mb-2">
                Check your inbox
              </h1>
              <p className="text-edge text-sm leading-relaxed mb-6">
                If an account exists for{" "}
                <span className="text-clean font-semibold break-all">
                  {submittedEmail}
                </span>
                , we&apos;ve sent a password reset link from{" "}
                <span className="text-signal font-medium">
                  support@presenz.tech
                </span>
                . The link expires in 1 hour.
              </p>
              <div className="space-y-3">
                <Link
                  href="/sign-in"
                  className="w-full inline-flex items-center justify-center gap-2 bg-signal hover:bg-depth text-white font-semibold py-3 rounded-xl text-sm transition-all"
                >
                  Back to Sign In
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedEmail(null);
                    setEmail("");
                    setError(null);
                  }}
                  className="w-full text-edge hover:text-clean text-xs font-medium py-2 transition-colors"
                >
                  Try a different email address
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="w-10 h-10 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center mb-5">
                <Mail className="w-5 h-5 text-signal" aria-hidden="true" />
              </div>
              <h1 className="text-clean font-black text-2xl mb-1">
                Forgot your password?
              </h1>
              <p className="text-edge text-sm mb-6 leading-relaxed">
                Enter the email address associated with your account and we&apos;ll
                send you a secure reset link.
              </p>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-edge text-sm mb-1.5"
                  >
                    Email address
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full bg-obsidian border border-edge/20 text-clean focus:border-signal rounded-lg px-4 py-2.5 text-sm outline-none transition-colors"
                    placeholder="you@example.com"
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 bg-signal hover:bg-depth text-white font-semibold py-3 rounded-xl text-sm transition-all disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Sending reset link...
                    </>
                  ) : (
                    "Send Reset Link"
                  )}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-edge/10 text-center">
                <Link
                  href="/sign-in"
                  className="inline-flex items-center gap-1.5 text-edge hover:text-clean text-sm transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Back to Sign In
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
