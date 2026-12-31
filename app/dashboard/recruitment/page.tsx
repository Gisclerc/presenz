import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText, Mail, Mic, DollarSign } from "lucide-react";
import ModuleProfileBar from "@/components/intake/ModuleProfileBar";
import { EvaluationPreviewCard } from "@/components/evaluation/EvaluationPreviewCard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recruitment — Career Readiness",
};

const tools = [
  {
    id: "resume",
    name: "Resume Analysis",
    description:
      "Upload your resume. Get AI-powered feedback on structure, keywords, and impact — in under 60 seconds.",
    icon: FileText,
    href: "/dashboard/recruitment/resume",
    cta: "Analyze Resume",
    color: "#1A6EFF",
    badge: null,
  },
  {
    id: "cover",
    name: "Cover Letter Generator",
    description:
      "Paste the job description. Get a personalized, authentic cover letter that sounds like you — not a template.",
    icon: Mail,
    href: "/dashboard/recruitment/cover",
    cta: "Generate Cover Letter",
    color: "#1A6EFF",
    badge: "AI",
  },
  {
    id: "interview",
    name: "Mock Interview",
    description:
      "Practice with AI-generated questions tailored to your role. Get scored on STAR structure, clarity, and specificity.",
    icon: Mic,
    href: "/dashboard/recruitment/interview",
    cta: "Begin Interview Prep",
    color: "#1A6EFF",
    badge: "Core",
  },
  {
    id: "negotiate",
    name: "Salary Negotiation",
    description:
      "Know your number. Practice the conversation. Walk in with data, walk out with more.",
    icon: DollarSign,
    href: "/dashboard/recruitment/salary",
    cta: "Research Salary",
    color: "#1A6EFF",
    badge: "New",
    disabled: false,
  },
];

export default async function RecruitmentPage() {
  // No redirect — guests can browse the tool cards
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="mb-10">
        <span className="text-signal text-xs font-black uppercase tracking-widest block mb-2">
          Recruitment · Career Readiness
        </span>
        <h1 className="text-3xl font-black text-clean mb-3">
          Land the job. Own the offer.
        </h1>
        <p className="text-edge text-sm max-w-lg">
          From resume to offer letter — every tool you need to navigate the job
          market with precision and confidence.
        </p>
      </div>

      {/* Pre-Session Evaluation Transparency Preview */}
      <EvaluationPreviewCard module="recruitment" className="mb-6" />

      {/* Active Career Profile Bar + Cross-Module Synced Intake Modal */}
      <ModuleProfileBar module="recruitment" />

      {/* Tool Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <div
              key={tool.id}
              className={`p-6 rounded-2xl bg-chamber/60 border border-edge/10 transition-all duration-300 ${
                tool.disabled ? "opacity-60" : "hover:border-signal/20"
              }`}
            >
              <div className="flex items-start justify-between mb-4">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${tool.color}15` }}
                >
                  <Icon size={20} style={{ color: tool.color }} />
                </div>
                {tool.badge && (
                  <span
                    className="text-xs font-bold px-2 py-1 rounded-full"
                    style={{
                      color: tool.color,
                      backgroundColor: `${tool.color}15`,
                    }}
                  >
                    {tool.badge}
                  </span>
                )}
              </div>

              <h3 className="text-clean font-black text-lg mb-2">{tool.name}</h3>
              <p className="text-edge text-sm leading-relaxed mb-5">
                {tool.description}
              </p>

              {tool.disabled ? (
                <span className="text-edge/40 text-sm font-semibold">
                  {tool.cta}
                </span>
              ) : (
                <Link
                  href={tool.href}
                  className="inline-flex items-center gap-2 py-2 min-h-[40px] text-sm font-bold text-signal hover:text-depth transition-colors"
                >
                  {tool.cta} <ArrowRight size={14} />
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {/* Progress teaser */}
      <div className="mt-8 p-5 rounded-xl bg-signal/5 border border-signal/10 flex items-center gap-4">
        <div className="w-10 h-10 rounded-xl bg-signal/10 flex items-center justify-center flex-shrink-0">
          <ArrowRight size={18} className="text-signal" />
        </div>
        <div>
          <p className="text-clean text-sm font-semibold mb-0.5">
            Pro tip: Start with Recruitment
          </p>
          <p className="text-edge text-xs">
            The mock interview builds your readiness score fastest — and what
            you learn there makes every other tool more powerful.
          </p>
        </div>
      </div>
    </div>
  );
}
