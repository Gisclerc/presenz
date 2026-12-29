import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import ContactFormClient from "./ContactFormClient";

export const metadata: Metadata = {
  title: "Contact — Presenz",
  description:
    "Have a question, feedback, or need support? Send a message to the Presenz team and get a direct response from support@presenz.tech.",
  openGraph: {
    title: "Contact — Presenz",
    description:
      "Have a question, feedback, or need support? Send us a message and our team will respond directly.",
    url: "https://presenz.tech/contact",
  },
};

function sanitizeSubjectParam(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return "";
  return value
    .replace(/[\r\n\t\x00-\x1F\x7F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialSubject = sanitizeSubjectParam(params.subject);

  return (
    <main className="min-h-screen bg-obsidian overflow-x-hidden">
      <Nav />

      {/* Hero + Form */}
      <section className="relative pt-36 sm:pt-40 pb-24 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.42)_0%,transparent_60%)] pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_85%,rgba(13,59,153,0.22)_0%,transparent_60%)] pointer-events-none" />

        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 bg-chamber/80 border border-signal/25 rounded-full px-4 py-1.5 mb-6 backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-signal animate-pulse" />
              <span className="text-xs font-semibold text-edge tracking-widest uppercase">
                Presenz Support
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-clean mb-5 leading-[1.08] tracking-tight">
              Get in <span className="text-signal">Touch</span>
            </h1>

            <p className="text-edge text-base sm:text-lg max-w-xl mx-auto leading-relaxed">
              Have a question, feedback, or need support? Send us a message and
              our team will respond directly.
            </p>
          </div>

          {/* Compact Helper Bar for Solo Testers */}
          <div className="mb-6 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl bg-chamber/80 border border-signal/25 px-4 py-3 text-center text-xs sm:text-sm text-edge">
            <Sparkles
              className="w-4 h-4 text-signal shrink-0"
              aria-hidden="true"
            />
            <span>
              Looking to start a mock interview or speaking session yourself?{" "}
              <Link
                href="/sign-up"
                className="text-signal hover:text-clean font-semibold underline underline-offset-4 transition-colors whitespace-nowrap"
              >
                Launch Free Beta Practice →
              </Link>
            </span>
          </div>

          <ContactFormClient initialSubject={initialSubject} />
        </div>
      </section>

      <Footer />
    </main>
  );
}
