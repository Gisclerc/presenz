"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import {
  MODULE_DISPLAY_NAMES,
  MODULE_FOCUS_EVENT,
  persistClientFocusModule,
  type ModuleFocusEventDetail,
  type ModuleId,
} from "@/lib/module-focus";

export interface DashboardModuleCta {
  label: string;
  href: string;
}

export interface DashboardModuleCardConfig {
  id: ModuleId;
  name: string;
  tagline: string;
  description: string;
  color: string;
  href: string;
  iconSrc: string;
  ctas: DashboardModuleCta[];
  stat: string;
}

interface ModuleFocusGridProps {
  userId: string;
  initialIsAllThree: boolean;
  initialFocusedModule: ModuleId | null;
  modules: DashboardModuleCardConfig[];
}

export function ModuleFocusGrid({
  userId,
  initialIsAllThree,
  initialFocusedModule,
  modules,
}: ModuleFocusGridProps) {
  const [focusedModule, setFocusedModule] = useState<ModuleId | null>(
    initialFocusedModule
  );
  const [isAllThree] = useState<boolean>(initialIsAllThree);
  const [switchingTo, setSwitchingTo] = useState<ModuleId | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    setFocusedModule(initialFocusedModule);
  }, [initialFocusedModule]);

  useEffect(() => {
    const handleFocusEvent = (event: Event) => {
      const customEvent = event as CustomEvent<ModuleFocusEventDetail>;
      if (customEvent.detail?.userId === userId) {
        setFocusedModule(customEvent.detail.moduleId);
      }
    };
    window.addEventListener(MODULE_FOCUS_EVENT, handleFocusEvent);
    return () =>
      window.removeEventListener(MODULE_FOCUS_EVENT, handleFocusEvent);
  }, [userId]);

  const handleSelectFocus = async (targetId: ModuleId) => {
    if (focusedModule === targetId && !switchingTo) return;
    const previousFocus = focusedModule;
    setSyncError(null);
    setFocusedModule(targetId);
    persistClientFocusModule(userId, targetId);

    if (!isAllThree) {
      setSwitchingTo(targetId);
      try {
        const response = await fetch("/api/user/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active_modules: [targetId] }),
        });
        if (!response.ok) {
          throw new Error("Failed to persist module focus");
        }
      } catch {
        setFocusedModule(previousFocus);
        persistClientFocusModule(userId, previousFocus);
        setSyncError("Could not update your active module. Please try again.");
      } finally {
        setSwitchingTo(null);
      }
    }
  };

  const focusedName = focusedModule ? MODULE_DISPLAY_NAMES[focusedModule] : null;

  return (
    <section aria-label="Your Modules">
      {/* Focus Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-clean font-black text-lg uppercase tracking-wider">
            Your Modules
          </h2>
          <p className="text-edge/70 text-xs mt-1">
            {focusedName
              ? `Currently focusing on ${focusedName}. Other modules are dimmed to keep you locked in.`
              : "All three modules enabled — select which module you want to start with first."}
          </p>
        </div>

        {/* Compact 3-pill focus switcher */}
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Switch module focus"
        >
          {modules.map((mod) => {
            const isSelected = focusedModule === mod.id;
            const isLoadingThis = switchingTo === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => void handleSelectFocus(mod.id)}
                disabled={switchingTo !== null}
                aria-pressed={isSelected}
                data-focus-pill={mod.id}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition-all duration-200 whitespace-nowrap disabled:opacity-60 ${
                  isSelected
                    ? "shadow-sm"
                    : "bg-chamber/40 border-white/10 text-edge/55 hover:text-clean hover:border-white/20"
                }`}
                style={
                  isSelected
                    ? {
                        color: mod.color,
                        backgroundColor: `${mod.color}1A`,
                        borderColor: `${mod.color}66`,
                      }
                    : undefined
                }
              >
                {isLoadingThis ? "Switching..." : mod.name}
              </button>
            );
          })}
        </div>
      </div>

      {syncError && (
        <div
          role="alert"
          className="mb-4 px-4 py-3 rounded-xl bg-flag/10 border border-flag/30 text-flag text-xs font-medium"
        >
          {syncError}
        </div>
      )}

      {/* 3 Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        {modules.map((mod) => {
          const isFocused = focusedModule === mod.id;
          const isDimmed = focusedModule !== null && focusedModule !== mod.id;
          const isPickStartMode = isAllThree && focusedModule === null;

          if (isDimmed) {
            return (
              <div
                key={mod.id}
                data-module-card={mod.id}
                data-module-state="inactive"
                className="relative p-6 rounded-2xl bg-chamber/20 border border-white/[0.08] flex flex-col transition-all duration-300 opacity-45 grayscale"
              >
                <div className="absolute top-4 right-4">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-edge/50 text-[10px] font-bold uppercase tracking-wider">
                    Inactive
                  </span>
                </div>

                <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 overflow-hidden bg-white/5">
                  <Image
                    src={mod.iconSrc}
                    alt={mod.name}
                    width={48}
                    height={48}
                    className="w-full h-full object-cover rounded-xl"
                  />
                </div>

                <span className="text-xs font-black tracking-widest uppercase block mb-3 text-edge/50">
                  {mod.tagline}
                </span>

                <h3 className="text-xl font-black text-edge/60 mb-2">
                  {mod.name}
                </h3>

                <p className="text-edge/50 text-sm mb-5 leading-relaxed flex-1">
                  {mod.description}
                </p>

                <div className="space-y-2 mb-5">
                  {mod.ctas.map((cta) => (
                    <div
                      key={cta.href}
                      aria-disabled="true"
                      className="flex items-center justify-between w-full min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold cursor-not-allowed select-none opacity-60 bg-white/[0.02] text-edge/40"
                    >
                      <span>{cta.label}</span>
                      <ArrowRight size={12} className="opacity-50" />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void handleSelectFocus(mod.id)}
                  disabled={switchingTo !== null}
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-edge/80 hover:text-clean text-xs font-semibold transition-all disabled:opacity-50"
                >
                  {switchingTo === mod.id
                    ? "Switching..."
                    : `Switch focus to ${mod.name}`}
                </button>
              </div>
            );
          }

          if (isFocused) {
            return (
              <div
                key={mod.id}
                data-module-card={mod.id}
                data-module-state="focused"
                className="relative p-6 rounded-2xl bg-chamber/75 border-2 shadow-lg flex flex-col transition-all duration-300"
                style={{
                  borderColor: `${mod.color}66`,
                  boxShadow: `0 12px 32px -14px ${mod.color}40`,
                }}
              >
                <div className="absolute top-4 right-4">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider"
                    style={{
                      color: mod.color,
                      backgroundColor: `${mod.color}18`,
                      borderColor: `${mod.color}40`,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: mod.color }}
                    />
                    Active Focus
                  </span>
                </div>

                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 overflow-hidden"
                  style={{ backgroundColor: `${mod.color}12` }}
                >
                  <Image
                    src={mod.iconSrc}
                    alt={mod.name}
                    width={48}
                    height={48}
                    className="w-full h-full object-cover rounded-xl"
                  />
                </div>

                <span
                  className="text-xs font-black tracking-widest uppercase block mb-3"
                  style={{ color: mod.color }}
                >
                  {mod.tagline}
                </span>

                <h3 className="text-xl font-black text-clean mb-2">
                  {mod.name}
                </h3>

                <p className="text-edge text-sm mb-5 leading-relaxed flex-1">
                  {mod.description}
                </p>

                <div className="space-y-2 mb-5">
                  {mod.ctas.map((cta) => (
                    <Link
                      key={cta.href}
                      href={cta.href}
                      className="flex items-center justify-between w-full min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-all hover:bg-obsidian/50"
                      style={{
                        color: mod.color,
                        backgroundColor: `${mod.color}0D`,
                      }}
                    >
                      <span>{cta.label}</span>
                      <ArrowRight size={12} />
                    </Link>
                  ))}
                </div>

                <Link
                  href={mod.href}
                  className="inline-flex items-center gap-2 min-h-[44px] text-sm font-bold transition-all hover:opacity-90"
                  style={{ color: mod.color }}
                >
                  Open {mod.name}
                  <ArrowRight size={14} />
                </Link>
              </div>
            );
          }

          // Pick-start mode (All Three chosen, awaiting first module selection)
          return (
            <div
              key={mod.id}
              data-module-card={mod.id}
              data-module-state={isPickStartMode ? "available" : "focused"}
              className="relative p-6 rounded-2xl bg-chamber/60 border flex flex-col transition-all duration-300 hover:bg-chamber/75"
              style={{ borderColor: `${mod.color}30` }}
            >
              <div className="absolute top-4 right-4">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/5 border border-white/15 text-edge/80 text-[10px] font-bold uppercase tracking-wider">
                  Available
                </span>
              </div>

              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 overflow-hidden"
                style={{ backgroundColor: `${mod.color}12` }}
              >
                <Image
                  src={mod.iconSrc}
                  alt={mod.name}
                  width={48}
                  height={48}
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>

              <span
                className="text-xs font-black tracking-widest uppercase block mb-3"
                style={{ color: mod.color }}
              >
                {mod.tagline}
              </span>

              <h3 className="text-xl font-black text-clean mb-2">{mod.name}</h3>

              <p className="text-edge text-sm mb-5 leading-relaxed flex-1">
                {mod.description}
              </p>

              <div className="space-y-2 mb-5">
                {mod.ctas.map((cta) => (
                  <Link
                    key={cta.href}
                    href={cta.href}
                    onClick={() => persistClientFocusModule(userId, mod.id)}
                    className="flex items-center justify-between w-full min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-all hover:bg-obsidian/50"
                    style={{
                      color: mod.color,
                      backgroundColor: `${mod.color}08`,
                    }}
                  >
                    <span>{cta.label}</span>
                    <ArrowRight size={12} />
                  </Link>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void handleSelectFocus(mod.id)}
                className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-bold transition-all hover:opacity-90"
                style={{
                  color: mod.color,
                  backgroundColor: `${mod.color}18`,
                  borderColor: `${mod.color}45`,
                }}
              >
                Start with {mod.name}
                <ArrowRight size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface ReadinessModuleBreakdownProps {
  userId: string;
  initialFocusedModule: ModuleId | null;
  recruitmentScore: number;
  developmentScore: number;
  learningScore: number;
}

export function ReadinessModuleBreakdown({
  userId,
  initialFocusedModule,
  recruitmentScore,
  developmentScore,
  learningScore,
}: ReadinessModuleBreakdownProps) {
  const [focusedModule, setFocusedModule] = useState<ModuleId | null>(
    initialFocusedModule
  );

  useEffect(() => {
    setFocusedModule(initialFocusedModule);
  }, [initialFocusedModule]);

  useEffect(() => {
    const handleFocusEvent = (event: Event) => {
      const customEvent = event as CustomEvent<ModuleFocusEventDetail>;
      if (customEvent.detail?.userId === userId) {
        setFocusedModule(customEvent.detail.moduleId);
      }
    };
    window.addEventListener(MODULE_FOCUS_EVENT, handleFocusEvent);
    return () =>
      window.removeEventListener(MODULE_FOCUS_EVENT, handleFocusEvent);
  }, [userId]);

  const items: Array<{
    id: ModuleId;
    score: number;
    label: string;
    scoreClass: string;
  }> = [
    {
      id: "recruitment",
      score: recruitmentScore,
      label: "Recruitment (40%)",
      scoreClass: "text-signal",
    },
    {
      id: "development",
      score: developmentScore,
      label: "Development (35%)",
      scoreClass: "text-edge",
    },
    {
      id: "learning",
      score: learningScore,
      label: "Learning (25%)",
      scoreClass: "text-cleared",
    },
  ];

  return (
    <div className="flex flex-wrap gap-6">
      {items.map((item) => {
        const isDimmed = focusedModule !== null && focusedModule !== item.id;
        return (
          <div
            key={item.id}
            data-readiness-module={item.id}
            data-readiness-state={isDimmed ? "inactive" : "active"}
            className={`text-center transition-all duration-300 ${
              isDimmed ? "opacity-35 grayscale" : ""
            }`}
          >
            <div className={`${item.scoreClass} text-2xl font-black`}>
              {item.score}
            </div>
            <div className="text-edge/60 text-xs mt-1">{item.label}</div>
          </div>
        );
      })}
    </div>
  );
}
