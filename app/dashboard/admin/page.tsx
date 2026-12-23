import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getAdminAccess } from "@/lib/admin";
import AdminMessagesClient from "./AdminMessagesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Messages | Presenz",
  description:
    "Review contact submissions and respond directly as Presenz Support.",
};

export default async function AdminMessagesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/sign-in");
  }

  const isAdmin = await getAdminAccess(session.user.id, session.user.email);
  if (!isAdmin) {
    redirect("/dashboard");
  }

  return <AdminMessagesClient adminEmail={session.user.email ?? ""} />;
}
