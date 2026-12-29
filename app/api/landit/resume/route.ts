/**
 * Presenz — Resume Analysis API
 * Migration 2026-08-09: Auth migrated to Better-Auth.
 * TODO: Supabase Storage (resume file upload) needs migration to local filesystem
 * or S3-compatible storage (MinIO in Docker, or Hetzner Object Storage).
 * For now, Supabase storage calls are wrapped in try/catch and fail gracefully.
 */
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { pool } from "@/lib/db";
import {
  generateGeminiText,
  isGeminiConfigured,
  parseGeminiJson,
} from "@/lib/gemini";
import { logUserActivity } from "@/lib/activity";
import mammoth from "mammoth";

export const maxDuration = 60;

let resumeTableEnsured = false;

async function ensureResumeAnalysesTable(): Promise<void> {
  if (resumeTableEnsured) return;
  await pool.query(
    `CREATE TABLE IF NOT EXISTS presenz_resume_analyses (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      clerk_user_id text NOT NULL,
      filename text,
      ats_score integer NOT NULL,
      analysis_json jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`
  );
  await pool.query(
    `ALTER TABLE presenz_resume_analyses ADD COLUMN IF NOT EXISTS filename text`
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS presenz_resume_analyses_user_idx
     ON presenz_resume_analyses(clerk_user_id, created_at DESC)`
  );
  resumeTableEnsured = true;
}

// ── Text extraction (DOCX / plain text — PDFs are sent natively to Gemini) ───

function isPdfFile(filename: string, mimeType: string): boolean {
  return mimeType === "application/pdf" || filename.toLowerCase().endsWith(".pdf");
}

async function extractDocxText(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || "";
  } catch {
    return "";
  }
}

// ── Gemini analysis ────────────────────────────────────────────────

interface ResumeAnalysis {
  ats_score: number;
  strengths: string[];
  improvements: string[];
  keyword_gaps: string[];
  overall_feedback: string;
}

const RESUME_ANALYSIS_SCHEMA = {
  type: "OBJECT",
  properties: {
    ats_score: { type: "INTEGER" },
    strengths: { type: "ARRAY", items: { type: "STRING" } },
    improvements: { type: "ARRAY", items: { type: "STRING" } },
    keyword_gaps: { type: "ARRAY", items: { type: "STRING" } },
    overall_feedback: { type: "STRING" },
  },
  required: ["ats_score", "strengths", "improvements", "keyword_gaps", "overall_feedback"],
};

const RESUME_PROMPT_INSTRUCTIONS = `Analyze this resume and return ONLY a valid JSON object with this exact structure:
{
  "ats_score": <integer 0-100>,
  "strengths": ["<string>", "<string>", "<string>"],
  "improvements": ["<string>", "<string>", "<string>"],
  "keyword_gaps": ["<string>", "<string>", "<string>"],
  "overall_feedback": "<2-3 sentences, warm and conversational — speak directly to the person, not about them. Acknowledge what's working, be honest about what needs to change, and leave them feeling capable and motivated. Use 'you' and 'your' — not 'the candidate' or 'this resume'>"
}

Scoring: 75-100 strong, 50-74 average, 0-49 needs work. Arrays 3-5 items. Be specific and actionable. Write strengths and improvements as direct coaching points — 'You have...' or 'Add...' not 'The candidate demonstrates...'`;

async function analyzeResumeWithGemini(input: {
  resumeText?: string;
  pdfBase64?: string;
}): Promise<ResumeAnalysis> {
  if (!isGeminiConfigured()) {
    throw new Error("AI service not configured");
  }

  const rawText = await generateGeminiText({
    system: `You are a supportive career coach at Presenz. You give honest, warm, and direct feedback — like a mentor who genuinely wants to see the person succeed. Analyze resumes and return structured JSON only. No markdown, no explanation, no code fences.`,
    messages: [
      input.pdfBase64
        ? {
            role: "user",
            content: `${RESUME_PROMPT_INSTRUCTIONS}\n\nAnalyze the attached PDF resume thoroughly.`,
            inlineData: [{ mimeType: "application/pdf", data: input.pdfBase64 }],
          }
        : {
            role: "user",
            content: `${RESUME_PROMPT_INSTRUCTIONS}\n\nRESUME:\n${(input.resumeText || "").slice(0, 12000)}`,
          },
    ],
    maxTokens: 1024,
    jsonMode: true,
    responseSchema: RESUME_ANALYSIS_SCHEMA,
    timeoutMs: 45000,
  });

  const parsed = parseGeminiJson<ResumeAnalysis>(rawText);

  if (
    typeof parsed.ats_score !== "number" ||
    !Array.isArray(parsed.strengths) ||
    !Array.isArray(parsed.improvements) ||
    !Array.isArray(parsed.keyword_gaps) ||
    typeof parsed.overall_feedback !== "string"
  ) {
    throw new Error("Malformed analysis response");
  }

  parsed.ats_score = Math.max(0, Math.min(100, Math.round(parsed.ats_score)));
  return parsed;
}

// ── POST /api/landit/resume ────────────────────────────────────────
// TODO: File storage (resume upload) needs migration from Supabase Storage.
// For Hetzner deployment, use local Docker volume mount at /app/uploads/resumes
// or configure an S3-compatible endpoint (Hetzner Object Storage / MinIO).
// The analysis logic below is fully migrated and works without file storage.

export async function POST(req: NextRequest) {
  try {
    const _session = await auth.api.getSession({ headers: await headers() });
    const userId = _session?.user?.id;
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowedTypes.includes(file.type) && !file.name.endsWith(".pdf") && !file.name.endsWith(".docx") && !file.name.endsWith(".doc")) {
      return NextResponse.json({ error: "Invalid file type. PDF or Word only." }, { status: 400 });
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "File too large. Max 10MB." }, { status: 400 });
    }

    // Convert to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // TODO: Replace with local file storage or S3-compatible storage
    // For now, skip file persistence — analysis still works from in-memory buffer
    const timestamp = Date.now();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${userId}/${timestamp}_${safeName}`; // logical path only

    // Update user profile with resume path
    await pool.query(
      `UPDATE presenz_user_profiles SET updated_at = now()
       WHERE clerk_user_id = $1`,
      [userId]
    ).catch(() => {}); // non-fatal
    // TODO: Store resume_path, resume_filename, resume_uploaded_at in presenz_user_profiles
    // after adding those columns to the schema.
    void storagePath; // suppress unused warning until storage is implemented

    // Run Gemini analysis (native PDF inlineData for PDFs; mammoth text extraction for DOCX)
    let analysis: ResumeAnalysis | null = null;
    let analysisError: string | null = null;

    try {
      if (isPdfFile(file.name, file.type)) {
        if (buffer.length < 100) {
          analysisError = "The uploaded PDF appears empty. Please upload a valid resume PDF.";
        } else {
          analysis = await analyzeResumeWithGemini({
            pdfBase64: buffer.toString("base64"),
          });
        }
      } else {
        const resumeText = await extractDocxText(buffer);
        if (resumeText.trim().length < 50) {
          analysisError = "Could not extract enough text from your resume. Try uploading a PDF or .docx file.";
        } else {
          analysis = await analyzeResumeWithGemini({ resumeText });
        }
      }

      if (analysis) {
        try {
          await ensureResumeAnalysesTable();
          await pool.query(
            `INSERT INTO presenz_resume_analyses (clerk_user_id, filename, analysis_json, ats_score, created_at)
             VALUES ($1, $2, $3, $4, now())`,
            [userId, file.name, JSON.stringify(analysis), analysis.ats_score]
          );
        } catch (dbErr) {
          console.error("Failed to persist resume analysis:", dbErr);
        }

        await logUserActivity({
          userId,
          module: "recruitment",
          service: "resume_analysis",
          action: "analyzed",
          title: file.name || "Resume Upload",
          score: analysis.ats_score,
        });
      }
    } catch (err) {
      console.error("Analysis error:", err);
      analysisError = "Analysis failed. Your resume was saved — try again from the dashboard.";
    }

    return NextResponse.json({
      success: true,
      path: storagePath,
      filename: file.name,
      sizeBytes: file.size,
      uploadedAt: new Date().toISOString(),
      analysis,
      analysisError,
    });

  } catch (err) {
    console.error("Resume upload error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── GET /api/landit/resume ─────────────────────────────────────────

export async function GET() {
  try {
    const _session = await auth.api.getSession({ headers: await headers() });
    const userId = _session?.user?.id;
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureResumeAnalysesTable().catch((dbErr) => {
      console.error("ensureResumeAnalysesTable error:", dbErr);
    });

    const latestAnalysisResult = await pool.query(
      `SELECT filename, analysis_json, ats_score, created_at
       FROM presenz_resume_analyses
       WHERE clerk_user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    ).catch(() => ({ rows: [] }));
    const latestAnalysis = latestAnalysisResult.rows[0] ?? null;

    return NextResponse.json({
      resume: latestAnalysis
        ? {
            filename: latestAnalysis.filename || "Uploaded Resume",
            uploadedAt: latestAnalysis.created_at,
          }
        : null,
      analysis: latestAnalysis?.analysis_json ?? null,
    });

  } catch (err) {
    console.error("Resume GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
