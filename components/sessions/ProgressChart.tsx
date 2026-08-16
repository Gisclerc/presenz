"use client";

// ─────────────────────────────────────────────────────────────────────────────
// ProgressChart — Grove / JDV Labs Sim Team
// Sprint 4 · 2026-08-08
//
// Pure SVG line chart — no recharts dependency required.
// Shows score over time for Development history page.
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";

export interface ChartDataPoint {
  date: string;
  score: number;
  drillType: string;
}

interface ProgressChartProps {
  data: ChartDataPoint[];
}

export default function ProgressChart({ data }: ProgressChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length < 2) {
    return (
      <div className="h-48 flex items-center justify-center text-edge/30 text-sm italic">
        Complete 2+ sessions to see your progress chart
      </div>
    );
  }

  const svgWidth = 600;
  const svgHeight = 200;
  const padding = { top: 20, right: 20, bottom: 35, left: 42 };
  const chartW = svgWidth - padding.left - padding.right;
  const chartH = svgHeight - padding.top - padding.bottom;

  const minScore = 0;
  const maxScore = 100;

  const points = data.map((d, i) => ({
    x: padding.left + (data.length > 1 ? (i / (data.length - 1)) * chartW : chartW / 2),
    y: padding.top + ((maxScore - d.score) / (maxScore - minScore)) * chartH,
    ...d,
  }));

  // Build SVG path
  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  // Area fill path (close at bottom)
  const areaPath =
    linePath +
    ` L ${points[points.length - 1].x.toFixed(1)} ${(padding.top + chartH).toFixed(1)}` +
    ` L ${points[0].x.toFixed(1)} ${(padding.top + chartH).toFixed(1)} Z`;

  // Y-axis grid lines
  const gridLines = [0, 25, 50, 75, 100];

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="w-full"
        style={{ minWidth: "300px", maxHeight: "200px" }}
      >
        <defs>
          <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1A6EFF" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#1A6EFF" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {gridLines.map((v) => {
          const y = padding.top + ((maxScore - v) / maxScore) * chartH;
          return (
            <g key={v}>
              <line
                x1={padding.left}
                y1={y}
                x2={svgWidth - padding.right}
                y2={y}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />
              <text
                x={padding.left - 8}
                y={y + 4}
                textAnchor="end"
                fill="#8E8E9A"
                fontSize="10"
                fontFamily="inherit"
              >
                {v}
              </text>
            </g>
          );
        })}

        {/* Area fill */}
        <path d={areaPath} fill="url(#chartAreaGrad)" />

        {/* Line */}
        <path
          d={linePath}
          fill="none"
          stroke="#1A6EFF"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* X-axis date labels */}
        {points.map((p, i) => (
          <text
            key={i}
            x={p.x}
            y={svgHeight - 8}
            textAnchor="middle"
            fill="#8E8E9A"
            fontSize="10"
            fontFamily="inherit"
          >
            {p.date}
          </text>
        ))}

        {/* Interactive dots */}
        {points.map((p, i) => (
          <g key={i}>
            {/* Hit area */}
            <circle
              cx={p.x}
              cy={p.y}
              r="12"
              fill="transparent"
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
            {/* Visible dot */}
            <circle
              cx={p.x}
              cy={p.y}
              r={hoveredIdx === i ? 6 : 4}
              fill={hoveredIdx === i ? "#0EA5E9" : "#1A6EFF"}
              stroke="rgba(0,0,0,0.4)"
              strokeWidth="1.5"
              style={{ transition: "r 150ms, fill 150ms", cursor: "pointer" }}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          </g>
        ))}

        {/* Tooltip */}
        {hovered && (
          <g>
            {/* Tooltip background */}
            <rect
              x={Math.min(hovered.x - 55, svgWidth - padding.right - 120)}
              y={hovered.y - 52}
              width="120"
              height="44"
              rx="6"
              fill="#141416"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1"
            />
            <text
              x={Math.min(hovered.x - 55, svgWidth - padding.right - 120) + 10}
              y={hovered.y - 35}
              fill="#E8E8ED"
              fontSize="11"
              fontWeight="bold"
              fontFamily="inherit"
            >
              Score: {hovered.score}
            </text>
            <text
              x={Math.min(hovered.x - 55, svgWidth - padding.right - 120) + 10}
              y={hovered.y - 20}
              fill="#8E8E9A"
              fontSize="10"
              fontFamily="inherit"
            >
              {hovered.drillType.length > 14 ? hovered.drillType.slice(0, 14) + "…" : hovered.drillType}
            </text>
            <text
              x={Math.min(hovered.x - 55, svgWidth - padding.right - 120) + 10}
              y={hovered.y - 8}
              fill="#8E8E9A"
              fontSize="10"
              fontFamily="inherit"
            >
              {hovered.date}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
