// ─────────────────────────────────────────────────────────────────────────────
// AccountTypeSelector.tsx
// Sable — Sprint 2 Spatial Build | 2026-08-01
// Pure layout: structural zones only. No interaction logic, no animations.
// ─────────────────────────────────────────────────────────────────────────────

import { User, Building2, Check, ArrowRight } from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type AccountType = "individual" | "enterprise";

interface AccountTypeSelectorProps {
  onSelect: (type: AccountType) => void;
  // ECHO supplies selectedType + disabled state externally
  selectedType?: AccountType | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Card definition data
// ─────────────────────────────────────────────────────────────────────────────

const CARD_DATA = [
  {
    type: "individual" as AccountType,
    icon: User,
    title: "Individual",
    subtitle:
      "Practice interviews, speeches, and high-pressure scenarios for yourself",
    bullets: [
      "Recruitment",
      "Development",
      "Learning",
    ],
    accentClass: "border-signal/70 bg-signal/5",
    idleClass: "border-edge/10 bg-chamber/30 hover:border-edge/30 hover:bg-chamber/50",
    iconBgActive: "bg-signal/15",
    iconBgIdle: "bg-signal/8",
    iconColor: "text-signal",
    badgeColor: "bg-signal/10 text-signal",
  },
  {
    type: "enterprise" as AccountType,
    icon: Building2,
    title: "Enterprise",
    subtitle:
      "Set up training for your team or organization",
    bullets: [
      "Team Training",
      "Admin Dashboard",
      "Custom Scenarios",
    ],
    accentClass: "border-signal/70 bg-signal/5",
    idleClass: "border-edge/10 bg-chamber/30 hover:border-edge/30 hover:bg-chamber/50",
    iconBgActive: "bg-signal/15",
    iconBgIdle: "bg-signal/8",
    iconColor: "text-signal",
    badgeColor: "bg-signal/10 text-signal",
  },
] as const;

// ─────────────────────────────────────────────────────────────────────────────
// Sub-component: Selection Card
// ─────────────────────────────────────────────────────────────────────────────

interface SelectionCardProps {
  cardData: (typeof CARD_DATA)[number];
  isSelected: boolean;
  onSelect: () => void;
}

function SelectionCard({ cardData, isSelected, onSelect }: SelectionCardProps) {
  const Icon = cardData.icon;

  return (
    <button
      onClick={onSelect}
      aria-pressed={isSelected}
      className={`
        relative flex flex-col gap-5 p-7 rounded-2xl border text-left
        transition-all duration-200 w-full
        focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/60
        ${isSelected ? cardData.accentClass : cardData.idleClass}
      `}
      style={
        isSelected
          ? { boxShadow: "0 0 0 1px #1A6EFF, 0 0 20px rgba(26,110,255,0.12)" }
          : undefined
      }
    >
      {/* ── Selected check indicator ─────────────────────────────────────── */}
      <div
        className={`
          absolute top-4 right-4 w-5 h-5 rounded-full border-2 flex items-center justify-center
          transition-all duration-200
          ${isSelected ? "bg-signal border-signal" : "border-edge/30 bg-transparent"}
        `}
      >
        {isSelected && <Check size={11} className="text-white" strokeWidth={3} />}
      </div>

      {/* ── Icon ─────────────────────────────────────────────────────────── */}
      <div
        className={`
          w-14 h-14 rounded-2xl flex items-center justify-center
          transition-colors duration-200
          ${isSelected ? cardData.iconBgActive : cardData.iconBgIdle}
        `}
      >
        <Icon size={28} className={cardData.iconColor} />
      </div>

      {/* ── Text block ───────────────────────────────────────────────────── */}
      <div className="space-y-1.5">
        <h3 className="text-clean font-black text-xl leading-tight">
          {cardData.title}
        </h3>
        <p className="text-edge/70 text-sm leading-relaxed">
          {cardData.subtitle}
        </p>
      </div>

      {/* ── Divider ──────────────────────────────────────────────────────── */}
      <div className="h-px w-full bg-edge/10" />

      {/* ── Bullet features ──────────────────────────────────────────────── */}
      <ul className="space-y-2.5">
        {cardData.bullets.map((bullet) => (
          <li key={bullet} className="flex items-center gap-2.5">
            <div
              className={`
                flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center
                ${isSelected ? "bg-signal/20" : "bg-edge/10"}
              `}
            >
              <Check
                size={9}
                className={isSelected ? "text-signal" : "text-edge/50"}
                strokeWidth={3}
              />
            </div>
            <span className="text-edge/80 text-sm">{bullet}</span>
          </li>
        ))}
      </ul>

      {/* ECHO: selection state management */}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Layout Component
// ─────────────────────────────────────────────────────────────────────────────

export default function AccountTypeSelector({
  onSelect,
  selectedType = null,
}: AccountTypeSelectorProps) {
  const hasSelection = selectedType !== null;

  return (
    <div className="w-full space-y-8">

      {/* ── Header copy ───────────────────────────────────────────────────── */}
      <div>
        <div className="text-signal text-xs font-semibold uppercase tracking-widest mb-2">
          Getting Started
        </div>
        <h2 className="text-3xl font-black text-clean mb-1.5">
          How are you joining Presenz?
        </h2>
        <p className="text-edge/70 text-sm">
          Choose how you want to set up your account.
        </p>
      </div>

      {/* ── Two-column card grid (stacks on mobile) ───────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {CARD_DATA.map((card) => (
          <SelectionCard
            key={card.type}
            cardData={card}
            isSelected={selectedType === card.type}
            onSelect={() => onSelect(card.type)}
          />
        ))}
      </div>

      {/* ── Continue CTA ──────────────────────────────────────────────────── */}
      <div className="flex flex-col items-stretch gap-3">
        <button
          disabled={!hasSelection}
          aria-disabled={!hasSelection}
          className={`
            w-full flex items-center justify-center gap-2
            font-semibold py-4 rounded-full
            transition-all duration-200
            ${
              hasSelection
                ? "bg-signal hover:bg-depth text-white cursor-pointer"
                : "bg-chamber/40 text-edge/30 cursor-not-allowed"
            }
          `}
        >
          Continue
          <ArrowRight size={16} />
        </button>

        <p className="text-center text-edge/35 text-xs">
          You can change this later in your account settings.
        </p>
      </div>

    </div>
  );
}
