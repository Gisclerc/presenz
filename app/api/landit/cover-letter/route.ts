import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { generateGeminiText, isGeminiConfigured } from "@/lib/gemini";
import { logUserActivity } from "@/lib/activity";

export async function POST(req: NextRequest) {
  try {
    const _session = await auth.api.getSession({ headers: await headers() });
    const userId = _session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { jobTitle, company, jobDescription, userBackground } = body;

    if (!jobTitle || !company) {
      return NextResponse.json(
        { error: "Job title and company are required" },
        { status: 400 }
      );
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "AI service not configured" },
        { status: 503 }
      );
    }

    const prompt = `You are an expert career coach and professional writer at Presenz, the human performance readiness platform. 
    
Write a compelling, personalized cover letter for the following position:

Job Title: ${jobTitle}
Company: ${company}
${jobDescription ? `Job Description: ${jobDescription}` : ""}
${userBackground ? `Candidate Background: ${userBackground}` : ""}

Requirements:
- Professional but authentic tone — not robotic or overly formal
- 3-4 paragraphs: hook, value proposition, specific fit, closing
- Show genuine enthusiasm for the company and role
- Focus on outcomes and impact, not just responsibilities
- End with a confident, direct call to action
- No clichés ("I am writing to apply for...")
- Maximum 350 words

Write the cover letter only — no preamble, no explanation.`;

    const coverLetter = await generateGeminiText({
      messages: [{ role: "user", content: prompt }],
      maxTokens: 1024,
      timeoutMs: 25000,
    });

    await logUserActivity({
      userId,
      module: "recruitment",
      service: "cover_letter",
      action: "generated",
      title: `${jobTitle} at ${company}`,
    });

    return NextResponse.json({ coverLetter });
  } catch (err) {
    console.error("Cover letter generation error:", err);
    return NextResponse.json({ error: "Generation failed" }, { status: 500 });
  }
}
