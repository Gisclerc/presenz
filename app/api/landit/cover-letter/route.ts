import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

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

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey || apiKey === "[SENSITIVE]") {
      return NextResponse.json(
        { error: "AI service not configured" },
        { status: 503 }
      );
    }

    const client = new Anthropic({ apiKey });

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

    const message = await client.messages.create({
      model: process.env.CLAUDE_MODEL || "claude-3-5-sonnet-20241022",
      max_tokens: 1024,
      messages: [{ role: "user", content: prompt }],
    });

    const coverLetter =
      message.content[0].type === "text" ? message.content[0].text : "";

    return NextResponse.json({ coverLetter });
  } catch (err) {
    console.error("Cover letter generation error:", err);
    return NextResponse.json({ error: "Generation failed" }, { status: 500 });
  }
}
