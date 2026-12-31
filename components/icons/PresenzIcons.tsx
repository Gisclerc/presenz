/**
 * PresenzIcons.tsx — Custom Brand Icon Set
 * BGE — Brand Guru Engine | JDV Labs | Strategic Intelligence Protocol v1.0
 * Created: 2026-08-01
 *
 * 6 custom SVG icons designed for the Presenz dashboard.
 * All icons use sharp geometry, modern minimalism, and slight futurism
 * consistent with the Presenz brand identity (obsidian/signal/edge palette).
 *
 * Usage:
 *   <IconSessionsCompleted size={16} color="#1A6EFF" />
 *   <IconScoreTrend size={24} color="#22C55E" />
 */

interface IconProps {
  size?: number;
  color?: string;
  className?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// STAT ICONS (16px primary, scales to 24px)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * IconSessionsCompleted
 *
 * Design: A stylized arc (top ¾ circle, open at bottom-left) with a sharp
 * geometric checkmark inside and a small upward tick at the arc's open end —
 * suggesting completion + forward momentum. The arc is slightly heavy at the
 * top, giving it a "podium" feeling. Minimal. Performance-ready.
 */
export function IconSessionsCompleted({
  size = 16,
  color = "currentColor",
  className,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Outer arc — 270° circle open at lower-left, suggesting forward motion */}
      <path d="M5.5 18.5A9 9 0 1 1 18.5 18.5" />
      {/* Sharp geometric checkmark — bold, precise, performance-oriented */}
      <polyline points="8 12 10.8 15 16 9" />
      {/* Upward momentum tick at arc terminus */}
      <line x1="18.5" y1="18.5" x2="20.5" y2="16.5" />
    </svg>
  );
}

/**
 * IconScoreTrend
 *
 * Design: Three ascending bars of increasing height (like a signal strength /
 * bar chart) with a clean diagonal line cutting across their tops — marrying
 * "data trend" with "signal strength." More architectural than a basic TrendingUp
 * line. The bars evoke structured, measurable progress. No noise, no curves.
 */
export function IconScoreTrend({
  size = 16,
  color = "currentColor",
  className,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Three ascending bars — structured, measurable improvement */}
      <rect x="3" y="16" width="3.5" height="5" rx="0.5" />
      <rect x="10.25" y="11" width="3.5" height="10" rx="0.5" />
      <rect x="17.5" y="6" width="3.5" height="15" rx="0.5" />
      {/* Trend line connecting bar tops — clean diagonal signal */}
      <polyline points="4.75 16 12 11 19.25 6" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * IconActiveStreak
 *
 * Design: A vertical chain of three diamond nodes connected by lines, with the
 * topmost diamond slightly larger and filled — representing consecutive days
 * "stacked" into a streak. The chain reads as continuity, momentum, discipline.
 * Avoids the cliché flame; more architectural and Presenz-native.
 */
export function IconActiveStreak({
  size = 16,
  color = "currentColor",
  className,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Connecting vertical axis */}
      <line x1="12" y1="5.5" x2="12" y2="18.5" />
      {/* Top diamond — largest, filled — the "active" node, current day */}
      <path d="M12 3 L14.5 5.5 L12 8 L9.5 5.5 Z" fill={color} strokeWidth="0" />
      {/* Middle diamond — medium, hollow — yesterday */}
      <path d="M12 9.5 L14 11.5 L12 13.5 L10 11.5 Z" />
      {/* Bottom diamond — small, hollow — day before */}
      <path d="M12 15 L13.5 16.5 L12 18 L10.5 16.5 Z" strokeWidth="1.25" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MODULE ICONS (24px primary, scales to 32px)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * IconRecruitment — Recruitment module
 * Color: #1A6EFF (signal blue)
 *
 * Design: Two angled geometric shapes facing each other — left figure slightly
 * leaning forward (interviewer posture), right figure upright (candidate
 * confidence). A clean horizontal line below grounds them at a "table."
 * A small speech-signal arc above the right figure shows the exchange moment.
 * Reads as "two people in an interview" at 16px. Sharp, minimal, human without
 * being cartoonish.
 */
export function IconRecruitment({
  size = 24,
  color = "currentColor",
  className,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Left figure head (interviewer) */}
      <circle cx="7.5" cy="5" r="2" />
      {/* Left figure body — angled forward, engaged posture */}
      <path d="M7.5 7 L7.5 14" />
      <path d="M5 9 L10 9" />
      <path d="M7.5 14 L5.5 18" />
      <path d="M7.5 14 L9 18" />

      {/* Table line */}
      <line x1="3" y1="18" x2="21" y2="18" strokeWidth="1.5" />

      {/* Right figure head (candidate) */}
      <circle cx="16.5" cy="5" r="2" />
      {/* Right figure body — upright, confident */}
      <path d="M16.5 7 L16.5 14" />
      <path d="M14 9 L19 9" />
      <path d="M16.5 14 L15 18" />
      <path d="M16.5 14 L18 18" />

      {/* Speech signal arc above right figure */}
      <path d="M19.5 3.5 A3.5 3.5 0 0 1 19.5 6.5" strokeWidth="1.25" />
      <path d="M21 2.5 A5.5 5.5 0 0 1 21 7.5" strokeWidth="1.25" />
    </svg>
  );
}

/**
 * IconDevelopment — Development module
 * Color: #C8C8C8 (edge platinum)
 *
 * Design: A clean podium/lectern shape — two angled supports + a flat top —
 * with three radiating sound-wave arcs emanating from behind it. The waves
 * are semi-circular, crisp, and evenly spaced. Reads as "person speaking to
 * an audience" even at 16px. No microphone cliché; the podium is the
 * authoritative signal. Bold presence, geometric authority.
 */
export function IconDevelopment({
  size = 24,
  color = "currentColor",
  className,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Speaker head above podium */}
      <circle cx="12" cy="4.5" r="2" />

      {/* Podium / lectern shape */}
      {/* Top surface */}
      <line x1="8.5" y1="10" x2="15.5" y2="10" />
      {/* Left angled leg */}
      <line x1="8.5" y1="10" x2="6.5" y2="19" />
      {/* Right angled leg */}
      <line x1="15.5" y1="10" x2="17.5" y2="19" />
      {/* Base */}
      <line x1="5" y1="19" x2="19" y2="19" />
      {/* Center vertical support */}
      <line x1="12" y1="10" x2="12" y2="19" strokeWidth="1.25" />

      {/* Sound waves — radiating right from speaker */}
      <path d="M17 7 A3 3 0 0 1 17 10" strokeWidth="1.5" />
      <path d="M19 5.5 A5 5 0 0 1 19 11.5" strokeWidth="1.25" />
      <path d="M21 4 A7 7 0 0 1 21 13" strokeWidth="1" />
    </svg>
  );
}

/**
 * IconLearning — Learning module
 * Color: #22C55E (cleared green)
 *
 * Design: A branching decision-tree node graph — one source node at top center,
 * splitting into two paths, each resolving to an endpoint. A subtle circuit-trace
 * aesthetic (square-angled connectors vs. curves) makes it feel like a training
 * simulation matrix rather than a generic tree. The top node has a small "pulse"
 * arc around it suggesting active scenario state. Sharp, technical, high-stakes.
 */
export function IconLearning({
  size = 24,
  color = "currentColor",
  className,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Root node — active scenario */}
      <circle cx="12" cy="4.5" r="2" />
      {/* Pulse ring — "active" state indicator */}
      <circle cx="12" cy="4.5" r="3.5" strokeWidth="0.75" strokeDasharray="2 1.5" />

      {/* Left branch — circuit-trace style (go down, then angle left) */}
      <polyline points="12 6.5 12 10 7.5 10 7.5 14" />
      {/* Left terminal node */}
      <rect x="5.5" y="14" width="4" height="4" rx="0.75" />

      {/* Right branch — circuit-trace style (go down, then angle right) */}
      <polyline points="12 6.5 12 10 16.5 10 16.5 14" />
      {/* Right terminal node */}
      <rect x="14.5" y="14" width="4" height="4" rx="0.75" />

      {/* Decision tick marks on branches — choice indicators */}
      <line x1="7.5" y1="11.5" x2="9" y2="11.5" strokeWidth="1.25" />
      <line x1="16.5" y1="11.5" x2="15" y2="11.5" strokeWidth="1.25" />
    </svg>
  );
}
