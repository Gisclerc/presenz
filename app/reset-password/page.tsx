import type { Metadata } from "next";
import ResetPasswordClient from "./ResetPasswordClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Choose a new password for your Presenz account.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <ResetPasswordClient
      token={typeof rawToken === "string" ? rawToken.trim() : ""}
      initialError={typeof rawError === "string" ? rawError.trim() : ""}
    />
  );
}
