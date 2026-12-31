"use client";

/**
 * Presenz — UserMenu Component
 * Replaces: <UserButton /> from @clerk/nextjs
 *
 * Shows a user avatar + dropdown with:
 * - Profile link
 * - Settings link
 * - Sign out button
 *
 * Migration: 2026-08-09 — Independence Migration
 */

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSession, signOut } from "@/lib/auth-client";
import { clearAllIntakeLocalCache } from "@/hooks/useModuleIntake";
import { LogOut, Settings, User, ChevronDown } from "lucide-react";

interface UserMenuProps {
  /** Size of the avatar (default: 32px) */
  size?: number;
}

export function UserMenu({ size = 32 }: UserMenuProps) {
  const { data: session } = useSession();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close menu on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keep SSR and initial client hydration DOM identical
  if (!mounted) {
    return (
      <div className="flex items-center gap-1.5" aria-hidden="true">
        <div
          className="rounded-full bg-edge/10"
          style={{ width: size, height: size }}
        />
        <div className="w-3 h-3" />
      </div>
    );
  }

  if (!session?.user) return null;

  const user = session.user;
  const initials = user.name
    ? user.name
        .split(" ")
        .map((n: string) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : user.email?.[0]?.toUpperCase() || "?";

  async function handleSignOut() {
    setOpen(false);
    clearAllIntakeLocalCache();
    await signOut({
      fetchOptions: {
        onSuccess: () => {
          clearAllIntakeLocalCache();
          router.push("/");
          router.refresh();
        },
      },
    });
  }

  return (
    <div className="relative" ref={menuRef}>
      {/* Avatar button */}
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-full focus:outline-none focus:ring-2 focus:ring-signal focus:ring-offset-2 focus:ring-offset-obsidian"
        aria-label="User menu"
        aria-expanded={open}
      >
        {user.image ? (
          <img
            src={user.image}
            alt={user.name || "User"}
            width={size}
            height={size}
            className="rounded-full object-cover"
            style={{ width: size, height: size }}
          />
        ) : (
          <div
            className="rounded-full bg-signal flex items-center justify-center text-white font-bold text-xs"
            style={{ width: size, height: size, fontSize: size * 0.35 }}
          >
            {initials}
          </div>
        )}
        <ChevronDown
          size={12}
          className={`text-edge transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute right-0 mt-2 w-52 bg-chamber border border-edge/10 rounded-xl shadow-2xl shadow-obsidian/50 overflow-hidden z-50">
          {/* User info */}
          <div className="px-4 py-3 border-b border-edge/10">
            <p className="text-clean text-sm font-semibold truncate">
              {user.name || "Presenz User"}
            </p>
            <p className="text-edge text-xs truncate">{user.email}</p>
          </div>

          {/* Menu items */}
          <div className="py-1">
            <Link
              href="/dashboard/profile"
              className="flex items-center gap-3 px-4 py-2.5 text-sm text-edge hover:text-clean hover:bg-obsidian/40 transition-colors"
              onClick={() => setOpen(false)}
            >
              <User size={14} />
              Profile
            </Link>
            <Link
              href="/dashboard/settings"
              className="flex items-center gap-3 px-4 py-2.5 text-sm text-edge hover:text-clean hover:bg-obsidian/40 transition-colors"
              onClick={() => setOpen(false)}
            >
              <Settings size={14} />
              Account Settings
            </Link>
          </div>

          {/* Sign out */}
          <div className="border-t border-edge/10 py-1">
            <button
              onClick={handleSignOut}
              className="flex items-center gap-3 px-4 py-2.5 text-sm text-edge hover:text-clean hover:bg-obsidian/40 transition-colors w-full text-left"
            >
              <LogOut size={14} />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default UserMenu;
