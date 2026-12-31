"use client";

import { useState, useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import Link from "next/link";
import { ArrowLeft, Wand2, Copy, CheckCircle, RotateCcw } from "lucide-react";

// ───────────────────────────────────────────────────────────────────────────────
function GuestGate({ featureName }: { featureName: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <div className="max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-signal/10 flex items-center justify-center mx-auto mb-6">
          <span className="text-3xl">⚡</span>
        </div>
        <h2 className="text-2xl font-black text-clean mb-3">Sign in to use {featureName}</h2>
        <p className="text-edge text-sm mb-6">Create a free account to access all Presenz features and track your progress.</p>
        <a href="/sign-in" className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-6 py-3 rounded-full transition-all">
          Sign In / Sign Up
        </a>
        <div className="mt-4">
          <a href="/dashboard" className="text-edge/60 text-sm hover:text-edge transition-colors">← Back to Dashboard</a>
        </div>
      </div>
    </div>
  );
}

export default function CoverLetterPage() {
  const { data: _baSession, isPending: _baPending } = useSession();
  const userId = _baSession?.user?.id;
  const isLoaded = !_baPending;
  const [mounted, setMounted] = useState(false);
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [userBackground, setUserBackground] = useState("");
  const [generating, setGenerating] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  if (mounted && isLoaded && !userId) {
    return <GuestGate featureName="Cover Letter Generator" />;
  }

  const handleGenerate = async () => {
    if (!jobTitle.trim() || !company.trim()) return;

    setGenerating(true);
    setError("");
    setCoverLetter("");

    try {
      const res = await fetch("/api/recruitment/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobTitle,
          company,
          jobDescription,
          userBackground,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Generation failed. Please try again.");
        return;
      }

      setCoverLetter(data.coverLetter);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(coverLetter);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      {/* Back */}
      <Link
        href="/dashboard/recruitment"
        className="inline-flex items-center gap-2 text-edge text-sm hover:text-clean transition-colors mb-8"
      >
        <ArrowLeft size={14} /> Back to Recruitment
      </Link>

      <div className="mb-8">
        <span className="text-signal text-xs font-black uppercase tracking-widest block mb-2">
          Recruitment · Cover Letter
        </span>
        <h1 className="text-3xl font-black text-clean mb-2">
          AI Cover Letter Generator
        </h1>
        <p className="text-edge text-sm">
          Personalized, authentic cover letters in seconds. No templates. No
          generic fluff. Just a letter that actually sounds like you.
        </p>
      </div>

      {!coverLetter ? (
        <div className="space-y-5">
          {/* Job info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
                Job Title *
              </label>
              <input
                type="text"
                placeholder="e.g. Product Manager"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
              />
            </div>
            <div>
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
                Company *
              </label>
              <input
                type="text"
                placeholder="e.g. Stripe"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              Job Description{" "}
              <span className="text-edge/40 normal-case font-normal">
                (paste key requirements — the more context, the better)
              </span>
            </label>
            <textarea
              rows={5}
              placeholder="Paste the job description or key requirements here..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              className="w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors resize-none"
            />
          </div>

          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              Your Background{" "}
              <span className="text-edge/40 normal-case font-normal">
                (2-3 sentences about your experience)
              </span>
            </label>
            <textarea
              rows={3}
              placeholder="e.g. 3 years in product management at SaaS startups. Led 0→1 launches, managed cross-functional teams of 8..."
              value={userBackground}
              onChange={(e) => setUserBackground(e.target.value)}
              className="w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors resize-none"
            />
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-flag/10 border border-flag/20 text-flag text-sm">
              {error}
            </div>
          )}

          <button
            onClick={handleGenerate}
            disabled={!jobTitle.trim() || !company.trim() || generating}
            className={`w-full flex items-center justify-center gap-2 font-bold py-4 rounded-full transition-all ${
              jobTitle.trim() && company.trim() && !generating
                ? "bg-signal hover:bg-depth text-white"
                : "bg-chamber/40 text-edge/30 cursor-not-allowed"
            }`}
          >
            {generating ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Writing your letter...
              </>
            ) : (
              <>
                <Wand2 size={16} /> Generate Cover Letter
              </>
            )}
          </button>

          <p className="text-edge/40 text-xs text-center">
            Powered by Presenz AI · Takes 5-10 seconds
          </p>
        </div>
      ) : (
        /* Result */
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-clean font-bold text-lg">Your Cover Letter</h2>
            <div className="flex gap-2">
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-2 border border-edge/30 text-clean text-sm font-semibold px-4 py-2 rounded-full hover:border-edge/50 transition-all"
              >
                {copied ? (
                  <>
                    <CheckCircle size={14} className="text-cleared" /> Copied!
                  </>
                ) : (
                  <>
                    <Copy size={14} /> Copy
                  </>
                )}
              </button>
              <button
                onClick={() => { setCoverLetter(""); setError(""); }}
                className="inline-flex items-center gap-2 border border-edge/30 text-edge text-sm font-semibold px-4 py-2 rounded-full hover:border-edge/50 transition-all"
              >
                <RotateCcw size={14} /> Regenerate
              </button>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10 font-sans text-clean text-sm leading-7 whitespace-pre-wrap">
            {coverLetter}
          </div>

          <div className="mt-4 p-4 rounded-xl bg-signal/5 border border-signal/10">
            <p className="text-edge text-xs leading-relaxed">
              <span className="text-signal font-semibold">Pro tip:</span> Read
              it out loud. If it doesn&apos;t sound like you, regenerate with more
              specific background info. The more context you give, the better the
              output.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
