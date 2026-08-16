/**
 * Presenz — Account Settings Page
 * /dashboard/settings
 *
 * Better-Auth form for name, email (read-only), password changes.
 * WFO, JDV Labs — August 8, 2026
 */

import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AccountSettingsClient from "./AccountSettingsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account Settings — Presenz",
  description: "Manage your email, password, connected accounts, and security settings.",
};

export default async function AccountSettingsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/sign-in");
  }
  return <AccountSettingsClient />;
}
