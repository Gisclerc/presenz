"use client";

import { useEffect, useState, type MouseEventHandler, type ReactNode } from "react";
import Link, { type LinkProps } from "next/link";
import { useSession } from "@/lib/auth-client";

export interface AuthAwareLinkProps extends Omit<LinkProps, "href"> {
  /** Destination for logged-out visitors (and initial SSR output). */
  href: string;
  /** Destination for signed-in users after client hydration. */
  signedInHref: string;
  /** Default link content for logged-out visitors (and initial SSR output). */
  children: ReactNode;
  /** Optional replacement JSX content when signed in. */
  signedInChildren?: ReactNode;
  /** Optional replacement text label when signed in (used if signedInChildren is omitted). */
  signedInLabel?: string;
  className?: string;
  "aria-label"?: string;
  title?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * Lightweight client Link wrapper that keeps SSR/SEO static on marketing pages
 * and seamlessly swaps href + label once hydrated for authenticated users.
 */
export function AuthAwareLink({
  href,
  signedInHref,
  children,
  signedInChildren,
  signedInLabel,
  className,
  onClick,
  ...linkProps
}: AuthAwareLinkProps) {
  const [mounted, setMounted] = useState(false);
  const { data: session } = useSession();

  useEffect(() => {
    setMounted(true);
  }, []);

  const isSignedIn = mounted && Boolean(session?.user);
  const resolvedHref = isSignedIn ? signedInHref : href;
  const resolvedContent = isSignedIn
    ? signedInChildren ?? signedInLabel ?? children
    : children;

  return (
    <Link
      {...linkProps}
      href={resolvedHref}
      className={className}
      onClick={onClick}
    >
      {resolvedContent}
    </Link>
  );
}
