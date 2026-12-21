"use client";

// ─────────────────────────────────────────────────────────────────────────────
// components/intake/IntakeGate.tsx — Module Intake Gate (client wrapper)
// Sprint: Intake Forms — 2026-08-02
//
// Renders the intake modal overlay on top of any module page.
// Can be dropped into any server page as a client island.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect } from "react";
import IntakeModal from "./IntakeModal";
import { useModuleIntake } from "@/hooks/useModuleIntake";
import type { Module } from "@/hooks/useModuleIntake";

interface IntakeGateProps {
  module: Module;
}

export default function IntakeGate({ module }: IntakeGateProps) {
  const [mounted, setMounted] = useState(false);
  const { showIntakeModal, intakeData, isLoading, saveIntake, skipIntake } =
    useModuleIntake(module);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Don't render during SSR or initial load to avoid hydration mismatch and flash
  if (!mounted || isLoading || !showIntakeModal) return null;

  return (
    <IntakeModal
      module={module}
      prefillData={intakeData}
      onComplete={saveIntake}
      onSkip={skipIntake}
    />
  );
}
