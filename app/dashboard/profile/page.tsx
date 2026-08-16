/**
 * Presenz — Custom User Profile Page
 * /dashboard/profile
 * Migration 2026-08-09: Replaced Clerk auth/currentUser with Better-Auth
 */

import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import ProfileClient from "./ProfileClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Profile — Presenz",
  description: "Manage your coaching profile, goals, and preferences.",
};

export default async function ProfilePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/sign-in");
  }

  const user = session.user;
  const authData = {
    userId: user.id,
    name: user.name ?? "",
    email: user.email ?? "",
    imageUrl: (user as { image?: string }).image ?? "",
    createdAt: null as number | null,
  };

  return <ProfileClient authData={authData} />;
}
