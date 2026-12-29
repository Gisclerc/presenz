import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getAdminAccess } from "@/lib/admin";
import AdminConsoleClient from "./AdminConsoleClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Console | Presenz",
  description:
    "Super-Admin Executive Console for Presenz platform analytics, user progress timelines, and support messages.",
};

export default async function AdminConsolePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/sign-in");
  }

  const isAdmin = await getAdminAccess(session.user.id, session.user.email);
  if (!isAdmin) {
    redirect("/dashboard");
  }

  return <AdminConsoleClient adminEmail={session.user.email ?? ""} />;
}
