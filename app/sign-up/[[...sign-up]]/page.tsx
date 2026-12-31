import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { resolvePostAuthDestination } from "@/lib/auth-redirect";
import SignUpClient from "./SignUpClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign Up — Your readiness starts here.",
  description: "Create your free Presenz account. No credit card required.",
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  let session = null;
  try {
    session = await auth.api.getSession({
      headers: await headers(),
    });
  } catch {
    session = null;
  }

  if (session?.user) {
    const destination = resolvePostAuthDestination({
      module: params.module,
      redirect_url: params.redirect_url,
      fallback: "/dashboard",
    });
    redirect(destination);
  }

  const googleAuthEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );

  return <SignUpClient googleAuthEnabled={googleAuthEnabled} />;
}
