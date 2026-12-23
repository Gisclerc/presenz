"use client";

import { OPEN_COOKIE_PREFS_EVENT } from "./CookieNotice";

export function PrivacyChoicesButton() {
  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFS_EVENT));
      }}
      className="text-edge text-sm hover:text-signal transition-colors text-left"
    >
      Privacy Choices
    </button>
  );
}
