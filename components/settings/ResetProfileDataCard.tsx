"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, AlertTriangle, Loader2 } from "lucide-react";
import { useSession } from "@/lib/auth-client";
import {
  MODULE_FOCUS_COOKIE,
  persistClientFocusModule,
} from "@/lib/module-focus";
import { clearAllIntakeLocalCache } from "@/hooks/useModuleIntake";

const CLIENT_STORAGE_KEYS = [
  "presenz_onboarding",
  "presenz_intake_recruitment",
  "presenz_intake_development",
  "presenz_intake_learning",
];

export function ResetProfileDataCard() {
  const router = useRouter();
  const { data: session } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirmReset() {
    setResetting(true);
    setError(null);
    try {
      const res = await fetch("/api/user/reset", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to reset profile data.");
      }

      // Clear local intake/onboarding cache and single-module focus state
      try {
        clearAllIntakeLocalCache();
        for (const key of CLIENT_STORAGE_KEYS) {
          localStorage.removeItem(key);
        }
        const focusKeysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i);
          if (k && k.startsWith("presenz_focus_module_")) {
            focusKeysToRemove.push(k);
          }
        }
        for (const k of focusKeysToRemove) {
          localStorage.removeItem(k);
        }
        sessionStorage.clear();
      } catch {
        // ignore storage errors
      }

      if (session?.user?.id) {
        persistClientFocusModule(session.user.id, null);
      } else if (typeof document !== "undefined") {
        document.cookie = `${MODULE_FOCUS_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
      }

      router.push("/dashboard/onboarding");
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to reset profile data. Please try again."
      );
      setResetting(false);
    }
  }

  return (
    <div className="p-6 rounded-2xl bg-chamber/60 border border-amber-500/25">
      <h2 className="text-amber-400 font-bold text-sm uppercase tracking-wider mb-3 flex items-center gap-2">
        <RotateCcw size={14} />
        Reset Profile Data
      </h2>

      <p className="text-edge text-sm leading-relaxed mb-3">
        Clear your onboarding selections, Recruitment/Development/Learning intake answers,
        mock interview &amp; simulation history, and readiness scores so you can start over
        from scratch.
      </p>
      <p className="text-edge/70 text-xs mb-4">
        Your account login (email, password, display name, and subscription plan) will remain untouched.
      </p>

      {error && (
        <p
          role="alert"
          className="text-red-400 text-xs mb-4 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2"
        >
          {error}
        </p>
      )}

      {!confirming ? (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setConfirming(true);
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 font-semibold px-5 py-2.5 rounded-full text-sm transition-all"
        >
          <RotateCcw size={14} />
          Reset Profile Data
        </button>
      ) : (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-amber-400 mt-0.5 shrink-0" />
            <p className="text-clean text-xs leading-relaxed">
              Are you sure you want to clear all profile preferences, intake data, scores,
              and session history? Your account login will stay active and you&apos;ll be
              taken back to onboarding to start fresh.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleConfirmReset}
              disabled={resetting}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-amber-500 hover:bg-amber-400 text-obsidian font-bold px-4 py-2 rounded-full text-xs transition-all disabled:opacity-60"
            >
              {resetting ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  Resetting…
                </>
              ) : (
                <>
                  <RotateCcw size={13} />
                  Yes, Reset &amp; Start Over
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={resetting}
              className="inline-flex items-center justify-center min-h-[44px] border border-edge/20 text-edge hover:text-clean px-4 py-2 rounded-full text-xs font-medium transition-all disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
