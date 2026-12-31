"use client";

import { useState, useCallback, useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import Link from "next/link";
import { ArrowLeft, Upload, FileText, CheckCircle, AlertCircle, Brain, TrendingUp, AlertTriangle, Tag } from "lucide-react";

interface ResumeAnalysis {
  ats_score: number;
  strengths: string[];
  improvements: string[];
  keyword_gaps: string[];
  overall_feedback: string;
}

// ───────────────────────────────────────────────────────────────────────────────
function GuestGate({ featureName }: { featureName: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <div className="max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-signal/10 flex items-center justify-center mx-auto mb-6">
          <span className="text-3xl">⚡</span>
        </div>
        <h2 className="text-2xl font-black text-clean mb-3">Sign in to use {featureName}</h2>
        <p className="text-edge text-sm mb-6">Create a free account to access all Presenz features and track your progress.</p>
        <a href="/sign-in" className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-6 py-3 rounded-full transition-all">
          Sign In / Sign Up
        </a>
        <div className="mt-4">
          <a href="/dashboard" className="text-edge/60 text-sm hover:text-edge transition-colors">← Back to Dashboard</a>
        </div>
      </div>
    </div>
  );
}

export default function ResumeUploadPage() {
  const { data: _baSession, isPending: _baPending } = useSession();
  const userId = _baSession?.user?.id;
  const isLoaded = !_baPending;
  const [mounted, setMounted] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState("");
  const [isSavedAnalysis, setIsSavedAnalysis] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isLoaded || !userId) return;
    let cancelled = false;

    fetch("/api/recruitment/resume")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.analysis) return;
        setAnalysis(data.analysis);
        setUploadedFilename(data.resume?.filename || "Saved Resume");
        setIsSavedAnalysis(true);
      })
      .catch(() => {
        // Non-fatal: user can still upload a new resume
      });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, userId]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped && (dropped.type === "application/pdf" || dropped.type.includes("word") || dropped.name.endsWith(".docx") || dropped.name.endsWith(".pdf"))) {
      setFile(dropped);
      setError(null);
    }
  }, []);

  if (mounted && isLoaded && !userId) {
    return <GuestGate featureName="Resume Analysis" />;
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    // Client-side file type validation
    const allowedTypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
    const allowedExtensions = [".pdf", ".doc", ".docx"];
    const fileExt = selected.name.toLowerCase().slice(selected.name.lastIndexOf("."));
    const isValidType = allowedTypes.includes(selected.type) || allowedExtensions.includes(fileExt);

    if (!isValidType) {
      setError("Please upload a PDF or Word document (.pdf, .doc, .docx)");
      // Reset input so user can try again
      e.target.value = "";
      return;
    }

    // Client-side file size validation — max 4MB (safe under Vercel 4.5MB limit)
    const maxSize = 4 * 1024 * 1024; // 4MB
    if (selected.size > maxSize) {
      setError("File is too large. Maximum size is 4MB.");
      e.target.value = "";
      return;
    }

    setFile(selected);
    setError(null);
  };

  const handleUpload = async () => {
    if (!file) return;

    // Final validation gate before API call
    const allowedTypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
    const allowedExtensions = [".pdf", ".doc", ".docx"];
    const fileExt = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
    const isValidType = allowedTypes.includes(file.type) || allowedExtensions.includes(fileExt);
    const maxSize = 4 * 1024 * 1024; // 4MB

    if (!isValidType) {
      setError("Please upload a PDF or Word document (.pdf, .doc, .docx)");
      return;
    }
    if (file.size > maxSize) {
      setError("File is too large. Maximum size is 4MB.");
      return;
    }

    setUploading(true);
    setError(null);
    setAnalysisError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      setUploading(false);
      setAnalyzing(true);

      const res = await fetch("/api/recruitment/resume", { method: "POST", body: formData });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Upload failed");

      setUploadedFilename(data.filename || file.name);
      if (data.analysis) {
        setAnalysis(data.analysis);
        setIsSavedAnalysis(false);
      } else if (data.analysisError) {
        setAnalysisError(data.analysisError);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Upload failed. Please try again.";
      setError(message);
    } finally {
      setUploading(false);
      setAnalyzing(false);
    }
  };

  const scoreColor = analysis
    ? analysis.ats_score >= 75 ? "text-cleared" : analysis.ats_score >= 50 ? "text-amber-400" : "text-alert"
    : "text-clean";

  const scoreBg = analysis
    ? analysis.ats_score >= 75 ? "bg-cleared/10 border-cleared/30" : analysis.ats_score >= 50 ? "bg-amber-400/10 border-amber-400/30" : "bg-alert/10 border-alert/30"
    : "bg-chamber/40 border-edge/10";

  const reset = () => {
    setFile(null);
    setAnalysis(null);
    setUploadedFilename("");
    setIsSavedAnalysis(false);
    setError(null);
    setAnalysisError(null);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <Link href="/dashboard/recruitment" className="inline-flex items-center gap-2 text-edge text-sm hover:text-clean transition-colors mb-8">
        <ArrowLeft size={14} /> Back to Recruitment
      </Link>

      <div className="mb-8">
        <span className="text-signal text-xs font-black uppercase tracking-widest block mb-2">Recruitment · Resume</span>
        <h1 className="text-3xl font-black text-clean mb-2">Resume Analysis</h1>
        <p className="text-edge text-sm">Upload your resume and get instant AI feedback on structure, keywords, impact statements, and ATS compatibility.</p>
      </div>

      {/* Results view */}
      {analysis && (
        <div className="space-y-6">
          {/* Saved analysis banner */}
          <div className="px-4 py-3 rounded-xl bg-chamber/60 border border-edge/15 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <FileText size={15} className="text-signal shrink-0" />
              <span className="text-xs text-edge truncate">
                <span className="text-clean font-semibold">
                  {isSavedAnalysis ? "Saved analysis" : "Latest analysis"}
                </span>
                {uploadedFilename ? ` · ${uploadedFilename}` : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={reset}
              className="shrink-0 text-xs font-semibold text-signal hover:text-clean border border-signal/30 hover:border-signal/60 bg-signal/10 px-3 py-1.5 rounded-full transition-all"
            >
              Upload New Resume
            </button>
          </div>

          {/* ATS Score */}
          <div className={`p-6 rounded-2xl border ${scoreBg} text-center`}>
            <p className="text-edge/70 text-xs font-semibold uppercase tracking-wider mb-1">ATS Score</p>
            <p className={`text-7xl font-black ${scoreColor} mb-1`}>{analysis.ats_score}</p>
            <p className="text-edge text-sm">
              {analysis.ats_score >= 75 ? "Strong resume — good ATS compatibility" : analysis.ats_score >= 50 ? "Average — some improvements recommended" : "Needs work — significant issues found"}
            </p>
          </div>

          {/* Overall feedback */}
          <div className="p-5 rounded-xl bg-chamber/40 border border-edge/10">
            <p className="text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">AI Assessment</p>
            <p className="text-clean text-sm leading-relaxed">{analysis.overall_feedback}</p>
          </div>

          {/* Strengths */}
          <div className="p-5 rounded-xl bg-cleared/5 border border-cleared/20">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp size={16} className="text-cleared" />
              <p className="text-cleared text-xs font-semibold uppercase tracking-wider">Strengths</p>
            </div>
            <ul className="space-y-2">
              {analysis.strengths.map((s, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-clean">
                  <CheckCircle size={14} className="text-cleared mt-0.5 shrink-0" />
                  {s}
                </li>
              ))}
            </ul>
          </div>

          {/* Improvements */}
          <div className="p-5 rounded-xl bg-amber-400/5 border border-amber-400/20">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle size={16} className="text-amber-400" />
              <p className="text-amber-400 text-xs font-semibold uppercase tracking-wider">Areas to Improve</p>
            </div>
            <ul className="space-y-2">
              {analysis.improvements.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-clean">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-2 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Keyword gaps */}
          <div className="p-5 rounded-xl bg-signal/5 border border-signal/20">
            <div className="flex items-center gap-2 mb-3">
              <Tag size={16} className="text-signal" />
              <p className="text-signal text-xs font-semibold uppercase tracking-wider">Missing Keywords</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {analysis.keyword_gaps.map((kw, i) => (
                <span key={i} className="px-3 py-1 rounded-full bg-signal/10 text-signal text-xs font-medium border border-signal/20">{kw}</span>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button onClick={reset} className="flex-1 border border-edge/30 text-clean font-medium py-3 rounded-full text-sm hover:border-edge/50 transition-all">
              Upload New Resume
            </button>
            <Link href="/dashboard/recruitment" className="flex-1 bg-signal hover:bg-depth text-white font-semibold py-3 rounded-full text-sm transition-all text-center">
              Back to Recruitment
            </Link>
          </div>
        </div>
      )}

      {/* Upload view */}
      {!analysis && (
        <>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`relative border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-300 ${dragOver ? "border-signal bg-signal/5" : file ? "border-cleared/40 bg-cleared/5" : "border-edge/20 bg-chamber/40 hover:border-edge/40"}`}
          >
            <input type="file" accept=".pdf,.doc,.docx" onChange={handleFileSelect} className="absolute inset-0 opacity-0 cursor-pointer" />
            {file ? (
              <div className="flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-cleared/10 flex items-center justify-center">
                  <FileText size={28} className="text-cleared" />
                </div>
                <div>
                  <p className="text-clean font-semibold text-sm">{file.name}</p>
                  <p className="text-edge text-xs mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <p className="text-edge/60 text-xs">Click or drag to replace</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-signal/10 flex items-center justify-center">
                  <Upload size={28} className="text-signal" />
                </div>
                <div>
                  <p className="text-clean font-semibold text-sm">Drop your resume here</p>
                  <p className="text-edge text-xs mt-1">PDF or Word document — max 4MB</p>
                </div>
                <p className="text-signal text-xs font-semibold">Or click to browse</p>
              </div>
            )}
          </div>

          <div className="mt-4 p-4 rounded-xl bg-chamber/40 border border-edge/10">
            <p className="text-edge/70 text-xs leading-relaxed">
              <span className="text-clean font-semibold">What we analyze:</span>{" "}
              ATS keyword density, impact statement strength, formatting clarity, skills alignment, quantifiable achievements, and section structure.
            </p>
          </div>

          {error && (
            <div className="mt-4 p-4 rounded-xl bg-alert/10 border border-alert/20 flex items-start gap-3">
              <AlertCircle size={16} className="text-alert mt-0.5 shrink-0" />
              <p className="text-clean text-sm">{error}</p>
            </div>
          )}

          {analysisError && (
            <div className="mt-4 p-4 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-start gap-3">
              <AlertCircle size={16} className="text-amber-400 mt-0.5 shrink-0" />
              <p className="text-clean text-sm">{analysisError}</p>
            </div>
          )}

          {analyzing && (
            <div className="mt-6 p-5 rounded-2xl bg-signal/5 border border-signal/20 flex flex-col items-center gap-3">
              <div className="flex items-center gap-3">
                <Brain size={20} className="text-signal animate-pulse" />
                <span className="text-clean font-semibold text-sm">AI is analyzing your resume...</span>
              </div>
              <p className="text-edge/60 text-xs">Checking ATS keywords, impact statements, structure...</p>
            </div>
          )}

          {file && (
            <button
              onClick={handleUpload}
              disabled={uploading || analyzing}
              className="w-full mt-6 bg-signal hover:bg-depth text-white font-bold py-4 rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {uploading ? (<><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Uploading...</>) :
               analyzing ? (<><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Analyzing...</>) :
               (<><Upload size={16} /> Upload & Analyze Resume</>)}
            </button>
          )}
        </>
      )}
    </div>
  );
}
