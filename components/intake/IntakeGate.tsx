"use client";

// ─────────────────────────────────────────────────────────────────────────────
// components/intake/IntakeGate.tsx — Module Intake Gate (client wrapper)
// Sprint: Intake Forms — 2026-08-02
//
// Renders the intake modal overlay on top of any module page.
// Can be dropped into any server page as a client island.
// ─────────────────────────────────────────────────────────────────────────────

import IntakeModal from "./IntakeModal";
import { useModuleIntake } from "@/hooks/useModuleIntake";
import type { Module } from "@/hooks/useModuleIntake";

interface IntakeGateProps {
  module: Module;
}

export default function IntakeGate({ module }: IntakeGateProps) {
  const { showIntakeModal, intakeData, isLoading, saveIntake, skipIntake } =
    useModuleIntake(module);

  // Don't render during load to avoid flash
  if (isLoading || !showIntakeModal) return null;

  return (
    <IntakeModal
      module={module}
      prefillData={intakeData}
      onComplete={saveIntake}
      onSkip={skipIntake}
    />
  );
}
