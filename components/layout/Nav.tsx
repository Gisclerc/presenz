"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { UserMenu } from "@/components/auth/UserMenu";
import { Menu, X } from "lucide-react";

const navLinks: Array<{
  href: string;
  signedInHref?: string;
  label: string;
}> = [
  { href: "/platform", label: "Platform" },
  {
    href: "/products/recruitment",
    signedInHref: "/dashboard/recruitment",
    label: "Recruitment",
  },
  {
    href: "/products/development",
    signedInHref: "/dashboard/development",
    label: "Development",
  },
  {
    href: "/products/learning",
    signedInHref: "/dashboard/learning",
    label: "Learning",
  },
  { href: "/institutions", label: "For Teams" },
  { href: "/pricing", label: "Pricing" },
];

export function Nav() {
  const [mounted, setMounted] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const { data: session } = useSession();
  const isSignedIn = mounted && !!session?.user;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isLinkActive = (link: { href: string; signedInHref?: string }) => {
    if (pathname === link.href) return true;
    if (
      link.signedInHref &&
      (pathname === link.signedInHref ||
        pathname.startsWith(`${link.signedInHref}/`))
    ) {
      return true;
    }
    return false;
  };

  return (
    <>
      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? "bg-chamber/95 backdrop-blur-md border-b border-edge/10"
            : "bg-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20 sm:h-24">
            {/* Logo */}
            <Link href="/" className="flex items-center group">
              <img
                src="/logo-white.png"
                alt="Presenz"
                className="h-12 sm:h-16 w-auto max-w-[236px] sm:max-w-none object-contain"
              />
            </Link>

            {/* Desktop Nav */}
            <div className="hidden md:flex items-center gap-5 lg:gap-7">
              {navLinks.map((link) => {
                const resolvedHref =
                  isSignedIn && link.signedInHref
                    ? link.signedInHref
                    : link.href;
                const active = isLinkActive(link);
                return (
                  <Link
                    key={link.href}
                    href={resolvedHref}
                    className={`text-sm font-medium whitespace-nowrap transition-colors hover:text-signal ${
                      active ? "text-signal" : "text-edge"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>

            {/* CTA Area */}
            <div className="hidden md:flex items-center gap-3">
              {isSignedIn ? (
                <>
                  <Link
                    href="/dashboard"
                    className="text-sm font-medium text-edge hover:text-clean transition-colors px-3 py-2"
                  >
                    Dashboard
                  </Link>
                  <UserMenu size={32} />
                </>
              ) : (
                <>
                  <Link
                    href="/sign-in"
                    className="text-sm font-medium text-edge hover:text-clean transition-colors px-3 py-2"
                  >
                    Log In
                  </Link>
                  <Link
                    href="/sign-up"
                    className="bg-signal hover:bg-depth text-white text-sm font-semibold px-4 py-2 rounded-full transition-all duration-200 hover:shadow-lg hover:shadow-signal/20"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>

            {/* Mobile hamburger */}
            <button
              className="md:hidden text-edge hover:text-clean transition-colors p-2"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Menu Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-obsidian flex flex-col pt-20 sm:pt-24 px-6">
          <div className="flex flex-col gap-6 mt-8">
            {navLinks.map((link) => {
              const resolvedHref =
                isSignedIn && link.signedInHref ? link.signedInHref : link.href;
              const active = isLinkActive(link);
              return (
                <Link
                  key={link.href}
                  href={resolvedHref}
                  onClick={() => setMobileOpen(false)}
                  className={`text-2xl font-semibold transition-colors hover:text-signal ${
                    active ? "text-signal" : "text-clean"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
          <div className="flex flex-col gap-3 mt-10">
            {isSignedIn ? (
              <Link
                href="/dashboard"
                className="bg-signal text-white text-center font-semibold py-4 rounded-full transition-all"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-up"
                  className="bg-signal text-white text-center font-semibold py-4 rounded-full transition-all"
                >
                  Get Started — Free
                </Link>
                <Link
                  href="/sign-in"
                  className="border border-edge/30 text-clean text-center font-medium py-4 rounded-full transition-all hover:border-signal"
                >
                  Log In
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
