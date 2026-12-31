"use client";

import { useState, useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import Link from "next/link";
import { ArrowLeft, DollarSign, Search, AlertCircle, TrendingUp, ExternalLink } from "lucide-react";

const EXPERIENCE_LEVELS = [
  { value: "entry", label: "Entry Level", desc: "0–2 years" },
  { value: "mid", label: "Mid-Level", desc: "3–5 years" },
  { value: "senior", label: "Senior", desc: "6–10 years" },
  { value: "staff", label: "Staff / Principal", desc: "10+ years" },
];

interface SalaryData {
  salaryMin: number;
  salaryMax: number;
  salaryMedian: number;
  salaryMinFormatted: string;
  salaryMaxFormatted: string;
  salaryMedianFormatted: string;
  role: string;
  city: string;
  experienceLevel: string;
  marketNotes: string;
  negotiationTips: string[];
  dataPoints: string[];
  disclaimer: string;
}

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

export default function SalaryResearchPage() {
  const { data: _baSession, isPending: _baPending } = useSession();
  const userId = _baSession?.user?.id;
  const isLoaded = !_baPending;
  const [mounted, setMounted] = useState(false);
  const [jobTitle, setJobTitle] = useState("");
  const [city, setCity] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("mid");
  const [loading, setLoading] = useState(false);
  const [salaryData, setSalaryData] = useState<SalaryData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (mounted && isLoaded && !userId) {
    return <GuestGate featureName="Salary Research" />;
  }

  const handleResearch = async () => {
    if (!jobTitle.trim() || !city.trim()) return;

    setLoading(true);
    setError(null);
    setSalaryData(null);

    try {
      const res = await fetch("/api/recruitment/salary-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobTitle, city, experienceLevel }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Research failed");
      }

      setSalaryData(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Research failed. Please try again.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && jobTitle.trim() && city.trim()) {
      handleResearch();
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <Link
        href="/dashboard/recruitment"
        className="inline-flex items-center gap-2 text-edge text-sm hover:text-clean transition-colors mb-8"
      >
        <ArrowLeft size={14} /> Back to Recruitment
      </Link>

      <div className="mb-8">
        <span className="text-signal text-xs font-black uppercase tracking-widest block mb-2">
          Recruitment · Salary
        </span>
        <h1 className="text-3xl font-black text-clean mb-2">Salary Research</h1>
        <p className="text-edge text-sm">
          Know your number before you walk in. Research market rates for your role and location — then practice the conversation.
        </p>
      </div>

      {/* Research Form */}
      <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="text-clean text-xs font-bold uppercase tracking-wider block mb-2">
              Job Title
            </label>
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="e.g. Software Engineer"
              className="w-full bg-obsidian/60 border border-edge/20 rounded-xl px-4 py-3 text-clean text-sm placeholder:text-edge/40 outline-none focus:border-signal/40 transition-colors"
            />
          </div>
          <div>
            <label className="text-clean text-xs font-bold uppercase tracking-wider block mb-2">
              City
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="e.g. San Francisco, CA"
              className="w-full bg-obsidian/60 border border-edge/20 rounded-xl px-4 py-3 text-clean text-sm placeholder:text-edge/40 outline-none focus:border-signal/40 transition-colors"
            />
          </div>
        </div>

        <div className="mb-5">
          <label className="text-clean text-xs font-bold uppercase tracking-wider block mb-2">
            Experience Level
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {EXPERIENCE_LEVELS.map((level) => (
              <button
                key={level.value}
                onClick={() => setExperienceLevel(level.value)}
                className={`p-3 rounded-xl border text-left transition-all ${
                  experienceLevel === level.value
                    ? "border-signal/40 bg-signal/10"
                    : "border-edge/20 bg-obsidian/40 hover:border-edge/30"
                }`}
              >
                <span className="text-clean text-xs font-bold block">{level.label}</span>
                <span className="text-edge/60 text-xs">{level.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handleResearch}
          disabled={loading || !jobTitle.trim() || !city.trim()}
          className="w-full bg-signal hover:bg-depth text-white font-bold py-3.5 rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loading ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Researching...
            </>
          ) : (
            <>
              <Search size={16} /> Research Salary
            </>
          )}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 rounded-xl bg-alert/10 border border-alert/20 flex items-start gap-3 mb-6">
          <AlertCircle size={16} className="text-alert mt-0.5 flex-shrink-0" />
          <p className="text-clean text-sm">{error}</p>
        </div>
      )}

      {/* Results */}
      {salaryData && (
        <div className="space-y-5">
          {/* Salary range card */}
          <div className="p-6 rounded-2xl bg-signal/5 border border-signal/20">
            <div className="flex items-center gap-2 mb-4">
              <DollarSign size={16} className="text-signal" />
              <h2 className="text-clean font-black text-lg">
                {salaryData.role} · {salaryData.city}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div className="text-center p-3 rounded-xl bg-chamber/60 border border-edge/10">
                <div className="text-edge/60 text-xs mb-1">Floor</div>
                <div className="text-clean font-black text-xl">{salaryData.salaryMinFormatted}</div>
                <div className="text-edge/40 text-xs">minimum</div>
              </div>
              <div className="text-center p-3 rounded-xl bg-signal/10 border border-signal/20">
                <div className="text-signal text-xs font-bold mb-1">MEDIAN</div>
                <div className="text-clean font-black text-2xl">{salaryData.salaryMedianFormatted}</div>
                <div className="text-signal/60 text-xs">market midpoint</div>
              </div>
              <div className="text-center p-3 rounded-xl bg-chamber/60 border border-edge/10">
                <div className="text-edge/60 text-xs mb-1">Ceiling</div>
                <div className="text-clean font-black text-xl">{salaryData.salaryMaxFormatted}</div>
                <div className="text-edge/40 text-xs">maximum</div>
              </div>
            </div>

            {/* Range bar */}
            <div className="relative h-2 bg-edge/10 rounded-full overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-signal/40 to-signal rounded-full"
                style={{ width: "100%" }}
              />
              <div
                className="absolute inset-y-0 w-0.5 bg-white rounded-full"
                style={{
                  left: `${((salaryData.salaryMedian - salaryData.salaryMin) / (salaryData.salaryMax - salaryData.salaryMin)) * 100}%`,
                }}
              />
            </div>
            <div className="flex justify-between text-edge/40 text-xs mt-1">
              <span>{salaryData.salaryMinFormatted}</span>
              <span>{salaryData.salaryMaxFormatted}</span>
            </div>
          </div>

          {/* Market notes */}
          <div className="p-5 rounded-xl bg-chamber/60 border border-edge/10">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp size={14} className="text-cleared" />
              <h3 className="text-clean text-xs font-bold uppercase tracking-wider">Market Context</h3>
            </div>
            <p className="text-edge text-sm leading-relaxed">{salaryData.marketNotes}</p>
          </div>

          {/* Data points */}
          {salaryData.dataPoints?.length > 0 && (
            <div className="p-5 rounded-xl bg-chamber/40 border border-edge/10">
              <h3 className="text-clean text-xs font-bold uppercase tracking-wider mb-3">
                Key Factors
              </h3>
              <ul className="space-y-2">
                {salaryData.dataPoints.map((point, i) => (
                  <li key={i} className="flex items-start gap-2 text-edge text-sm">
                    <span className="text-signal mt-1">·</span>
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Negotiation tips */}
          {salaryData.negotiationTips?.length > 0 && (
            <div className="p-5 rounded-xl bg-cleared/5 border border-cleared/15">
              <h3 className="text-clean text-xs font-bold uppercase tracking-wider mb-3">
                Negotiation Tips
              </h3>
              <ul className="space-y-2">
                {salaryData.negotiationTips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-3 text-edge text-sm">
                    <span className="text-cleared font-bold flex-shrink-0">{i + 1}.</span>
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Primary sources */}
          <div className="p-5 rounded-xl bg-chamber/40 border border-edge/10">
            <h3 className="text-clean text-xs font-bold uppercase tracking-wider mb-3">
              Verify Through Primary Sources
            </h3>
            <div className="flex flex-wrap gap-2">
              {[
                { name: "Glassdoor", url: "https://glassdoor.com/Salaries" },
                { name: "LinkedIn Salary", url: "https://linkedin.com/salary" },
                { name: "BLS.gov", url: "https://bls.gov/oes" },
                { name: "Indeed", url: "https://indeed.com/career/salaries" },
              ].map((source) => (
                <a
                  key={source.name}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-edge/20 text-edge text-xs hover:border-signal/30 hover:text-signal transition-all"
                >
                  {source.name} <ExternalLink size={10} />
                </a>
              ))}
            </div>
          </div>

          {/* MANDATORY DISCLAIMER — non-negotiable, always visible */}
          <div className="p-4 rounded-xl bg-alert/5 border border-alert/20 flex items-start gap-3">
            <AlertCircle size={16} className="text-alert mt-0.5 flex-shrink-0" />
            <p className="text-edge text-xs leading-relaxed">{salaryData.disclaimer}</p>
          </div>

          {/* CTA: Practice negotiation */}
          <div className="p-5 rounded-xl bg-signal/10 border border-signal/20 text-center">
            <p className="text-clean font-bold text-sm mb-1">Ready to practice the conversation?</p>
            <p className="text-edge text-xs mb-3">
              Head to Learning and run the Offer Negotiation simulation with your real numbers.
            </p>
            <Link
              href="/dashboard/learning/session/negotiation"
              className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-5 py-2.5 rounded-full text-sm transition-all"
            >
              Practice Negotiation <span>→</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
