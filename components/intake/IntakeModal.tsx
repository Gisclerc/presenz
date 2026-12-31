"use client";

// ─────────────────────────────────────────────────────────────────────────────
// components/intake/IntakeModal.tsx — Shared Intake Modal Shell
// Sprint: Intake Forms — 2026-08-02
//
// Backdrop + centered card with backdrop-blur. Hosts one of the three
// module intake forms. Handles open/close animation.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import RecruitmentIntakeForm from "./RecruitmentIntakeForm";
import DevelopmentIntakeForm from "./DevelopmentIntakeForm";
import LearningIntakeForm from "./LearningIntakeForm";
import type { Module, IntakeFormData } from "@/hooks/useModuleIntake";

interface IntakeModalProps {
  module: Module;
  prefillData?: Record<string, unknown> | null;
  onComplete: (data: IntakeFormData) => Promise<void>;
  onSkip: () => void;
}

export default function IntakeModal({
  module,
  prefillData,
  onComplete,
  onSkip,
}: IntakeModalProps) {
  const [visible, setVisible] = useState(false);

  // Animate in on mount
  useEffect(() => {
    const t = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(t);
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center px-4 transition-all duration-300 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`${
        module === "learning"
          ? "Learning"
          : module === "recruitment"
          ? "Recruitment"
          : "Development"
      } intake form`}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-obsidian/80 backdrop-blur-sm"
        onClick={onSkip}
        aria-hidden="true"
      />

      {/* Modal card */}
      <div
        className={`relative z-10 w-full max-w-lg bg-chamber border border-edge/15 rounded-2xl shadow-2xl transition-all duration-300 ${
          visible ? "translate-y-0 scale-100" : "translate-y-4 scale-95"
        }`}
      >
        {/* Close button */}
        <button
          onClick={onSkip}
          className="absolute top-4 right-4 text-edge/50 hover:text-edge transition-colors p-1 rounded-lg hover:bg-edge/10"
          aria-label="Skip intake"
        >
          <X size={16} />
        </button>

        {/* Form content */}
        <div className="p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
          {module === "recruitment" && (
            <RecruitmentIntakeForm
              prefillData={prefillData}
              onSubmit={onComplete}
              onSkip={onSkip}
            />
          )}
          {module === "development" && (
            <DevelopmentIntakeForm
              prefillData={prefillData}
              onSubmit={onComplete}
              onSkip={onSkip}
            />
          )}
          {module === "learning" && (
            <LearningIntakeForm
              prefillData={prefillData}
              onSubmit={onComplete}
              onSkip={onSkip}
            />
          )}
        </div>
      </div>
    </div>
  );
}
