/**
 * Presenz — Dashboard Layout
 * Migration 2026-08-09: Replaced Clerk auth() + UserButton with Better-Auth equivalents
 */
export const dynamic = "force-dynamic";
import { auth } from "@/lib/auth";
import { db, presenzUserProfiles } from "@/lib/db";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import Image from "next/image";
import { UserMenu } from "@/components/auth/UserMenu";
import { DashboardNav } from "@/components/dashboard/DashboardNav";
import { getAdminAccess } from "@/lib/admin";
import {
  MODULE_FOCUS_COOKIE,
  parseFocusCookie,
  resolveModuleFocusState,
  type ModuleId,
} from "@/lib/module-focus";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Get session server-side using Better-Auth
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  const userId = session?.user?.id || null;
  const isAdmin = userId
    ? await getAdminAccess(userId, session?.user?.email)
    : false;

  let initialFocusedModule: ModuleId | null = null;
  let initialIsAllThree = false;

  if (userId) {
    try {
      const [rows, cookieStore] = await Promise.all([
        db
          .select({
            activeModules: presenzUserProfiles.activeModules,
            primaryGoal: presenzUserProfiles.primaryGoal,
          })
          .from(presenzUserProfiles)
          .where(eq(presenzUserProfiles.clerkUserId, userId))
          .limit(1),
        cookies(),
      ]);

      const profileRow = rows[0];
      const cookieFocus = parseFocusCookie(
        cookieStore.get(MODULE_FOCUS_COOKIE)?.value,
        userId
      );
      const focusState = resolveModuleFocusState({
        activeModules: profileRow?.activeModules,
        primaryGoal: profileRow?.primaryGoal,
        cookieFocus,
      });

      initialFocusedModule = focusState.focusedModule;
      initialIsAllThree = focusState.isAllThree;
    } catch (err) {
      console.error("[dashboard-layout] Focus state fetch error:", err);
    }
  }

  return (
    <div className="min-h-screen bg-obsidian flex flex-col relative overflow-x-hidden">
      <div className="fixed inset-0 pointer-events-none z-[1]" style={{background: 'radial-gradient(ellipse at 50% 0%, rgba(26,110,255,0.45) 0%, transparent 60%)'}} />
      <div className="fixed inset-0 pointer-events-none z-[1]" style={{background: 'radial-gradient(ellipse at 50% 100%, rgba(13,59,153,0.25) 0%, transparent 60%)'}} />

      {/* Top bar */}
      <header className="fixed top-0 left-0 right-0 z-40 bg-chamber/95 backdrop-blur-md border-b border-edge/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2">
          <Link href="/dashboard" className="flex items-center shrink-0">
            <Image
              src="/logo-white.png"
              alt="Presenz"
              width={232}
              height={48}
              priority
              className="h-10 sm:h-12 w-auto max-w-[196px] sm:max-w-[232px] object-contain"
            />
          </Link>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <Link href="/" className="text-edge text-xs sm:text-sm hover:text-clean transition-colors whitespace-nowrap">
              ← Back to site
            </Link>
            {userId ? (
              <UserMenu size={32} />
            ) : (
              <Link
                href="/sign-in"
                className="text-xs sm:text-sm font-semibold text-clean bg-signal hover:bg-depth px-3.5 sm:px-4 py-1.5 rounded-full transition-all whitespace-nowrap"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Sub-module nav */}
      <div className="fixed top-16 sm:top-20 left-0 right-0 z-30 bg-obsidian/80 backdrop-blur-sm border-b border-edge/5">
        <DashboardNav
          userId={userId}
          initialFocusedModule={initialFocusedModule}
          initialIsAllThree={initialIsAllThree}
          isAdmin={isAdmin}
        />
      </div>

      {/* Main content */}
      <main className="relative flex-1 pt-28 sm:pt-32 w-full min-w-0 overflow-x-hidden">
        {children}
      </main>
    </div>
  );
}
