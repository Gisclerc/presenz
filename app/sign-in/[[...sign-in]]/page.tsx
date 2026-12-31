import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { resolvePostAuthDestination } from "@/lib/auth-redirect";
import SignInClient from "./SignInClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your Presenz account.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const destination = resolvePostAuthDestination({
    module: params.module,
    redirect_url: params.redirect_url,
    fallback: "/dashboard",
  });

  let session = null;
  try {
    session = await auth.api.getSession({
      headers: await headers(),
    });
  } catch {
    session = null;
  }

  if (session?.user) {
    redirect(destination);
  }

  const googleAuthEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );

  return (
    <SignInClient
      callbackUrl={destination}
      googleAuthEnabled={googleAuthEnabled}
    />
  );
}
