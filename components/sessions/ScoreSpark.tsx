"use client";

interface ScoreSparkProps {
  scores: number[]; // newest-first, max 10
}

export function ScoreSpark({ scores }: ScoreSparkProps) {
  if (scores.length < 2) return null;

  // Reverse to chronological order
  const data = [...scores].reverse();
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = Math.max(max - min, 10); // avoid division by zero

  const w = 200;
  const h = 40;
  const step = w / (data.length - 1);

  const points = data.map((score, i) => {
    const x = i * step;
    const y = h - ((score - min) / range) * h;
    return `${x},${y}`;
  });

  return (
    <div className="flex items-center gap-3">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
        <polyline
          points={points.join(" ")}
          fill="none"
          stroke="#C8C8C8"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.5"
        />
        {/* Last point dot */}
        {data.length > 0 && (
          <circle
            cx={(data.length - 1) * step}
            cy={h - ((data[data.length - 1] - min) / range) * h}
            r="3"
            fill="#C8C8C8"
          />
        )}
      </svg>
      <span className="text-edge/40 text-xs">last {data.length} sessions</span>
    </div>
  );
}
