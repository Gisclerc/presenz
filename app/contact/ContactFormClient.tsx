"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Mail, Send } from "lucide-react";
import { useSession } from "@/lib/auth-client";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_SUBJECT_LENGTH = 200;
const MIN_DESCRIPTION_LENGTH = 10;
const MAX_DESCRIPTION_LENGTH = 4000;

interface ContactFormClientProps {
  initialSubject?: string;
}

export default function ContactFormClient({
  initialSubject = "",
}: ContactFormClientProps) {
  const { data: session } = useSession();
  const userNameEdited = useRef(false);
  const userEmailEdited = useRef(false);

  const sanitizedInitialSubject = initialSubject
    .replace(/[\r\n\t\x00-\x1F\x7F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState(sanitizedInitialSubject);
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  useEffect(() => {
    if (session?.user?.name && !userNameEdited.current) {
      setName(session.user.name);
    }
    if (session?.user?.email && !userEmailEdited.current) {
      setEmail(session.user.email);
    }
  }, [session?.user?.name, session?.user?.email]);

  function validateForm(): string | null {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedSubject = subject.trim();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      return "Please enter your name (2–120 characters).";
    }
    if (
      !trimmedEmail ||
      trimmedEmail.length > 254 ||
      !EMAIL_REGEX.test(trimmedEmail)
    ) {
      return "Please enter a valid email address.";
    }
    if (
      trimmedSubject.length < 2 ||
      trimmedSubject.length > MAX_SUBJECT_LENGTH
    ) {
      return `Please enter a subject (2–${MAX_SUBJECT_LENGTH} characters).`;
    }
    if (
      trimmedDescription.length < MIN_DESCRIPTION_LENGTH ||
      trimmedDescription.length > MAX_DESCRIPTION_LENGTH
    ) {
      return `Please enter a description (${MIN_DESCRIPTION_LENGTH}–${MAX_DESCRIPTION_LENGTH} characters).`;
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim(),
          description: description.trim(),
          website,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        success?: boolean;
      } | null;

      if (!res.ok) {
        setError(
          data?.error || "Unable to send your message. Please try again."
        );
        return;
      }

      setSubmittedEmail(email.trim().toLowerCase());
      setSubject("");
      setDescription("");
      setWebsite("");
    } catch {
      setError(
        "Network error while sending your message. Please check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setSubmittedEmail(null);
    setError(null);
    setSubject("");
    setDescription("");
    setWebsite("");
  }

  if (submittedEmail) {
    return (
      <div className="bg-chamber/90 border border-cleared/30 rounded-2xl p-6 sm:p-10 text-center shadow-xl shadow-black/30">
        <div className="w-14 h-14 rounded-2xl bg-cleared/15 border border-cleared/30 flex items-center justify-center mx-auto mb-5">
          <CheckCircle2 className="w-7 h-7 text-cleared" aria-hidden="true" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-clean mb-3">
          Message Sent
        </h2>
        <p className="text-edge text-sm sm:text-base leading-relaxed max-w-lg mx-auto mb-6">
          Thank you for reaching out. Your message has been received by our
          team, and we will reply directly from{" "}
          <span className="text-clean font-semibold">support@presenz.tech</span>{" "}
          to{" "}
          <span className="text-signal font-semibold break-all">
            {submittedEmail}
          </span>
          .
        </p>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full bg-signal hover:bg-depth text-white text-sm font-semibold transition-all duration-200"
        >
          Send Another Message
        </button>
      </div>
    );
  }

  return (
    <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-5 sm:p-8 md:p-10 shadow-2xl shadow-black/40">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-6 mb-6 border-b border-edge/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center shrink-0">
            <Mail className="w-4 h-4 text-signal" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-clean text-sm font-bold">Direct Support Form</p>
            <p className="text-edge/70 text-xs break-words">
              Replies are sent from support@presenz.tech
            </p>
          </div>
        </div>
        <span className="text-xs text-edge/60">All fields required</span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Hidden spam honeypot */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="contact-website">Website</label>
          <input
            id="contact-website"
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
              htmlFor="contact-name"
              className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
            >
              Name
            </label>
            <input
              id="contact-name"
              name="name"
              type="text"
              required
              maxLength={120}
              autoComplete="name"
              placeholder="Your full name"
              value={name}
              onChange={(e) => {
                userNameEdited.current = true;
                setName(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all"
            />
          </div>

          <div>
            <label
              htmlFor="contact-email"
              className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
            >
              Email Address
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                userEmailEdited.current = true;
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label
              htmlFor="contact-subject"
              className="block text-xs font-semibold uppercase tracking-wider text-edge"
            >
              Subject
            </label>
            <span className="text-[11px] text-edge/50 tabular-nums">
              {subject.length}/{MAX_SUBJECT_LENGTH}
            </span>
          </div>
          <input
            id="contact-subject"
            name="subject"
            type="text"
            required
            maxLength={MAX_SUBJECT_LENGTH}
            placeholder="How can we help?"
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              if (error) setError(null);
            }}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label
              htmlFor="contact-description"
              className="block text-xs font-semibold uppercase tracking-wider text-edge"
            >
              Description
            </label>
            <span className="text-[11px] text-edge/50 tabular-nums">
              {description.length}/{MAX_DESCRIPTION_LENGTH}
            </span>
          </div>
          <textarea
            id="contact-description"
            name="description"
            required
            minLength={MIN_DESCRIPTION_LENGTH}
            maxLength={MAX_DESCRIPTION_LENGTH}
            rows={6}
            placeholder="Tell us about your question, feedback, or support request..."
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (error) setError(null);
            }}
            className="w-full min-h-[140px] px-4 py-3 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all resize-y"
          />
          <p className="mt-1.5 text-xs text-edge/50">
            Minimum {MIN_DESCRIPTION_LENGTH} characters.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-flag/10 border border-flag/30 px-4 py-3 text-sm text-flag"
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="break-words">{error}</span>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <p className="text-xs text-edge/60 leading-relaxed">
            Our team reviews every message directly and responds from{" "}
            <span className="text-edge">support@presenz.tech</span>.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-7 py-2.5 rounded-full bg-signal hover:bg-depth disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-all duration-200 hover:shadow-lg hover:shadow-signal/25 shrink-0"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Sending…
              </>
            ) : (
              <>
                <Send className="w-4 h-4" aria-hidden="true" />
                Send Message
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
