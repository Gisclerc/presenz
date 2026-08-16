/**
 * Presenz — Dashboard Layout
 * Migration 2026-08-09: Replaced Clerk auth() + UserButton with Better-Auth equivalents
 */
export const dynamic = "force-dynamic";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import Link from "next/link";
import Image from "next/image";
import { UserMenu } from "@/components/auth/UserMenu";
import { DashboardNav } from "@/components/dashboard/DashboardNav";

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

  return (
    <div className="min-h-screen bg-obsidian flex flex-col relative overflow-hidden">
      <div className="fixed inset-0 pointer-events-none z-[1]" style={{background: 'radial-gradient(ellipse at 50% 0%, rgba(26,110,255,0.45) 0%, transparent 60%)'}} />
      <div className="fixed inset-0 pointer-events-none z-[1]" style={{background: 'radial-gradient(ellipse at 50% 100%, rgba(13,59,153,0.25) 0%, transparent 60%)'}} />

      {/* Top bar */}
      <header className="fixed top-0 left-0 right-0 z-40 bg-chamber/95 backdrop-blur-md border-b border-edge/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center">
            <Image src="/logo-white.png" alt="Presenz" width={116} height={24} priority />
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/" className="text-edge text-sm hover:text-clean transition-colors">
              ← Back to site
            </Link>
            {userId ? (
              <UserMenu size={32} />
            ) : (
              <Link
                href="/sign-in"
                className="text-sm font-semibold text-clean bg-signal hover:bg-depth px-4 py-1.5 rounded-full transition-all"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Sub-module nav */}
      <div className="fixed top-16 left-0 right-0 z-30 bg-obsidian/80 backdrop-blur-sm border-b border-edge/5">
        <DashboardNav />
      </div>

      {/* Main content */}
      <main className="relative flex-1 pt-28">
        {children}
      </main>
    </div>
  );
}
