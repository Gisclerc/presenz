'use client';

import React from 'react';

// ─────────────────────────────────────────────────────────────────────────────
// WaveformVisualizer — Grove / JDV Labs Sim Team
// Sprint 1 · 2026-08-01
//
// Pure CSS animation. No JS animation libs. No Framer Motion. No GSAP.
// States: idle | recording | processing | playback
// Used across: Recruitment, Learning, Development
// ─────────────────────────────────────────────────────────────────────────────

export type WaveformState = 'idle' | 'recording' | 'processing' | 'playback';

export interface WaveformVisualizerProps {
  state: WaveformState;
  color?: string;      // defaults to signal blue #1A6EFF
  height?: number;     // defaults to 48px
  barCount?: number;   // defaults to 20
}

// ─── Per-state colour tokens (override with `color` prop on non-idle states) ─
const STATE_COLORS: Record<WaveformState, string> = {
  idle:       '#1A6EFF',   // signal blue (muted via opacity)
  recording:  '#1A6EFF',   // signal blue
  processing: '#F59E0B',   // amber / warning
  playback:   '#22C55E',   // cleared / success green
};

// ─── Aria labels ─────────────────────────────────────────────────────────────
const ARIA_LABELS: Record<WaveformState, string> = {
  idle:       'Microphone idle — waiting to record',
  recording:  'Recording audio — microphone active',
  processing: 'AI processing your response',
  playback:   'Playing back AI audio response',
};

// ─── Bar height profiles ──────────────────────────────────────────────────────
// Each bar gets a deterministic amplitude so the waveform looks musical,
// not machine-uniform. Heights are expressed as fractions of the container.
function getBarProfile(index: number, total: number): number {
  // Bell-curve-ish shape centred on middle, with harmonic variation
  const centre = (total - 1) / 2;
  const dist   = Math.abs(index - centre) / centre;          // 0 at centre, 1 at edges
  const base   = 1 - dist * 0.55;                            // 0.45 – 1.00
  // Add harmonic bumps so it looks like a real waveform
  const harmonic = Math.sin((index / total) * Math.PI * 3) * 0.18;
  return Math.max(0.12, Math.min(1.0, base + harmonic));
}

// ─── Animation delay spread ───────────────────────────────────────────────────
// Bars stagger so it breathes, not strobes.
function getDelay(index: number, total: number, staggerMs: number): string {
  return `${(index / total) * staggerMs}ms`;
}

// ─── CSS keyframe injection ───────────────────────────────────────────────────
// Injected once into <head> so the component is self-contained (no global CSS dep).
const STYLE_ID = 'waveform-visualizer-keyframes';

function ensureKeyframes() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    /* ── idle: gentle pulse every 3 s ── */
    @keyframes wv-idle-pulse {
      0%,  100% { transform: scaleY(1);    opacity: 0.35; }
      50%        { transform: scaleY(1.25); opacity: 0.55; }
    }

    /* ── recording: energetic bounce with randomised heights ── */
    @keyframes wv-record-bounce {
      0%,  100% { transform: scaleY(var(--wv-min)); }
      25%        { transform: scaleY(var(--wv-peak)); }
      50%        { transform: scaleY(calc(var(--wv-min) * 1.4)); }
      75%        { transform: scaleY(var(--wv-peak)); }
    }

    /* ── processing: slow left-to-right sweep / breathing ── */
    @keyframes wv-process-sweep {
      0%,  100% { transform: scaleY(0.15); opacity: 0.5; }
      50%        { transform: scaleY(1);    opacity: 1;   }
    }

    /* ── playback: smooth flowing sine ── */
    @keyframes wv-playback-flow {
      0%   { transform: scaleY(var(--wv-min)); opacity: 0.7; }
      33%  { transform: scaleY(var(--wv-peak)); opacity: 1;  }
      66%  { transform: scaleY(calc(var(--wv-min) * 1.6)); opacity: 0.85; }
      100% { transform: scaleY(var(--wv-min)); opacity: 0.7; }
    }
  `;
  document.head.appendChild(style);
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function WaveformVisualizer({
  state    = 'idle',
  color,
  height   = 48,
  barCount = 20,
}: WaveformVisualizerProps) {
  // Inject keyframes once on first client render
  React.useEffect(() => { ensureKeyframes(); }, []);

  const activeColor = color ?? STATE_COLORS[state];
  const bars        = Array.from({ length: barCount }, (_, i) => i);

  // ── Per-state animation config ────────────────────────────────────────────
  const animConfig: Record<WaveformState, {
    name:      string;
    duration:  string;
    staggerMs: number;
    timing:    string;
  }> = {
    idle: {
      name:      'wv-idle-pulse',
      duration:  '3s',
      staggerMs: 150,
      timing:    'ease-in-out',
    },
    recording: {
      name:      'wv-record-bounce',
      duration:  '0.55s',
      staggerMs: 60,
      timing:    'ease-in-out',
    },
    processing: {
      name:      'wv-process-sweep',
      duration:  '1.6s',
      staggerMs: 80,
      timing:    'ease-in-out',
    },
    playback: {
      name:      'wv-playback-flow',
      duration:  '0.9s',
      staggerMs: 55,
      timing:    'ease-in-out',
    },
  };

  const cfg = animConfig[state];

  return (
    <div
      role="img"
      aria-label={ARIA_LABELS[state]}
      style={{
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
        gap:            '3px',
        width:          '100%',
        height:         `${height}px`,
      }}
    >
      {bars.map((i) => {
        const profile   = getBarProfile(i, barCount);
        const delay     = getDelay(i, barCount, cfg.staggerMs);
        // CSS custom props drive the keyframe amplitudes
        const minScale  = state === 'idle'
          ? 0.9                     // idle stays nearly flat
          : Math.max(0.12, profile * 0.25);
        const peakScale = state === 'idle'
          ? 1.25
          : Math.max(0.3, profile);

        return (
          <span
            key={i}
            style={{
              display:         'block',
              width:           `${Math.floor(100 / (barCount * 1.6))}%`,
              maxWidth:        '6px',
              minWidth:        '2px',
              height:          '100%',
              borderRadius:    '3px',
              backgroundColor: activeColor,
              transformOrigin: 'center center',
              // CSS custom properties used by keyframes
              ['--wv-min'  as string]: minScale,
              ['--wv-peak' as string]: peakScale,
              // Animation
              animation: `${cfg.name} ${cfg.duration} ${cfg.timing} ${delay} infinite`,
              // Subtle base opacity shifts per state
              opacity: state === 'idle' ? 0.35 : 0.9,
              // Glow effect on active states
              boxShadow: state !== 'idle'
                ? `0 0 6px ${activeColor}66`
                : 'none',
              willChange: 'transform, opacity',
            }}
          />
        );
      })}
    </div>
  );
}
