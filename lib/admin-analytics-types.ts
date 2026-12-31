import type { ActivityModule, ActivityService } from "@/lib/activity";

export type AnalyticsRange = "7d" | "30d" | "all";

export interface AdminAnalyticsKpis {
  totalUsers: number;
  activeUsersInRange: number;
  newUsersInRange: number;
  totalServiceActions: number;
  completedSessions: number;
  avgOverallScore: number | null;
  unreadMessages: number;
}

export interface DailyTimelinePoint {
  date: string; // YYYY-MM-DD (UTC)
  signups: number;
  recruitment: number;
  development: number;
  learning: number;
  total: number;
}

export interface ServiceBreakdownItem {
  service: ActivityService;
  label: string;
  module: ActivityModule;
  count: number;
  uniqueUsers: number;
  avgScore: number | null;
}

export interface ModuleSummaryMetrics {
  actions: number;
  users: number;
  avgScore: number | null;
}

export interface ModuleSummaryMap {
  recruitment: ModuleSummaryMetrics;
  development: ModuleSummaryMetrics;
  learning: ModuleSummaryMetrics;
}

export interface RecentActivityItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  module: ActivityModule;
  service: string;
  serviceLabel: string;
  action: string;
  title: string | null;
  score: number | null;
  durationSeconds: number | null;
  createdAt: string;
}

export interface AdminUserRosterItem {
  id: string;
  name: string;
  email: string;
  eduVerified: boolean;
  role: string | null;
  primaryGoal: string | null;
  activeModules: ("recruitment" | "development" | "learning")[];
  onboardingComplete: boolean;
  createdAt: string;
  lastActiveAt: string | null;
  totalActions: number;
  totalSessions: number;
  avgScore: number | null;
  scores: {
    overall: number | null;
    recruitment: number | null;
    development: number | null;
    learning: number | null;
  };
  servicesUsed: string[];
  moduleCounts: {
    recruitment: number;
    development: number;
    learning: number;
  };
}

export interface AdminAnalyticsResponse {
  range: AnalyticsRange;
  generatedAt: string;
  kpis: AdminAnalyticsKpis;
  dailyTimeline: DailyTimelinePoint[];
  serviceBreakdown: ServiceBreakdownItem[];
  moduleSummary: ModuleSummaryMap;
  recentActivity: RecentActivityItem[];
  users: AdminUserRosterItem[];
}

export interface AdminUserDetailProfile {
  id: string;
  name: string;
  email: string;
  eduVerified: boolean;
  role: string | null;
  primaryGoal: string | null;
  activeModules: ("recruitment" | "development" | "learning")[];
  onboardingComplete: boolean;
  planTier: string;
  createdAt: string;
  lastActiveAt: string | null;
  scores: {
    overall: number | null;
    recruitment: number | null;
    development: number | null;
    learning: number | null;
  };
}

export interface AdminUserModuleStats {
  recruitment: {
    sessions: number;
    resumes: number;
    coverLetters: number;
    salaryChecks: number;
    avgScore: number | null;
  };
  development: {
    sessions: number;
    avgScore: number | null;
    avgWpm: number | null;
    avgFillers: number | null;
  };
  learning: {
    sessions: number;
    avgScore: number | null;
  };
}

export interface UserScoreTimelinePoint {
  id: string;
  date: string;
  module: "recruitment" | "development" | "learning";
  label: string;
  topic: string;
  score: number;
  durationSeconds: number | null;
}

export interface UserActivityTimelineItem {
  id: string;
  module: ActivityModule;
  service: string;
  serviceLabel: string;
  action: string;
  title: string | null;
  score: number | null;
  durationSeconds: number | null;
  createdAt: string;
}

export interface AdminUserDetailResponse {
  user: AdminUserDetailProfile;
  moduleStats: AdminUserModuleStats;
  scoreTimeline: UserScoreTimelinePoint[];
  activityTimeline: UserActivityTimelineItem[];
}

const LEARNING_SCENARIO_TITLES: Record<string, string> = {
  negotiation: "Offer Negotiation",
  "manager-conflict": "Difficult Manager Conversation",
  "college-interview": "College Admissions Interview",
  "hostile-pitch": "Hostile Investor Q&A",
  "crisis-comm": "Team Crisis Communication",
};

export function humanizeScenarioTitle(raw: string | null | undefined): string {
  if (!raw) return "Learning Simulation";
  const trimmed = raw.trim();
  if (!trimmed) return "Learning Simulation";
  return LEARNING_SCENARIO_TITLES[trimmed.toLowerCase()] ?? trimmed;
}
