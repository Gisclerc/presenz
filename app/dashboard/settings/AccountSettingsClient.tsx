"use client";

/**
 * Presenz — Account Settings Client
 * Migration 2026-08-09: Replaced Clerk's <UserProfile> with Better-Auth form
 *
 * Shows: name, email (read-only), password change link.
 * Better-Auth handles password changes via /api/auth/change-password.
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, User, Mail, Lock, Save, CheckCircle } from "lucide-react";
import { useSession, authClient } from "@/lib/auth-client";
import { ResetProfileDataCard } from "@/components/settings/ResetProfileDataCard";

export default function AccountSettingsClient() {
  const { data: session } = useSession();
  const user = session?.user;

  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync name from session when user loads
  useEffect(() => {
    if (user?.name) {
      setName(user.name);
    }
  }, [user?.name]);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Name cannot be empty.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // Update name via Better-Auth updateUser endpoint
      const result = await authClient.updateUser({ name });
      if (result && 'error' in result && result.error) {
        throw new Error(String(result.error));
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError("Failed to update name. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <Link
          href="/dashboard/profile"
          className="inline-flex items-center gap-2 text-edge hover:text-clean text-sm transition-colors mb-4"
        >
          <ArrowLeft size={14} />
          Back to Profile
        </Link>
        <h1 className="text-3xl font-black text-clean mb-2">Account Settings</h1>
        <p className="text-edge text-sm">
          Update your name and manage your account.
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
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
                Display Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-obsidian/60 border border-edge/15 text-clean rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-signal transition-colors"
                placeholder="Your name"
              />
            </div>

            {/* Email — read-only */}
            <div>
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2 flex items-center gap-1">
                <Mail size={10} />
                Email Address
              </label>
              <div className="w-full bg-obsidian/40 border border-edge/10 text-edge rounded-lg px-4 py-2.5 text-sm">
                {user?.email || "—"}
              </div>
              <p className="text-edge/50 text-xs mt-1">
                Email changes require contacting support.
              </p>
            </div>

            {error && (
              <p className="text-red-400 text-sm">{error}</p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-5 py-2.5 rounded-full transition-all text-sm disabled:opacity-50"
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

        {/* Security */}
        <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10">
          <h2 className="text-clean font-bold text-sm uppercase tracking-wider mb-4 flex items-center gap-2">
            <Lock size={14} />
            Security
          </h2>
          <p className="text-edge text-sm mb-4">
            Change your password. You'll receive an email with a reset link.
          </p>
          <a
            href="/api/auth/reset-password"
            className="inline-flex items-center gap-2 border border-edge/20 text-edge hover:text-clean hover:border-signal px-4 py-2 rounded-full text-sm transition-all"
          >
            <Lock size={12} />
            Change Password
          </a>
        </div>

        {/* Reset Profile Data (keeps account login intact) */}
        <ResetProfileDataCard />

        {/* Danger Zone */}
        <div className="p-6 rounded-2xl bg-chamber/60 border border-red-500/20">
          <h2 className="text-red-400 font-bold text-sm uppercase tracking-wider mb-4">
            Danger Zone
          </h2>
          <p className="text-edge text-sm mb-4">
            Delete your account and all associated data. This action cannot be undone.
          </p>
          <button
            className="border border-red-500/30 text-red-400 hover:bg-red-500/10 px-4 py-2 rounded-full text-sm transition-all"
            onClick={() => {
              if (confirm("Are you sure? This cannot be undone.")) {
                // TODO: Implement account deletion via Better-Auth
                alert("Please contact support to delete your account.");
              }
            }}
          >
            Delete Account
          </button>
        </div>
      </div>
    </div>
  );
}
