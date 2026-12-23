"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, X } from "lucide-react";

const STORAGE_KEY = "presenz_cookie_consent";
export const OPEN_COOKIE_PREFS_EVENT = "presenz:open-cookie-prefs";

type ConsentChoice = "essential" | "all";

export function CookieNotice() {
  const [visible, setVisible] = useState(false);
  const [savedChoice, setSavedChoice] = useState<ConsentChoice | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === "essential" || stored === "all") {
        setSavedChoice(stored);
      } else {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }

    const handleOpenPrefs = () => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === "essential" || stored === "all") {
          setSavedChoice(stored);
        }
      } catch {
        // Ignore storage read errors
      }
      setVisible(true);
    };

    window.addEventListener(OPEN_COOKIE_PREFS_EVENT, handleOpenPrefs);
    return () => {
      window.removeEventListener(OPEN_COOKIE_PREFS_EVENT, handleOpenPrefs);
    };
  }, []);

  function saveConsent(choice: ConsentChoice) {
    try {
      window.localStorage.setItem(STORAGE_KEY, choice);
    } catch {
      // Ignore storage write errors in restricted contexts
    }
    setSavedChoice(choice);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <aside
      aria-label="Cookie and privacy notice"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 sm:max-w-md z-50 bg-chamber/95 backdrop-blur-md border border-edge/15 rounded-2xl p-4 sm:p-5 shadow-2xl shadow-black/60"
    >
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-signal/15 border border-signal/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-signal" aria-hidden="true" />
          </div>
          <h2 className="text-clean text-sm font-bold">Privacy &amp; Cookies</h2>
        </div>
        {savedChoice && (
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Close privacy notice"
            className="text-edge/60 hover:text-clean p-1 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <p className="text-edge text-xs leading-relaxed mb-3.5">
        Presenz uses essential cookies for secure sign-in sessions and optional
        preferences to improve your experience. We never sell your personal data
        or recordings.{" "}
        <Link href="/privacy" className="text-signal hover:underline">
          Privacy Policy
        </Link>{" "}
        ·{" "}
        <Link href="/security" className="text-signal hover:underline">
          Security
        </Link>
      </p>

      {savedChoice && (
        <p className="text-[11px] text-cleared mb-3 font-medium">
          Current preference:{" "}
          {savedChoice === "essential"
            ? "Essential Cookies Only"
            : "Accept All"}
        </p>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <button
          type="button"
          onClick={() => saveConsent("essential")}
          className="flex-1 px-3.5 py-2 rounded-full border border-edge/25 hover:border-signal/60 text-clean text-xs font-semibold transition-colors"
        >
          Essential Cookies Only
        </button>
        <button
          type="button"
          onClick={() => saveConsent("all")}
          className="flex-1 px-3.5 py-2 rounded-full bg-signal hover:bg-depth text-white text-xs font-semibold transition-colors"
        >
          Accept All
        </button>
      </div>
    </aside>
  );
}
