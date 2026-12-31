import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import {
  generateGeminiText,
  isGeminiConfigured,
  parseGeminiJson,
} from "@/lib/gemini";
import { logUserActivity } from "@/lib/activity";

// MANDATORY disclaimer — non-negotiable, always returned
const MANDATORY_DISCLAIMER =
  "This data is provided for reference only. Salary figures are estimates based on available market data and may not reflect current conditions. Always verify through primary sources such as Glassdoor, LinkedIn Salary, BLS.gov, and Indeed before negotiating.";

const SALARY_SYSTEM_PROMPT = `You are a compensation research analyst. You have extensive knowledge of salary ranges across industries, roles, cities, and experience levels based on your training data.

When given a job title, city, and experience level, provide a realistic salary range estimate.

Return ONLY a valid JSON object (no markdown, no explanation) with this exact structure:
{
  "salaryMin": <integer, annual USD>,
  "salaryMax": <integer, annual USD>,
  "salaryMedian": <integer, annual USD>,
  "currency": "USD",
  "salaryMinFormatted": "<e.g. $85,000>",
  "salaryMaxFormatted": "<e.g. $125,000>",
  "salaryMedianFormatted": "<e.g. $102,000>",
  "role": "<normalized job title>",
  "city": "<city name>",
  "experienceLevel": "<the experience level provided>",
  "marketNotes": "<2-3 sentences about market conditions for this role/location>",
  "negotiationTips": ["<tip 1>", "<tip 2>", "<tip 3>"],
  "dataPoints": ["<market factor 1>", "<market factor 2>", "<market factor 3>"]
}

Base your estimates on realistic market data from your training. Be specific to the location — a Software Engineer in NYC earns significantly more than in a smaller city. Account for cost of living and market demand.

Experience level mapping:
- entry: 0-2 years
- mid: 3-5 years  
- senior: 6-10 years
- staff: 10+ years / principal / director level`;

export async function POST(req: NextRequest) {
  try {
    const _session = await auth.api.getSession({ headers: await headers() });
    const userId = _session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { jobTitle, city, experienceLevel } = body;

    if (!jobTitle || !city || !experienceLevel) {
      return NextResponse.json(
        { error: "jobTitle, city, and experienceLevel are required" },
        { status: 400 }
      );
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "AI service not configured" },
        { status: 503 }
      );
    }

    const userQuery = `Job Title: ${jobTitle}
City: ${city}
Experience Level: ${experienceLevel}

Provide salary range estimates for this role.`;

    const responseText = await generateGeminiText({
      system: SALARY_SYSTEM_PROMPT,
      messages: [{ role: "user", content: userQuery }],
      maxTokens: 800,
      jsonMode: true,
      timeoutMs: 25000,
    });

    let salaryData: Record<string, unknown>;
    try {
      salaryData = parseGeminiJson<Record<string, unknown>>(responseText);
    } catch {
      return NextResponse.json(
        { error: "Failed to parse salary data" },
        { status: 500 }
      );
    }

    await logUserActivity({
      userId,
      module: "recruitment",
      service: "salary_research",
      action: "researched",
      title: `${jobTitle} · ${city} (${experienceLevel})`,
    });

    return NextResponse.json({
      ...salaryData,
      disclaimer: MANDATORY_DISCLAIMER,
    });
  } catch (err) {
    console.error("Salary research error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
