"use client";

/**
 * Presenz — Account Settings Client
 * Migration 2026-08-09: Replaced Clerk's <UserProfile> with Better-Auth form
 *
 * Shows: display name (synced to Better-Auth + profile), read-only email,
 * inline Change Password form, Reset Profile Data card, and inline Danger Zone
 * Delete Account flow.
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  User,
  Mail,
  Lock,
  Save,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Trash2,
} from "lucide-react";
import { useSession, authClient } from "@/lib/auth-client";
import {
  MODULE_FOCUS_COOKIE,
  persistClientFocusModule,
} from "@/lib/module-focus";
import { ResetProfileDataCard } from "@/components/settings/ResetProfileDataCard";
import { clearAllIntakeLocalCache } from "@/hooks/useModuleIntake";

const CLIENT_STORAGE_KEYS = [
  "presenz_onboarding",
  "presenz_intake_recruitment",
  "presenz_intake_development",
  "presenz_intake_learning",
];

export default function AccountSettingsClient() {
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user;

  // Profile info state
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Delete account state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Sync name from session when user loads
  useEffect(() => {
    if (user?.name) {
      setName(user.name);
    }
  }, [user?.name]);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Name cannot be empty.");
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await authClient.updateUser({ name: trimmed });
      if (result && "error" in result && result.error) {
        const msg =
          typeof result.error === "object" &&
          result.error !== null &&
          "message" in result.error
            ? String((result.error as { message?: unknown }).message ?? "")
            : String(result.error);
        throw new Error(msg || "Failed to update name.");
      }

      const profileRes = await fetch("/api/user/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: trimmed }),
      });
      if (!profileRes.ok) {
        const data = await profileRes.json().catch(() => ({}));
        throw new Error(data.error || "Failed to sync profile name.");
      }

      setName(trimmed);
      setSaved(true);
      router.refresh();
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update name. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("All password fields are required.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setChangingPassword(true);
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });

      if (result && "error" in result && result.error) {
        const msg =
          typeof result.error === "object" &&
          result.error !== null &&
          "message" in result.error
            ? String((result.error as { message?: unknown }).message ?? "")
            : String(result.error);
        setPasswordError(
          msg || "Current password is incorrect. Please try again."
        );
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess(true);
      setTimeout(() => setPasswordSuccess(false), 4000);
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : "Failed to update password. Please try again."
      );
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteText !== "DELETE") {
      setDeleteError("Type DELETE to confirm account deletion.");
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "DELETE" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete account.");
      }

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

      if (user?.id) {
        persistClientFocusModule(user.id, null);
      } else if (typeof document !== "undefined") {
        document.cookie = `${MODULE_FOCUS_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
      }

      window.location.href = "/";
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : "Failed to delete account. Please try again."
      );
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <Link
          href="/dashboard/profile"
          className="inline-flex items-center gap-2 min-h-[44px] text-edge hover:text-clean text-sm transition-colors mb-2"
        >
          <ArrowLeft size={14} />
          Back to Profile
        </Link>
        <h1 className="text-3xl font-black text-clean mb-2">Account Settings</h1>
        <p className="text-edge text-sm">
          Update your name, password, and account preferences.
        </p>
      </div>

      <div className="space-y-6">
        {/* Profile Info */}
        <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10">
          <h2 className="text-clean font-bold text-sm uppercase tracking-wider mb-4 flex items-center gap-2">
            <User size={14} />
            Profile Information
          </h2>

          <form onSubmit={handleSaveName} className="space-y-4">
            {/* Display Name */}
            <div>
              <label
                htmlFor="settings-display-name"
                className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2"
              >
                Display Name
              </label>
              <input
                id="settings-display-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] bg-obsidian/60 border border-edge/15 text-clean rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-signal transition-colors"
                placeholder="Your name"
              />
            </div>

            {/* Email — read-only */}
            <div>
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2 flex items-center gap-1">
                <Mail size={10} />
                Email Address
              </label>
              <div className="w-full bg-obsidian/40 border border-edge/10 text-edge rounded-lg px-4 py-2.5 text-sm break-all">
                {user?.email || "—"}
              </div>
              <p className="text-edge/50 text-xs mt-1">
                Email changes require contacting support.
              </p>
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
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-signal hover:bg-depth text-white font-bold px-5 py-2.5 rounded-full transition-all text-sm disabled:opacity-50"
            >
              {saved ? (
                <>
                  <CheckCircle size={14} />
                  Saved!
                </>
              ) : (
                <>
                  <Save size={14} />
                  {saving ? "Saving..." : "Save Changes"}
                </>
              )}
            </button>
          </form>
        </div>

        {/* Security — Inline Change Password */}
        <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10">
          <h2 className="text-clean font-bold text-sm uppercase tracking-wider mb-2 flex items-center gap-2">
            <Lock size={14} />
            Security
          </h2>
          <p className="text-edge text-sm mb-4">
            Update your account password. Other active sessions will be signed out automatically.
          </p>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2"
              >
                Current Password
              </label>
              <input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={changingPassword}
                placeholder="Enter your current password"
                className="w-full min-h-[44px] bg-obsidian/60 border border-edge/15 text-clean rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-signal transition-colors disabled:opacity-50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2"
                >
                  New Password
                </label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={changingPassword}
                  placeholder="At least 8 characters"
                  className="w-full min-h-[44px] bg-obsidian/60 border border-edge/15 text-clean rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-signal transition-colors disabled:opacity-50"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-new-password"
                  className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirm-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={changingPassword}
                  placeholder="Re-enter new password"
                  className="w-full min-h-[44px] bg-obsidian/60 border border-edge/15 text-clean rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-signal transition-colors disabled:opacity-50"
                />
              </div>
            </div>

            {passwordError && (
              <p
                role="alert"
                className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2"
              >
                {passwordError}
              </p>
            )}

            {passwordSuccess && (
              <p
                role="status"
                className="flex items-center gap-2 text-cleared text-sm font-semibold"
              >
                <CheckCircle size={15} />
                Password updated!
              </p>
            )}

            <button
              type="submit"
              disabled={changingPassword}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] border border-edge/25 hover:border-signal text-clean hover:bg-signal/10 font-semibold px-5 py-2.5 rounded-full text-sm transition-all disabled:opacity-50"
            >
              {changingPassword ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Updating...
                </>
              ) : (
                <>
                  <Lock size={14} />
                  Update Password
                </>
              )}
            </button>
          </form>
        </div>

        {/* Reset Profile Data (keeps account login intact) */}
        <ResetProfileDataCard />

        {/* Danger Zone — Inline Confirmation */}
        <div className="p-6 rounded-2xl bg-chamber/60 border border-red-500/25">
          <h2 className="text-red-400 font-bold text-sm uppercase tracking-wider mb-3 flex items-center gap-2">
            <Trash2 size={14} />
            Danger Zone
          </h2>
          <p className="text-edge text-sm mb-4">
            Permanently delete your account, profile preferences, and all session history. This action cannot be undone.
          </p>

          {!showDeleteConfirm ? (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteText("");
                setShowDeleteConfirm(true);
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] border border-red-500/40 text-red-400 hover:bg-red-500/10 font-semibold px-5 py-2.5 rounded-full text-sm transition-all"
            >
              <Trash2 size={14} />
              Delete Account
            </button>
          ) : (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  size={16}
                  className="text-red-400 mt-0.5 shrink-0"
                />
                <p className="text-clean text-xs leading-relaxed">
                  This permanently erases your account and all training records. Type{" "}
                  <span className="font-mono font-bold text-red-300">DELETE</span>{" "}
                  below to confirm.
                </p>
              </div>

              <div>
                <label
                  htmlFor="delete-account-confirmation"
                  className="sr-only"
                >
                  Type DELETE to confirm account deletion
                </label>
                <input
                  id="delete-account-confirmation"
                  type="text"
                  value={deleteText}
                  onChange={(e) => {
                    setDeleteText(e.target.value);
                    if (deleteError) setDeleteError(null);
                  }}
                  disabled={deleting}
                  placeholder="Type DELETE to confirm"
                  className="w-full min-h-[44px] bg-obsidian/70 border border-red-500/30 text-clean rounded-lg px-3.5 py-2.5 text-sm placeholder:text-edge/40 focus:outline-none focus:border-red-400 transition-colors"
                />
              </div>

              {deleteError && (
                <p
                  role="alert"
                  className="text-red-300 text-xs bg-red-500/15 border border-red-500/30 rounded-lg px-3 py-2"
                >
                  {deleteError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={deleting || deleteText !== "DELETE"}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-red-600 hover:bg-red-500 text-white font-bold px-5 py-2 rounded-full text-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {deleting ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      Deleting…
                    </>
                  ) : (
                    <>
                      <Trash2 size={13} />
                      Permanently Delete Account
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeleteText("");
                    setDeleteError(null);
                  }}
                  disabled={deleting}
                  className="inline-flex items-center justify-center min-h-[44px] border border-edge/20 text-edge hover:text-clean px-4 py-2 rounded-full text-xs font-medium transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
