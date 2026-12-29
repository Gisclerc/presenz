"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  AlertCircle,
  Award,
  BarChart3,
  Briefcase,
  ChevronRight,
  Clock,
  Download,
  GraduationCap,
  Inbox,
  Loader2,
  Mic,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { ActivityModule } from "@/lib/activity";
import type {
  AdminAnalyticsResponse,
  AdminUserDetailResponse,
  AdminUserRosterItem,
  AnalyticsRange,
  DailyTimelinePoint,
  UserScoreTimelinePoint,
} from "@/lib/admin-analytics-types";
import AdminMessagesClient from "./AdminMessagesClient";

type AdminTab = "overview" | "users" | "messages";
type UserModuleFilter =
  | "all"
  | "recruitment"
  | "development"
  | "learning"
  | "inactive";
type UserSortKey = "lastActive" | "mostActive" | "highestScore" | "newest";
type TimelineFilter = "all" | ActivityModule;

interface AdminConsoleClientProps {
  adminEmail: string;
}

const MODULE_COLORS: Record<ActivityModule, string> = {
  recruitment: "#1A6EFF",
  development: "#E5E7EB",
  learning: "#22C55E",
  account: "#F59E0B",
};

const MODULE_BADGE_CLASSES: Record<ActivityModule, string> = {
  recruitment: "bg-signal/15 text-signal border-signal/35",
  development: "bg-edge/15 text-clean border-edge/35",
  learning: "bg-cleared/15 text-cleared border-cleared/35",
  account: "bg-alert/15 text-alert border-alert/35",
};

const SERVICE_SHORT_LABELS: Record<string, string> = {
  mock_interview: "Interview",
  resume_analysis: "Resume",
  cover_letter: "Cover Letter",
  salary_research: "Salary",
  speech_drill: "Voice Drill",
  learning_simulation: "Scenario",
  visual_analysis: "Visual",
  onboarding: "Onboarding",
  profile_update: "Profile",
};

const SERVICE_MODULE_MAP: Record<string, ActivityModule> = {
  mock_interview: "recruitment",
  resume_analysis: "recruitment",
  cover_letter: "recruitment",
  salary_research: "recruitment",
  speech_drill: "development",
  learning_simulation: "learning",
  visual_analysis: "development",
  onboarding: "account",
  profile_update: "account",
};

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

function formatAxisDate(ymd: string): string {
  const parts = ymd.split("-");
  if (parts.length !== 3) return ymd;
  const d = new Date(
    Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  );
  if (Number.isNaN(d.getTime())) return ymd;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return `${diffDay}d ago`;
  return formatDateShort(iso);
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs.toString().padStart(2, "0")}s`;
}

function formatScore(score: number | null | undefined): string {
  if (typeof score !== "number" || !Number.isFinite(score)) return "—";
  return `${Math.round(score)}`;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure SVG Daily Activity & Sign-ups Timeline Chart
// ─────────────────────────────────────────────────────────────────────────────
function DailyActivityChart({ data }: { data: DailyTimelinePoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 760;
  const height = 250;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxTotal = useMemo(() => {
    let m = 0;
    for (const pt of data) {
      const stacked = pt.recruitment + pt.development + pt.learning;
      if (stacked > m) m = stacked;
      if (pt.signups > m) m = pt.signups;
    }
    return Math.max(4, Math.ceil(m * 1.15));
  }, [data]);

  const yTicks = useMemo(() => {
    const step = Math.max(1, Math.ceil(maxTotal / 4));
    return [0, step, step * 2, step * 3, step * 4];
  }, [maxTotal]);

  const yMax = yTicks[yTicks.length - 1] || 4;
  const count = data.length || 1;
  const colW = plotW / count;
  const barW = Math.max(4, Math.min(24, colW * 0.62));

  const signupPath = useMemo(() => {
    if (data.length === 0) return "";
    return data
      .map((pt, idx) => {
        const cx = padLeft + idx * colW + colW / 2;
        const cy = padTop + plotH - (pt.signups / yMax) * plotH;
        return `${idx === 0 ? "M" : "L"} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
      })
      .join(" ");
  }, [data, colW, plotH, yMax]);

  const labelStep = count <= 8 ? 1 : count <= 16 ? 2 : count <= 35 ? 5 : 12;
  const hoveredPoint = hoveredIdx !== null ? data[hoveredIdx] ?? null : null;

  return (
    <div className="relative min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-edge">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-signal" />
            Recruitment
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#E5E7EB]" />
            Development
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-cleared" />
            Learning
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-alert rounded-full" />
            Sign-ups
          </span>
        </div>

        {hoveredPoint ? (
          <div className="text-xs text-clean bg-obsidian/90 border border-edge/20 rounded-lg px-2.5 py-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
            <span className="font-bold text-clean">
              {formatAxisDate(hoveredPoint.date)}
            </span>
            <span className="text-alert">+{hoveredPoint.signups} sign-ups</span>
            <span className="text-signal">R: {hoveredPoint.recruitment}</span>
            <span className="text-[#E5E7EB]">D: {hoveredPoint.development}</span>
            <span className="text-cleared">L: {hoveredPoint.learning}</span>
            <span className="text-edge">Total: {hoveredPoint.total}</span>
          </div>
        ) : (
          <span className="text-[11px] text-edge/55">
            Hover or tap any day for exact breakdown
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Daily platform activity and sign-ups chart"
        className="w-full h-auto block select-none"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* Horizontal gridlines */}
        {yTicks.map((tick) => {
          const y = padTop + plotH - (tick / yMax) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="rgba(200,200,200,0.12)"
                strokeDasharray={tick === 0 ? undefined : "3 3"}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill="rgba(200,200,200,0.6)"
                fontSize="10"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Stacked bars per day */}
        {data.map((pt, idx) => {
          const cx = padLeft + idx * colW + colW / 2;
          const x = cx - barW / 2;
          const isHovered = hoveredIdx === idx;

          const hRec = (pt.recruitment / yMax) * plotH;
          const hDev = (pt.development / yMax) * plotH;
          const hLrn = (pt.learning / yMax) * plotH;

          const yRec = padTop + plotH - hRec;
          const yDev = yRec - hDev;
          const yLrn = yDev - hLrn;

          const showXLabel =
            idx === 0 || idx === data.length - 1 || idx % labelStep === 0;

          return (
            <g
              key={pt.date}
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={() => setHoveredIdx(idx)}
              className="cursor-pointer"
            >
              {/* Hover highlight band */}
              <rect
                x={padLeft + idx * colW}
                y={padTop}
                width={colW}
                height={plotH}
                fill={isHovered ? "rgba(26,110,255,0.08)" : "transparent"}
              />

              {hRec > 0 && (
                <rect
                  x={x}
                  y={yRec}
                  width={barW}
                  height={hRec}
                  rx={2}
                  fill="#1A6EFF"
                  opacity={isHovered ? 1 : 0.9}
                />
              )}
              {hDev > 0 && (
                <rect
                  x={x}
                  y={yDev}
                  width={barW}
                  height={hDev}
                  rx={2}
                  fill="#E5E7EB"
                  opacity={isHovered ? 1 : 0.85}
                />
              )}
              {hLrn > 0 && (
                <rect
                  x={x}
                  y={yLrn}
                  width={barW}
                  height={hLrn}
                  rx={2}
                  fill="#22C55E"
                  opacity={isHovered ? 1 : 0.9}
                />
              )}

              {showXLabel && (
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fill={isHovered ? "#F5F5F0" : "rgba(200,200,200,0.6)"}
                  fontSize="10"
                >
                  {formatAxisDate(pt.date)}
                </text>
              )}
            </g>
          );
        })}

        {/* Sign-ups overlay trend line */}
        {signupPath && (
          <path
            d={signupPath}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        )}
        {data.map((pt, idx) => {
          if (pt.signups <= 0 && hoveredIdx !== idx) return null;
          const cx = padLeft + idx * colW + colW / 2;
          const cy = padTop + plotH - (pt.signups / yMax) * plotH;
          return (
            <circle
              key={`signup-dot-${pt.date}`}
              cx={cx}
              cy={cy}
              r={hoveredIdx === idx ? 4.5 : 3}
              fill="#F59E0B"
              stroke="#0A0A0A"
              strokeWidth="1.5"
              pointerEvents="none"
            />
          );
        })}
      </svg>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure SVG Individual Score Progression Chart
// ─────────────────────────────────────────────────────────────────────────────
function ScoreProgressionChart({ points }: { points: UserScoreTimelinePoint[] }) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="rounded-xl bg-obsidian/70 border border-edge/15 p-6 text-center">
        <TrendingUp
          className="w-7 h-7 text-edge/35 mx-auto mb-2"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-clean">
          No scored sessions yet
        </p>
        <p className="text-xs text-edge/65 mt-1">
          Score trends will plot automatically once this user completes a scored
          interview, resume check, speech drill, or learning scenario.
        </p>
      </div>
    );
  }

  const width = 560;
  const height = 200;
  const padLeft = 34;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const yTicks = [0, 25, 50, 75, 100];

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const clamped = Math.max(0, Math.min(100, pt.score));
    const y = padTop + plotH - (clamped / 100) * plotH;
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const activePoint =
    activeIdx !== null ? points[activeIdx] ?? null : points[points.length - 1];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-edge">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-signal" />
            Recruitment
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#E5E7EB]" />
            Development
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cleared" />
            Learning
          </span>
        </div>

        {activePoint && (
          <div className="bg-obsidian/90 border border-edge/20 rounded-lg px-2.5 py-1 text-[11px] text-clean flex flex-wrap items-center gap-2">
            <span
              className="font-bold tabular-nums"
              style={{ color: MODULE_COLORS[activePoint.module] }}
            >
              {Math.round(activePoint.score)}/100
            </span>
            <span className="text-edge truncate max-w-[180px]">
              {activePoint.topic}
            </span>
            <span className="text-edge/60">{formatDateShort(activePoint.date)}</span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="User score progression over time"
        className="w-full h-auto block select-none"
      >
        {yTicks.map((tick) => {
          const y = padTop + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="rgba(200,200,200,0.12)"
                strokeDasharray={tick === 0 ? undefined : "3 3"}
              />
              <text
                x={padLeft - 6}
                y={y + 3.5}
                textAnchor="end"
                fill="rgba(200,200,200,0.6)"
                fontSize="10"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {coords.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="rgba(245,245,240,0.35)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map(({ x, y, pt }, idx) => {
          const color = MODULE_COLORS[pt.module];
          const isSelected = activeIdx === idx;
          const showDate =
            idx === 0 ||
            idx === coords.length - 1 ||
            (coords.length > 4 && idx === Math.floor(coords.length / 2));

          return (
            <g
              key={pt.id}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => setActiveIdx(idx)}
              className="cursor-pointer"
            >
              <circle cx={x} cy={y} r={12} fill="transparent" />
              <circle
                cx={x}
                cy={y}
                r={isSelected ? 6 : 4.5}
                fill={color}
                stroke="#0A0A0A"
                strokeWidth="2"
              />
              {showDate && (
                <text
                  x={x}
                  y={height - 8}
                  textAnchor={
                    idx === 0
                      ? "start"
                      : idx === coords.length - 1
                      ? "end"
                      : "middle"
                  }
                  fill="rgba(200,200,200,0.6)"
                  fontSize="10"
                >
                  {formatDateShort(pt.date).replace(/,\s*\d{4}$/, "")}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main 3-Tab Super-Admin Executive Console
// ─────────────────────────────────────────────────────────────────────────────
export default function AdminConsoleClient({
  adminEmail,
}: AdminConsoleClientProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [range, setRange] = useState<AnalyticsRange>("30d");

  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveUnreadCount, setLiveUnreadCount] = useState<number>(0);

  // Users & Progress tab filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [moduleFilter, setModuleFilter] = useState<UserModuleFilter>("all");
  const [sortBy, setSortBy] = useState<UserSortKey>("lastActive");

  // Individual user detail drawer
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<AdminUserDetailResponse | null>(
    null
  );
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>("all");

  const fetchAnalytics = useCallback(
    async (targetRange: AnalyticsRange, isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);

      try {
        const res = await fetch(
          `/api/admin/analytics?range=${encodeURIComponent(targetRange)}`,
          { cache: "no-store" }
        );
        const data = (await res.json().catch(() => null)) as
          | (AdminAnalyticsResponse & { error?: string })
          | null;

        if (!res.ok || !data || data.error) {
          setLoadError(data?.error || "Failed to load platform analytics.");
          return;
        }

        setAnalytics(data);
        setLiveUnreadCount(data.kpis.unreadMessages);
      } catch {
        setLoadError("Network error while loading platform analytics.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchAnalytics(range, false);
  }, [range, fetchAnalytics]);

  const fetchUserDetail = useCallback(async (userId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    setUserDetail(null);
    setTimelineFilter("all");

    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(userId)}`,
        { cache: "no-store" }
      );
      const data = (await res.json().catch(() => null)) as
        | (AdminUserDetailResponse & { error?: string })
        | null;

      if (!res.ok || !data || data.error) {
        setDetailError(data?.error || "Failed to load user details.");
        return;
      }

      setUserDetail(data);
    } catch {
      setDetailError("Network error while loading user telemetry.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openUserDrawer = useCallback(
    (userId: string, switchToUsersTab = false) => {
      if (switchToUsersTab) {
        setActiveTab("users");
      }
      setSelectedUserId(userId);
      void fetchUserDetail(userId);
    },
    [fetchUserDetail]
  );

  const closeUserDrawer = useCallback(() => {
    setSelectedUserId(null);
    setUserDetail(null);
    setDetailError(null);
  }, []);

  // Close drawer on Escape key
  useEffect(() => {
    if (!selectedUserId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeUserDrawer();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedUserId, closeUserDrawer]);

  // Lock body scroll while drawer is open and restore on close/unmount
  useEffect(() => {
    if (!selectedUserId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedUserId]);

  const handleUnreadCountChange = useCallback((count: number) => {
    setLiveUnreadCount(count);
  }, []);

  // Filtered & sorted user roster
  const filteredUsers = useMemo<AdminUserRosterItem[]>(() => {
    const list = analytics?.users ?? [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = list.filter((u) => {
      if (q) {
        const nameMatch = u.name.toLowerCase().includes(q);
        const emailMatch = u.email.toLowerCase().includes(q);
        if (!nameMatch && !emailMatch) return false;
      }

      if (moduleFilter === "recruitment") {
        return u.moduleCounts.recruitment > 0;
      }
      if (moduleFilter === "development") {
        return u.moduleCounts.development > 0;
      }
      if (moduleFilter === "learning") {
        return u.moduleCounts.learning > 0;
      }
      if (moduleFilter === "inactive") {
        return u.totalActions === 0;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "mostActive") {
        if (b.totalActions !== a.totalActions) {
          return b.totalActions - a.totalActions;
        }
        return b.totalSessions - a.totalSessions;
      }
      if (sortBy === "highestScore") {
        const aScore = a.avgScore ?? a.scores.overall ?? -1;
        const bScore = b.avgScore ?? b.scores.overall ?? -1;
        if (bScore !== aScore) return bScore - aScore;
        return b.totalActions - a.totalActions;
      }
      if (sortBy === "newest") {
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      // Default: lastActive
      const aLast = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
      const bLast = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
      if (bLast !== aLast) return bLast - aLast;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [analytics?.users, searchQuery, moduleFilter, sortBy]);

  function handleExportCsv() {
    const headers = [
      "User ID",
      "Name",
      "Email",
      "EDU Verified",
      "Joined",
      "Last Active",
      "Total Actions",
      "Total Sessions",
      "Overall Score",
      "Recruitment Score",
      "Development Score",
      "Learning Score",
      "Services Used",
    ];

    const rows = filteredUsers.map((u) => [
      u.id,
      u.name,
      u.email,
      u.eduVerified ? "Yes" : "No",
      u.createdAt,
      u.lastActiveAt ?? "",
      u.totalActions,
      u.totalSessions,
      u.scores.overall ?? "",
      u.scores.recruitment ?? "",
      u.scores.development ?? "",
      u.scores.learning ?? "",
      u.servicesUsed.map((s) => SERVICE_SHORT_LABELS[s] || s).join("; "),
    ]);

    const csv = [headers, ...rows]
      .map((line) => line.map(escapeCsvCell).join(","))
      .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "presenz-users-analytics.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const maxServiceCount = useMemo(() => {
    const items = analytics?.serviceBreakdown ?? [];
    return Math.max(1, ...items.map((item) => item.count));
  }, [analytics?.serviceBreakdown]);

  const filteredDetailTimeline = useMemo(() => {
    const items = userDetail?.activityTimeline ?? [];
    if (timelineFilter === "all") return items;
    return items.filter((it) => it.module === timelineFilter);
  }, [userDetail?.activityTimeline, timelineFilter]);

  const timelineCounts = useMemo(() => {
    const items = userDetail?.activityTimeline ?? [];
    return {
      all: items.length,
      recruitment: items.filter((i) => i.module === "recruitment").length,
      development: items.filter((i) => i.module === "development").length,
      learning: items.filter((i) => i.module === "learning").length,
      account: items.filter((i) => i.module === "account").length,
    };
  }, [userDetail?.activityTimeline]);

  const kpis = analytics?.kpis;
  const activePct =
    kpis && kpis.totalUsers > 0
      ? Math.round((kpis.activeUsersInRange / kpis.totalUsers) * 100)
      : 0;

  return (
    <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 min-w-0">
      {/* Executive Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full bg-alert/15 border border-alert/35 px-3 py-1 mb-3">
            <Shield className="w-3.5 h-3.5 text-alert" aria-hidden="true" />
            <span className="text-[11px] font-bold tracking-widest uppercase text-alert">
              SUPER-ADMIN EXECUTIVE CONSOLE
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-clean tracking-tight">
            Admin Console
          </h1>
          <p className="text-edge text-sm mt-1.5 leading-relaxed break-words">
            Platform telemetry, user progression timelines, and support triage
            {adminEmail ? (
              <span className="text-edge/60"> · Signed in as {adminEmail}</span>
            ) : null}
          </p>
        </div>

        {analytics?.generatedAt && activeTab !== "messages" && (
          <div className="text-xs text-edge/60 flex items-center gap-1.5 shrink-0">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Updated {formatDateTime(analytics.generatedAt)}</span>
          </div>
        )}
      </div>

      {/* Top-Level 3-Tab Navigation */}
      <div
        role="tablist"
        aria-label="Admin Console sections"
        className="flex items-center gap-2 overflow-x-auto pb-1 mb-6 border-b border-edge/15 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "overview"}
          onClick={() => setActiveTab("overview")}
          className={`shrink-0 min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-semibold border-b-2 transition-all ${
            activeTab === "overview"
              ? "border-alert text-clean bg-chamber/90"
              : "border-transparent text-edge/70 hover:text-clean hover:bg-chamber/40"
          }`}
        >
          <BarChart3 className="w-4 h-4 text-alert" aria-hidden="true" />
          <span>Overview &amp; Analytics</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "users"}
          onClick={() => setActiveTab("users")}
          className={`shrink-0 min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-semibold border-b-2 transition-all ${
            activeTab === "users"
              ? "border-signal text-clean bg-chamber/90"
              : "border-transparent text-edge/70 hover:text-clean hover:bg-chamber/40"
          }`}
        >
          <Users className="w-4 h-4 text-signal" aria-hidden="true" />
          <span>Users &amp; Progress</span>
          {kpis && (
            <span className="px-2 py-0.5 rounded-full text-[11px] bg-obsidian/80 text-edge tabular-nums">
              {kpis.totalUsers}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "messages"}
          onClick={() => setActiveTab("messages")}
          className={`shrink-0 min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-semibold border-b-2 transition-all ${
            activeTab === "messages"
              ? "border-cleared text-clean bg-chamber/90"
              : "border-transparent text-edge/70 hover:text-clean hover:bg-chamber/40"
          }`}
        >
          <Inbox className="w-4 h-4 text-cleared" aria-hidden="true" />
          <span>Messages</span>
          {liveUnreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-alert text-obsidian tabular-nums">
              {liveUnreadCount}
            </span>
          )}
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 1: OVERVIEW & ANALYTICS
         ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "overview" && (
        <div className="space-y-6 min-w-0">
          {/* Date Range Controls + Refresh */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Analytics date range"
              className="flex flex-wrap items-center gap-2"
            >
              {(
                [
                  { id: "7d", label: "7 Days" },
                  { id: "30d", label: "30 Days" },
                  { id: "all", label: "All Time" },
                ] as { id: AnalyticsRange; label: string }[]
              ).map((opt) => {
                const active = range === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRange(opt.id)}
                    className={`min-h-[44px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all ${
                      active
                        ? "bg-signal text-white border-signal"
                        : "bg-chamber/80 text-edge border-edge/15 hover:border-signal/40 hover:text-clean"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void fetchAnalytics(range, true)}
              disabled={refreshing || loading}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-chamber border border-edge/20 hover:border-signal/50 text-clean text-sm font-semibold transition-colors disabled:opacity-60 w-full sm:w-auto shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          {loadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl bg-flag/10 border border-flag/30 px-4 py-3.5 text-sm text-flag"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="break-words">{loadError}</span>
            </div>
          )}

          {loading && !analytics ? (
            <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-edge/70">
              <Loader2
                className="w-6 h-6 animate-spin text-signal"
                aria-hidden="true"
              />
              <p className="text-sm">Synthesizing platform telemetry…</p>
            </div>
          ) : (
            analytics && (
              <>
                {/* 5 KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                  <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-edge/70">
                        Total Users
                      </p>
                      <Users
                        className="w-4 h-4 text-signal/80 shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-clean mt-1.5 tabular-nums">
                      {analytics.kpis.totalUsers}
                    </p>
                    <p className="text-xs text-cleared mt-1 tabular-nums">
                      +{analytics.kpis.newUsersInRange} new in range
                    </p>
                  </div>

                  <div className="bg-chamber/90 border border-signal/25 rounded-2xl p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-signal">
                        Active Users
                      </p>
                      <UserCheck
                        className="w-4 h-4 text-signal shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-clean mt-1.5 tabular-nums">
                      {analytics.kpis.activeUsersInRange}
                    </p>
                    <p className="text-xs text-edge/70 mt-1 tabular-nums">
                      {activePct}% of roster
                    </p>
                  </div>

                  <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-edge/70">
                        Service Actions
                      </p>
                      <Activity
                        className="w-4 h-4 text-clean/80 shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-clean mt-1.5 tabular-nums">
                      {analytics.kpis.totalServiceActions}
                    </p>
                    <p className="text-xs text-edge/70 mt-1 tabular-nums">
                      {analytics.kpis.completedSessions} completed sessions
                    </p>
                  </div>

                  <div className="bg-chamber/90 border border-cleared/25 rounded-2xl p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-cleared">
                        Avg Readiness
                      </p>
                      <Award
                        className="w-4 h-4 text-cleared shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-clean mt-1.5 tabular-nums">
                      {analytics.kpis.avgOverallScore !== null
                        ? `${analytics.kpis.avgOverallScore}`
                        : "—"}
                      {analytics.kpis.avgOverallScore !== null && (
                        <span className="text-sm font-semibold text-edge/60">
                          /100
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-edge/70 mt-1">
                      Across scored activities
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab("messages")}
                    className={`col-span-2 sm:col-span-1 text-left rounded-2xl p-4 sm:p-5 border transition-all min-h-[44px] ${
                      liveUnreadCount > 0
                        ? "bg-alert/10 border-alert/40 hover:border-alert"
                        : "bg-chamber/90 border-edge/15 hover:border-alert/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-alert">
                        Unread Messages
                      </p>
                      <Inbox
                        className="w-4 h-4 text-alert shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-clean mt-1.5 tabular-nums">
                      {liveUnreadCount}
                    </p>
                    <p className="text-xs text-alert/90 mt-1 inline-flex items-center gap-1">
                      <span>Open inbox</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </p>
                  </button>
                </div>

                {/* 3 Module Pillar Summary Strip */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-chamber/90 border border-signal/25 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-signal text-xs font-bold uppercase tracking-wider">
                        <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Recruitment</span>
                      </div>
                      <p className="text-xl font-black text-clean mt-1 tabular-nums">
                        {analytics.moduleSummary.recruitment.actions} actions
                      </p>
                      <p className="text-xs text-edge/70 mt-0.5 tabular-nums">
                        {analytics.moduleSummary.recruitment.users} active users
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] uppercase tracking-wider text-edge/60">
                        Avg Score
                      </p>
                      <p className="text-lg font-black text-signal tabular-nums">
                        {formatScore(
                          analytics.moduleSummary.recruitment.avgScore
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="bg-chamber/90 border border-edge/25 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-clean text-xs font-bold uppercase tracking-wider">
                        <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Development</span>
                      </div>
                      <p className="text-xl font-black text-clean mt-1 tabular-nums">
                        {analytics.moduleSummary.development.actions} actions
                      </p>
                      <p className="text-xs text-edge/70 mt-0.5 tabular-nums">
                        {analytics.moduleSummary.development.users} active users
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] uppercase tracking-wider text-edge/60">
                        Avg Score
                      </p>
                      <p className="text-lg font-black text-clean tabular-nums">
                        {formatScore(
                          analytics.moduleSummary.development.avgScore
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="bg-chamber/90 border border-cleared/25 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-cleared text-xs font-bold uppercase tracking-wider">
                        <GraduationCap
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                        <span>Learning</span>
                      </div>
                      <p className="text-xl font-black text-clean mt-1 tabular-nums">
                        {analytics.moduleSummary.learning.actions} actions
                      </p>
                      <p className="text-xs text-edge/70 mt-0.5 tabular-nums">
                        {analytics.moduleSummary.learning.users} active users
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] uppercase tracking-wider text-edge/60">
                        Avg Score
                      </p>
                      <p className="text-lg font-black text-cleared tabular-nums">
                        {formatScore(analytics.moduleSummary.learning.avgScore)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Daily Activity Chart + Service Adoption Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                  <section
                    aria-label="Daily activity and sign-ups timeline"
                    className="lg:col-span-2 bg-chamber/90 border border-edge/15 rounded-2xl p-5 sm:p-6 min-w-0"
                  >
                    <div className="mb-4">
                      <h2 className="text-base sm:text-lg font-bold text-clean">
                        Daily Activity &amp; Sign-ups Timeline
                      </h2>
                      <p className="text-xs text-edge/65 mt-0.5">
                        Stacked service usage across Recruitment, Development,
                        and Learning overlaid with daily sign-ups
                      </p>
                    </div>
                    <DailyActivityChart data={analytics.dailyTimeline} />
                  </section>

                  <section
                    aria-label="Service adoption breakdown"
                    className="bg-chamber/90 border border-edge/15 rounded-2xl p-5 sm:p-6 min-w-0"
                  >
                    <div className="mb-4">
                      <h2 className="text-base sm:text-lg font-bold text-clean">
                        Service Adoption
                      </h2>
                      <p className="text-xs text-edge/65 mt-0.5">
                        Exact usage count &amp; unique users per service
                      </p>
                    </div>

                    <div className="space-y-3.5">
                      {analytics.serviceBreakdown.map((svc) => {
                        const pct = Math.round(
                          (svc.count / maxServiceCount) * 100
                        );
                        const barColor = MODULE_COLORS[svc.module];
                        return (
                          <div key={svc.service} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-clean truncate">
                                {svc.label}
                              </span>
                              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                                {svc.avgScore !== null && (
                                  <span className="text-[11px] text-edge/65">
                                    avg {Math.round(svc.avgScore)}
                                  </span>
                                )}
                                <span className="font-bold text-clean">
                                  {svc.count}
                                </span>
                                <span className="text-edge/60">
                                  ({svc.uniqueUsers}{" "}
                                  {svc.uniqueUsers === 1 ? "user" : "users"})
                                </span>
                              </div>
                            </div>
                            <div className="h-2 rounded-full bg-obsidian/90 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${svc.count > 0 ? Math.max(4, pct) : 0}%`,
                                  backgroundColor: barColor,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>

                {/* Recent User Service Activity Feed */}
                <section
                  aria-label="Recent user service activity"
                  className="bg-chamber/90 border border-edge/15 rounded-2xl overflow-hidden min-w-0"
                >
                  <div className="px-5 py-4 border-b border-edge/10 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-clean">
                        Recent User Service Activity
                      </h2>
                      <p className="text-xs text-edge/65 mt-0.5">
                        Latest 30 service events across all users · Click any
                        row to inspect that user&apos;s full timeline
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("users")}
                      className="text-xs font-semibold text-signal hover:text-clean transition-colors min-h-[36px] inline-flex items-center gap-1"
                    >
                      <span>View all users</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {analytics.recentActivity.length === 0 ? (
                    <div className="p-10 text-center">
                      <Sparkles
                        className="w-8 h-8 text-edge/35 mx-auto mb-2.5"
                        aria-hidden="true"
                      />
                      <p className="text-sm font-semibold text-clean">
                        No service activity recorded in this time range
                      </p>
                      <p className="text-xs text-edge/65 mt-1">
                        Try switching to &ldquo;All Time&rdquo; or wait for
                        users to run a practice session or AI tool.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-edge/10">
                      {analytics.recentActivity.map((ev) => {
                        const durLabel = formatDuration(ev.durationSeconds);
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => openUserDrawer(ev.userId, true)}
                            className="w-full min-h-[56px] text-left px-5 py-3.5 hover:bg-obsidian/55 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-clean truncate max-w-[220px]">
                                  {ev.userName}
                                </span>
                                {ev.userEmail && (
                                  <span className="text-xs text-edge/60 truncate max-w-[220px]">
                                    {ev.userEmail}
                                  </span>
                                )}
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                    MODULE_BADGE_CLASSES[ev.module]
                                  }`}
                                >
                                  {ev.serviceLabel}
                                </span>
                              </div>
                              <p className="text-xs text-edge/85 truncate">
                                <span className="capitalize text-edge/60">
                                  {ev.action}
                                </span>
                                {ev.title ? ` · ${ev.title}` : ""}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs">
                              {ev.score !== null && (
                                <span className="px-2.5 py-0.5 rounded-full bg-obsidian border border-edge/20 font-bold text-clean tabular-nums">
                                  {Math.round(ev.score)}/100
                                </span>
                              )}
                              {durLabel && (
                                <span className="text-edge/65 tabular-nums">
                                  {durLabel}
                                </span>
                              )}
                              <span className="text-edge/55 tabular-nums">
                                {formatRelativeTime(ev.createdAt)}
                              </span>
                              <ChevronRight
                                className="w-4 h-4 text-edge/40 hidden sm:block"
                                aria-hidden="true"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 2: USERS & PROGRESS
         ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "users" && (
        <div className="space-y-5 min-w-0">
          {/* Controls Bar */}
          <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-edge/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search users by name or email…"
                aria-label="Search users by name or email"
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/45 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2.5 shrink-0">
              <select
                value={moduleFilter}
                onChange={(e) =>
                  setModuleFilter(e.target.value as UserModuleFilter)
                }
                aria-label="Filter users by module"
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-xs sm:text-sm font-medium focus:outline-none focus:border-signal"
              >
                <option value="all">Module: All</option>
                <option value="recruitment">Recruitment</option>
                <option value="development">Development</option>
                <option value="learning">Learning</option>
                <option value="inactive">No Activity Yet</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as UserSortKey)}
                aria-label="Sort users"
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-xs sm:text-sm font-medium focus:outline-none focus:border-signal"
              >
                <option value="lastActive">Sort: Last Active</option>
                <option value="mostActive">Sort: Most Active</option>
                <option value="highestScore">Sort: Highest Score</option>
                <option value="newest">Sort: Newest</option>
              </select>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredUsers.length === 0}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-signal hover:bg-depth disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Roster Count */}
          <div className="flex items-center justify-between gap-2 text-xs text-edge/70 px-1">
            <span>
              Showing{" "}
              <strong className="text-clean tabular-nums">
                {filteredUsers.length}
              </strong>{" "}
              of{" "}
              <strong className="text-clean tabular-nums">
                {analytics?.users.length ?? 0}
              </strong>{" "}
              users · Select any user to inspect score trends and full service
              timeline
            </span>
          </div>

          {loading && !analytics ? (
            <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-edge/70">
              <Loader2
                className="w-6 h-6 animate-spin text-signal"
                aria-hidden="true"
              />
              <p className="text-sm">Loading user roster…</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-10 text-center">
              <Users
                className="w-8 h-8 text-edge/35 mx-auto mb-2.5"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-clean">
                No matching users
              </p>
              <p className="text-xs text-edge/65 mt-1">
                Adjust your search query or module filter to see users.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block bg-chamber/90 border border-edge/15 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-edge/15 text-[11px] font-bold uppercase tracking-wider text-edge/65 bg-obsidian/40">
                        <th className="py-3.5 px-4">User</th>
                        <th className="py-3.5 px-3">Joined</th>
                        <th className="py-3.5 px-3">Last Active</th>
                        <th className="py-3.5 px-3">Services Accessed</th>
                        <th className="py-3.5 px-3 text-right">Actions</th>
                        <th className="py-3.5 px-4 text-right">
                          Scores (R / D / L)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge/10 text-sm">
                      {filteredUsers.map((u) => (
                        <tr
                          key={u.id}
                          onClick={() => openUserDrawer(u.id, false)}
                          className={`cursor-pointer transition-colors ${
                            selectedUserId === u.id
                              ? "bg-signal/15"
                              : "hover:bg-obsidian/55"
                          }`}
                        >
                          <td className="py-3.5 px-4 max-w-[260px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-bold text-clean truncate">
                                {u.name}
                              </span>
                              {u.eduVerified && (
                                <span className="shrink-0 px-1.5 py-0.5 rounded bg-cleared/15 border border-cleared/35 text-cleared text-[10px] font-bold uppercase">
                                  .edu
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-edge/65 truncate mt-0.5">
                              {u.email || "—"}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 text-xs text-edge/75 whitespace-nowrap tabular-nums">
                            {formatDateShort(u.createdAt)}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-edge whitespace-nowrap tabular-nums">
                            {formatRelativeTime(u.lastActiveAt)}
                          </td>
                          <td className="py-3.5 px-3">
                            {u.servicesUsed.length === 0 ? (
                              <span className="text-xs text-edge/45 italic">
                                None yet
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5 max-w-[260px]">
                                {u.servicesUsed.slice(0, 4).map((svc) => {
                                  const mod =
                                    SERVICE_MODULE_MAP[svc] ?? "account";
                                  return (
                                    <span
                                      key={svc}
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${MODULE_BADGE_CLASSES[mod]}`}
                                    >
                                      {SERVICE_SHORT_LABELS[svc] || svc}
                                    </span>
                                  );
                                })}
                                {u.servicesUsed.length > 4 && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-obsidian text-edge border border-edge/20">
                                    +{u.servicesUsed.length - 4}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right font-bold text-clean tabular-nums whitespace-nowrap">
                            {u.totalActions}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums">
                              <span className="px-2 py-0.5 rounded bg-signal/15 text-signal">
                                {formatScore(u.scores.recruitment)}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-edge/15 text-clean">
                                {formatScore(u.scores.development)}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-cleared/15 text-cleared">
                                {formatScore(u.scores.learning)}
                              </span>
                              <ChevronRight
                                className="w-4 h-4 text-edge/45 ml-1"
                                aria-hidden="true"
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards (375×812 zero-overflow) */}
              <div className="md:hidden space-y-3">
                {filteredUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => openUserDrawer(u.id, false)}
                    className={`w-full text-left bg-chamber/90 border rounded-2xl p-4 space-y-3 transition-colors ${
                      selectedUserId === u.id
                        ? "border-signal"
                        : "border-edge/15 hover:border-signal/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-sm font-bold text-clean truncate">
                            {u.name}
                          </p>
                          {u.eduVerified && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-cleared/15 border border-cleared/35 text-cleared text-[10px] font-bold uppercase">
                              .edu
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-edge/65 truncate mt-0.5">
                          {u.email || "—"}
                        </p>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 text-edge/50 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div className="bg-obsidian/70 rounded-lg px-2.5 py-1.5">
                        <p className="text-edge/55">Joined</p>
                        <p className="text-clean font-semibold truncate">
                          {formatDateShort(u.createdAt).replace(/,\s*\d{4}$/, "")}
                        </p>
                      </div>
                      <div className="bg-obsidian/70 rounded-lg px-2.5 py-1.5">
                        <p className="text-edge/55">Last Active</p>
                        <p className="text-clean font-semibold truncate">
                          {formatRelativeTime(u.lastActiveAt)}
                        </p>
                      </div>
                      <div className="bg-obsidian/70 rounded-lg px-2.5 py-1.5">
                        <p className="text-edge/55">Actions</p>
                        <p className="text-clean font-bold tabular-nums">
                          {u.totalActions}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-1.5">
                        {u.servicesUsed.length === 0 ? (
                          <span className="text-[11px] text-edge/45 italic">
                            No services yet
                          </span>
                        ) : (
                          u.servicesUsed.slice(0, 3).map((svc) => {
                            const mod = SERVICE_MODULE_MAP[svc] ?? "account";
                            return (
                              <span
                                key={svc}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${MODULE_BADGE_CLASSES[mod]}`}
                              >
                                {SERVICE_SHORT_LABELS[svc] || svc}
                              </span>
                            );
                          })
                        )}
                      </div>

                      <div className="inline-flex items-center gap-1 text-[11px] font-bold tabular-nums">
                        <span className="px-1.5 py-0.5 rounded bg-signal/15 text-signal">
                          R:{formatScore(u.scores.recruitment)}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-edge/15 text-clean">
                          D:{formatScore(u.scores.development)}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-cleared/15 text-cleared">
                          L:{formatScore(u.scores.learning)}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 3: MESSAGES
         ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "messages" && (
        <AdminMessagesClient
          adminEmail={adminEmail}
          embedded
          onUnreadCountChange={handleUnreadCountChange}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          INDIVIDUAL USER PROGRESS & TIMELINE DRAWER
         ═══════════════════════════════════════════════════════════════════════ */}
      {selectedUserId &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex justify-end bg-obsidian/75 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="User progress and activity timeline"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeUserDrawer();
            }}
          >
          <div className="w-full max-w-2xl bg-chamber border-l border-edge/20 h-full overflow-y-auto shadow-2xl flex flex-col">
            {/* Drawer Header */}
            <div className="sticky top-0 z-10 bg-chamber/95 backdrop-blur-md border-b border-edge/15 px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-alert">
                  User Telemetry &amp; Timeline
                </p>
                <h2 className="text-lg sm:text-xl font-black text-clean truncate">
                  {userDetail?.user.name || "Loading user…"}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeUserDrawer}
                aria-label="Close user detail panel"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-obsidian/80 border border-edge/20 hover:border-signal text-clean transition-colors shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="p-5 sm:p-6 space-y-6 flex-1 min-w-0">
              {detailLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-edge/70">
                  <Loader2
                    className="w-6 h-6 animate-spin text-signal"
                    aria-hidden="true"
                  />
                  <p className="text-sm">Loading user progression…</p>
                </div>
              ) : detailError ? (
                <div className="rounded-2xl bg-flag/10 border border-flag/30 p-5 space-y-3 text-sm text-flag">
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      className="w-4 h-4 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{detailError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchUserDetail(selectedUserId)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-obsidian border border-edge/20 text-clean text-xs font-semibold hover:border-signal"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                userDetail && (
                  <>
                    {/* Identity & Meta */}
                    <div className="rounded-2xl bg-obsidian/75 border border-edge/15 p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-signal break-all">
                              {userDetail.user.email || "No email"}
                            </span>
                            {userDetail.user.eduVerified && (
                              <span className="px-2 py-0.5 rounded-full bg-cleared/15 border border-cleared/35 text-cleared text-[10px] font-bold uppercase">
                                .edu verified
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full bg-edge/10 border border-edge/25 text-edge text-[10px] font-bold uppercase">
                              {userDetail.user.planTier}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-edge/70">
                            <span>
                              Joined{" "}
                              <strong className="text-clean">
                                {formatDateShort(userDetail.user.createdAt)}
                              </strong>
                            </span>
                            <span>
                              Last active{" "}
                              <strong className="text-clean">
                                {formatRelativeTime(
                                  userDetail.user.lastActiveAt
                                )}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl bg-chamber border border-edge/20 px-3.5 py-2 text-center shrink-0">
                          <p className="text-[10px] uppercase tracking-wider text-edge/60">
                            Readiness
                          </p>
                          <p className="text-xl font-black text-clean tabular-nums">
                            {formatScore(userDetail.user.scores.overall)}
                          </p>
                        </div>
                      </div>

                      {userDetail.user.activeModules.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-edge/10">
                          <span className="text-[11px] text-edge/60 mr-1">
                            Modules:
                          </span>
                          {userDetail.user.activeModules.map((m) => (
                            <span
                              key={m}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize border ${MODULE_BADGE_CLASSES[m]}`}
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 3 Module Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-2xl bg-obsidian/75 border border-signal/30 p-4 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-signal">
                          Recruitment
                        </p>
                        <p className="text-2xl font-black text-clean tabular-nums">
                          {formatScore(
                            userDetail.user.scores.recruitment ??
                              userDetail.moduleStats.recruitment.avgScore
                          )}
                        </p>
                        <div className="text-[11px] text-edge/75 space-y-0.5 tabular-nums">
                          <p>
                            {userDetail.moduleStats.recruitment.sessions}{" "}
                            interviews ·{" "}
                            {userDetail.moduleStats.recruitment.resumes} resumes
                          </p>
                          <p>
                            {userDetail.moduleStats.recruitment.coverLetters}{" "}
                            letters ·{" "}
                            {userDetail.moduleStats.recruitment.salaryChecks}{" "}
                            salary
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-obsidian/75 border border-edge/25 p-4 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-clean">
                          Development
                        </p>
                        <p className="text-2xl font-black text-clean tabular-nums">
                          {formatScore(
                            userDetail.user.scores.development ??
                              userDetail.moduleStats.development.avgScore
                          )}
                        </p>
                        <div className="text-[11px] text-edge/75 space-y-0.5 tabular-nums">
                          <p>
                            {userDetail.moduleStats.development.sessions} voice
                            drills
                          </p>
                          <p>
                            {userDetail.moduleStats.development.avgWpm !== null
                              ? `${Math.round(
                                  userDetail.moduleStats.development.avgWpm
                                )} WPM avg`
                              : "No WPM data"}
                            {userDetail.moduleStats.development.avgFillers !==
                            null
                              ? ` · ${userDetail.moduleStats.development.avgFillers} fillers`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-obsidian/75 border border-cleared/30 p-4 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-cleared">
                          Learning
                        </p>
                        <p className="text-2xl font-black text-clean tabular-nums">
                          {formatScore(
                            userDetail.user.scores.learning ??
                              userDetail.moduleStats.learning.avgScore
                          )}
                        </p>
                        <div className="text-[11px] text-edge/75 space-y-0.5 tabular-nums">
                          <p>
                            {userDetail.moduleStats.learning.sessions} scenarios
                          </p>
                          <p>
                            {userDetail.moduleStats.learning.avgScore !== null
                              ? `Avg ${userDetail.moduleStats.learning.avgScore}/100`
                              : "No scores yet"}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Score Progression Timeline Chart */}
                    <section
                      aria-label="Score progression timeline"
                      className="rounded-2xl bg-obsidian/65 border border-edge/15 p-4 sm:p-5 space-y-3"
                    >
                      <div>
                        <h3 className="text-sm font-bold text-clean">
                          Score Progression Timeline
                        </h3>
                        <p className="text-xs text-edge/65 mt-0.5">
                          Chronological 0–100 performance across sessions &amp;
                          resume checks
                        </p>
                      </div>
                      <ScoreProgressionChart
                        points={userDetail.scoreTimeline}
                      />
                    </section>

                    {/* Chronological Activity Timeline */}
                    <section
                      aria-label="Chronological activity timeline"
                      className="space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-clean">
                          Activity Timeline ({filteredDetailTimeline.length})
                        </h3>
                      </div>

                      {/* Module Filter Chips */}
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: "all", label: "All", count: timelineCounts.all },
                            {
                              id: "recruitment",
                              label: "Recruitment",
                              count: timelineCounts.recruitment,
                            },
                            {
                              id: "development",
                              label: "Development",
                              count: timelineCounts.development,
                            },
                            {
                              id: "learning",
                              label: "Learning",
                              count: timelineCounts.learning,
                            },
                            {
                              id: "account",
                              label: "Account",
                              count: timelineCounts.account,
                            },
                          ] as {
                            id: TimelineFilter;
                            label: string;
                            count: number;
                          }[]
                        ).map((chip) => {
                          const active = timelineFilter === chip.id;
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => setTimelineFilter(chip.id)}
                              className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                                active
                                  ? "bg-signal text-white border-signal"
                                  : "bg-obsidian/80 text-edge border-edge/15 hover:border-signal/40 hover:text-clean"
                              }`}
                            >
                              {chip.label} ({chip.count})
                            </button>
                          );
                        })}
                      </div>

                      {filteredDetailTimeline.length === 0 ? (
                        <p className="text-xs text-edge/60 italic py-4">
                          No timeline events match this module filter.
                        </p>
                      ) : (
                        <ol className="relative border-l border-edge/20 ml-2.5 pl-5 space-y-4 py-1">
                          {filteredDetailTimeline.map((item) => {
                            const dotColor = MODULE_COLORS[item.module];
                            const durLabel = formatDuration(
                              item.durationSeconds
                            );
                            return (
                              <li key={item.id} className="relative">
                                <span
                                  aria-hidden="true"
                                  className="absolute -left-[25px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-chamber"
                                  style={{ backgroundColor: dotColor }}
                                />
                                <div className="rounded-xl bg-obsidian/75 border border-edge/15 p-3.5 space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                          MODULE_BADGE_CLASSES[item.module]
                                        }`}
                                      >
                                        {item.serviceLabel}
                                      </span>
                                      <span className="text-[11px] capitalize text-edge/65">
                                        {item.action}
                                      </span>
                                    </div>
                                    <span className="text-[11px] text-edge/55 tabular-nums">
                                      {formatDateTime(item.createdAt)}
                                    </span>
                                  </div>

                                  {item.title && (
                                    <p className="text-sm font-semibold text-clean break-words">
                                      {item.title}
                                    </p>
                                  )}

                                  {(item.score !== null || durLabel) && (
                                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                                      {item.score !== null && (
                                        <span className="px-2 py-0.5 rounded-md bg-chamber border border-edge/20 font-bold text-clean tabular-nums">
                                          Score: {Math.round(item.score)}/100
                                        </span>
                                      )}
                                      {durLabel && (
                                        <span className="px-2 py-0.5 rounded-md bg-chamber border border-edge/15 text-edge tabular-nums">
                                          Duration: {durLabel}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </section>
                  </>
                )
              )}
            </div>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}
