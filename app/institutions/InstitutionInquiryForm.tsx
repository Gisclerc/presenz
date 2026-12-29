"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Info,
  Loader2,
  Send,
} from "lucide-react";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEAT_OPTIONS = [
  "1–50 seats",
  "51–250 seats",
  "251–1,000 seats",
  "1,000+ seats",
] as const;

export default function InstitutionInquiryForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [role, setRole] = useState("");
  const [seats, setSeats] = useState<string>(SEAT_OPTIONS[1]);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedOrg, setSubmittedOrg] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  function validate(): string | null {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedOrg = organization.trim();
    const trimmedRole = role.trim();
    const trimmedMsg = message.trim();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      return "Please enter your full name (2–120 characters).";
    }
    if (
      !trimmedEmail ||
      trimmedEmail.length > 254 ||
      !EMAIL_REGEX.test(trimmedEmail)
    ) {
      return "Please enter a valid work or school email address.";
    }
    if (trimmedOrg.length < 2 || trimmedOrg.length > 120) {
      return "Please enter your university, school, or organization name.";
    }
    if (trimmedRole.length < 2 || trimmedRole.length > 120) {
      return "Please enter your role or department.";
    }
    if (trimmedMsg.length < 10 || trimmedMsg.length > 3000) {
      return "Please share a brief overview of your goals (at least 10 characters).";
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    const trimmedOrg = organization.trim();
    const trimmedRole = role.trim();
    const trimmedMsg = message.trim();

    const formattedSubject = `[Institutional Inquiry] ${trimmedOrg}`.slice(
      0,
      200
    );
    const formattedDescription = [
      `Organization: ${trimmedOrg}`,
      `Role / Department: ${trimmedRole}`,
      `Estimated Seats: ${seats}`,
      "",
      "Inquiry Details:",
      trimmedMsg,
    ]
      .join("\n")
      .slice(0, 4000);

    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: formattedSubject,
          description: formattedDescription,
          website,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        success?: boolean;
      } | null;

      if (!res.ok) {
        setError(
          data?.error || "Unable to submit your request. Please try again."
        );
        return;
      }

      setSubmittedOrg(trimmedOrg);
      setSubmittedEmail(email.trim().toLowerCase());
      setOrganization("");
      setRole("");
      setMessage("");
      setWebsite("");
    } catch {
      setError(
        "Network error while submitting your request. Please check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedOrg && submittedEmail) {
    return (
      <div className="bg-chamber/90 border border-cleared/30 rounded-2xl p-6 sm:p-10 text-center shadow-xl shadow-black/30">
        <div className="w-14 h-14 rounded-2xl bg-cleared/15 border border-cleared/30 flex items-center justify-center mx-auto mb-5">
          <CheckCircle2 className="w-7 h-7 text-cleared" aria-hidden="true" />
        </div>
        <h3 className="text-2xl sm:text-3xl font-black text-clean mb-3">
          Pilot Request Received
        </h3>
        <p className="text-edge text-sm sm:text-base leading-relaxed max-w-lg mx-auto mb-6">
          Thank you for reaching out on behalf of{" "}
          <span className="text-clean font-semibold">{submittedOrg}</span>. Our
          partnerships team will follow up directly from{" "}
          <span className="text-clean font-semibold">support@presenz.tech</span>{" "}
          to{" "}
          <span className="text-signal font-semibold break-all">
            {submittedEmail}
          </span>
          .
        </p>
        <button
          type="button"
          onClick={() => {
            setSubmittedOrg(null);
            setSubmittedEmail(null);
            setError(null);
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full bg-signal hover:bg-depth text-white text-sm font-semibold transition-all duration-200"
        >
          Submit Another Inquiry
        </button>
      </div>
    );
  }

  return (
    <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-5 sm:p-8 md:p-10 shadow-2xl shadow-black/40">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-5 border-b border-edge/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-signal" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-clean text-sm font-bold">
              Request an Institutional Pilot or Demo
            </p>
            <p className="text-edge/70 text-xs">
              Direct response from support@presenz.tech
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-cleared bg-cleared/10 border border-cleared/25 rounded-full px-3 py-1">
          From $15/seat/year
        </span>
      </div>

      {/* Inline Buyer vs. Individual Clarification Banner */}
      <div className="flex items-start gap-2.5 rounded-xl bg-obsidian/85 border border-signal/30 px-4 py-3 mb-6 text-xs sm:text-sm text-edge leading-relaxed">
        <Info
          className="w-4 h-4 text-signal shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p>
          <span className="text-clean font-semibold">
            Partnerships &amp; Group Licensing Inquiry
          </span>{" "}
          — This form sends a message to our team (not an AI interviewer).
          Preparing for your own interview?{" "}
          <Link
            href="/sign-up"
            className="text-signal hover:text-clean font-semibold underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            Start Free in Recruitment →
          </Link>
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Hidden spam honeypot */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="inst-website">Website</label>
          <input
            id="inst-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="hidden"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="inst-name"
              className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
            >
              Your Name
            </label>
            <input
              id="inst-name"
              type="text"
              required
              maxLength={120}
              autoComplete="name"
              placeholder="Dr. Jordan Taylor"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all"
            />
          </div>

          <div>
            <label
              htmlFor="inst-email"
              className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
            >
              Work or School Email
            </label>
            <input
              id="inst-email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              placeholder="jtaylor@university.edu"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="inst-org"
              className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
            >
              Organization Name
            </label>
            <input
              id="inst-org"
              type="text"
              required
              maxLength={120}
              placeholder="State University Career Center"
              value={organization}
              onChange={(e) => {
                setOrganization(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all"
            />
          </div>

          <div>
            <label
              htmlFor="inst-role"
              className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
            >
              Role / Department
            </label>
            <input
              id="inst-role"
              type="text"
              required
              maxLength={120}
              placeholder="Director of Career Readiness"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="inst-seats"
            className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
          >
            Estimated Seats
          </label>
          <select
            id="inst-seats"
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all"
          >
            {SEAT_OPTIONS.map((opt) => (
              <option key={opt} value={opt} className="bg-obsidian text-clean">
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="inst-message"
            className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
          >
            Team / Cohort Licensing Details
          </label>
          <textarea
            id="inst-message"
            required
            minLength={10}
            maxLength={3000}
            rows={4}
            placeholder="e.g., We want to pilot Presenz for 120 graduating seniors ahead of spring recruiting starting next month..."
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (error) setError(null);
            }}
            className="w-full min-h-[120px] px-4 py-3 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all resize-y"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-flag/10 border border-flag/30 px-4 py-3 text-sm text-flag"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <p className="text-xs text-edge/60 leading-relaxed">
            Pilot setup typically takes less than one week with zero IT lift.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-7 py-2.5 rounded-full bg-signal hover:bg-depth disabled:opacity-60 text-white text-sm font-semibold transition-all duration-200 hover:shadow-lg hover:shadow-signal/25 shrink-0"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Sending Request…
              </>
            ) : (
              <>
                <Send className="w-4 h-4" aria-hidden="true" />
                Request Pilot / Demo
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
