"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { resetPassword } from "@/lib/auth-client";
import { PasswordInput } from "@/components/ui/PasswordInput";

interface ResetPasswordClientProps {
  token: string;
  initialError?: string;
}

export default function ResetPasswordClient({
  token,
  initialError = "",
}: ResetPasswordClientProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tokenInvalid, setTokenInvalid] = useState(
    !token || initialError.toUpperCase() === "INVALID_TOKEN"
  );
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const result = await resetPassword({
        newPassword,
        token,
      });

      if (result && "error" in result && result.error) {
        const errObj = result.error as { message?: string; code?: string };
        const msg = errObj.message || "Unable to reset your password.";
        const code = (errObj.code || "").toUpperCase();
        if (
          code.includes("INVALID") ||
          code.includes("EXPIRED") ||
          msg.toLowerCase().includes("invalid") ||
          msg.toLowerCase().includes("expired")
        ) {
          setTokenInvalid(true);
          return;
        }
        setError(msg);
        return;
      }

      setSuccess(true);
    } catch {
      setError("Network error while resetting your password. Please try again.");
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
          {success ? (
            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-cleared/15 border border-cleared/30 flex items-center justify-center mx-auto mb-5">
                <CheckCircle2 className="w-6 h-6 text-cleared" aria-hidden="true" />
              </div>
              <h1 className="text-clean font-black text-2xl mb-2">
                Password updated
              </h1>
              <p className="text-edge text-sm leading-relaxed mb-6">
                Your password has been reset successfully. You can now sign in to
                your Presenz account with your new password.
              </p>
              <Link
                href="/sign-in"
                className="w-full inline-flex items-center justify-center bg-signal hover:bg-depth text-white font-semibold py-3 rounded-xl text-sm transition-all"
              >
                Sign In to Presenz
              </Link>
            </div>
          ) : tokenInvalid ? (
            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-alert/15 border border-alert/30 flex items-center justify-center mx-auto mb-5">
                <AlertTriangle className="w-6 h-6 text-alert" aria-hidden="true" />
              </div>
              <h1 className="text-clean font-black text-2xl mb-2">
                Reset link invalid or expired
              </h1>
              <p className="text-edge text-sm leading-relaxed mb-6">
                This password reset link is missing, has expired, or has already
                been used. Request a fresh link to continue.
              </p>
              <div className="space-y-3">
                <Link
                  href="/forgot-password"
                  className="w-full inline-flex items-center justify-center bg-signal hover:bg-depth text-white font-semibold py-3 rounded-xl text-sm transition-all"
                >
                  Request a New Reset Link
                </Link>
                <Link
                  href="/sign-in"
                  className="w-full inline-flex items-center justify-center gap-1.5 text-edge hover:text-clean text-sm py-2 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Back to Sign In
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="w-10 h-10 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center mb-5">
                <KeyRound className="w-5 h-5 text-signal" aria-hidden="true" />
              </div>
              <h1 className="text-clean font-black text-2xl mb-1">
                Set a new password
              </h1>
              <p className="text-edge text-sm mb-6 leading-relaxed">
                Choose a strong password of at least 8 characters for your
                Presenz account.
              </p>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="block text-edge text-sm mb-1.5"
                  >
                    New password
                  </label>
                  <PasswordInput
                    id="reset-new-password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    disabled={loading}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full bg-obsidian border border-edge/20 text-clean focus:border-signal rounded-lg px-4 py-2.5 text-sm outline-none transition-colors disabled:opacity-50"
                    placeholder="At least 8 characters"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="block text-edge text-sm mb-1.5"
                  >
                    Confirm new password
                  </label>
                  <PasswordInput
                    id="reset-confirm-password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    disabled={loading}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full bg-obsidian border border-edge/20 text-clean focus:border-signal rounded-lg px-4 py-2.5 text-sm outline-none transition-colors disabled:opacity-50"
                    placeholder="Re-enter your new password"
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
                      Updating password...
                    </>
                  ) : (
                    "Update Password"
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
