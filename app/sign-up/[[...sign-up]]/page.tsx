import type { Metadata } from "next";
import SignUpClient from "./SignUpClient";

export const metadata: Metadata = {
  title: "Sign Up — Your readiness starts here.",
  description: "Create your free Presenz account. No credit card required.",
};

export default function SignUpPage() {
  return <SignUpClient />;
}
