"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  X,
  Clock,
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
  Square,
  FileText,
  ArrowRight,
  StopCircle,
  CheckCircle,
} from "lucide-react";
import WaveformVisualizer from "@/components/sessions/WaveformVisualizer";

// ---------------------------------------------------------------------------
// useVoiceInput — Web Speech API hook for real-time speech-to-text
// ---------------------------------------------------------------------------
function useVoiceInput(onTranscriptUpdate: (text: string) => void) {
  const [isSupported, setIsSupported] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [interimText, setInterimText] = useState("");
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const finalRef = useRef("");
  const onUpdateRef = useRef(onTranscriptUpdate);
  onUpdateRef.current = onTranscriptUpdate;

  useEffect(() => {
    const API =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;
    setIsSupported(!!API);
  }, []);

  const start = useCallback((existingText: string) => {
    const API = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!API) return;
    finalRef.current = existingText;
    const recognition = new API();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) finalChunk += r[0].transcript + " ";
        else interim += r[0].transcript;
      }
      if (finalChunk) {
        finalRef.current += finalChunk;
        onUpdateRef.current(finalRef.current);
      }
      setInterimText(interim);
    };
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => { setIsRecording(false); setInterimText(""); };
    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsRecording(false);
    setInterimText("");
  }, []);

  const reset = useCallback(() => {
    finalRef.current = "";
    setInterimText("");
  }, []);

  return { isSupported, isRecording, interimText, start, stop, reset };
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface InterviewSessionRoomProps {
  /** Target role / job title the user entered on the setup page */
  jobTitle: string;
  /** Industry selected on the setup page */
  industry: string;
  /** Experience level selected on the setup page */
  level: string;
  /** Interview type: "behavioral" | "technical" | "situational" */
  interviewType: "behavioral" | "technical" | "situational";
  /** Total number of questions in the session (default: 5) */
  totalQuestions?: number;
  /** AI-fetched question list — grows as the session progresses */
  questions: InterviewQuestion[];
  /** Called when the user clicks the Exit (×) button */
  onExit: () => void;
  /** Called when the user clicks End Session from the bottom bar */
  onEndSession: () => void;
  /** Controlled current question index (driven by parent when API is wired) */
  currentQuestionIndex?: number;
  /** Called when the user submits a text answer — parent calls API */
  onAnswerSubmit?: (answer: string) => Promise<void>;
  /** Whether the API is currently processing an answer */
  isProcessing?: boolean;
  /** AI feedback text to display in the feedback overlay */
  feedback?: string | null;
  /** AI score breakdown for the current answer */
  scores?: { star: number; clarity: number; specificity: number; relevance: number } | null;
  /** Called when user clicks "Next Question" inside the feedback card */
  onNextQuestion?: () => void;
}

export interface InterviewQuestion {
  id: string;
  text: string;
  /** Optional STAR hint — one line per bullet */
  starHint?: string[];
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Pill badge used in the top bar */
function TopBarBadge({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col items-start">
      <span className="text-edge/50 text-[10px] uppercase tracking-widest font-semibold leading-none mb-0.5">
        {label}
      </span>
      <span className="text-clean text-xs font-bold">{value}</span>
    </div>
  );
}

/** Question number indicator dots rendered in the bottom bar */
function ProgressDots({
  total,
  current,
}: {
  total: number;
  current: number;
}) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className={[
            "block rounded-full transition-all duration-300",
            i < current
              ? "w-2 h-2 bg-cleared" // answered
              : i === current
              ? "w-3 h-3 bg-signal" // active
              : "w-2 h-2 bg-edge/20", // upcoming
          ].join(" ")}
          aria-label={
            i < current
              ? `Question ${i + 1} answered`
              : i === current
              ? `Current question ${i + 1}`
              : `Question ${i + 1} upcoming`
          }
        />
      ))}
    </div>
  );
}

/** STAR method collapsible hint panel */
function StarHint({ hints }: { hints: string[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-4 rounded-xl border border-signal/20 bg-signal/5 overflow-hidden">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-3 text-left"
        aria-expanded={open}
      >
        <span className="text-signal text-xs font-black uppercase tracking-widest">
          STAR Method Hint
        </span>
        {open ? (
          <ChevronUp size={14} className="text-signal" />
        ) : (
          <ChevronDown size={14} className="text-signal" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-2">
          {hints.map((hint, i) => {
            const labels = ["S — Situation", "T — Task", "A — Action", "R — Result"];
            return (
              <div key={i} className="flex gap-2">
                <span className="text-signal text-xs font-bold min-w-[90px]">
                  {labels[i] ?? `Step ${i + 1}`}
                </span>
                <span className="text-edge/80 text-xs leading-relaxed">{hint}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function InterviewSessionRoom({
  jobTitle,
  industry,
  level,
  interviewType,
  totalQuestions = 5,
  questions,
  onExit,
  onEndSession,
  currentQuestionIndex,
  onAnswerSubmit,
  isProcessing = false,
  feedback = null,
  scores = null,
  onNextQuestion,
}: InterviewSessionRoomProps) {
  // Elapsed timer — ticks every second from mount
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Current question index — use controlled prop from parent when API-wired
  const [internalIndex, setInternalIndex] = useState(0);
  const currentIndex = currentQuestionIndex !== undefined ? currentQuestionIndex : internalIndex;

  // Text response value
  const [responseText, setResponseText] = useState("");

  // Voice input
  const voice = useVoiceInput((text) => setResponseText(text));

  // Track answered question indices
  const [answered, setAnswered] = useState<Set<number>>(new Set());

  const currentQuestion = questions[currentIndex];
  const isLastQuestion = currentIndex === totalQuestions - 1;
  const wordCount = responseText.trim()
    ? responseText.trim().split(/\s+/).length
    : 0;

  async function handleNext() {
    if (isProcessing) return;
    setAnswered((prev) => new Set(prev).add(currentIndex));

    if (onAnswerSubmit && responseText.trim()) {
      // API-wired mode — parent handles progression
      await onAnswerSubmit(responseText.trim());
      setResponseText("");
      voice.reset();
      return;
    }

    // Fallback: internal state only (no API)
    if (!isLastQuestion) {
      setInternalIndex((i) => i + 1);
      setResponseText("");
      voice.reset();
    } else {
      onEndSession();
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="min-h-screen bg-obsidian flex flex-col font-sans">
      {/* ================================================================
          TOP BAR — session metadata + exit
          ================================================================ */}
      <header className="flex items-center justify-between px-5 py-4 border-b border-edge/10 bg-chamber/60 backdrop-blur-sm sticky top-0 z-30">
        {/* Left: session metadata */}
        <div className="flex items-center gap-5 flex-wrap">
          {/* Recruitment wordmark */}
          <span className="text-signal font-black text-sm uppercase tracking-widest mr-2 hidden sm:block">
            Recruitment
          </span>

          <TopBarBadge label="Interview Type" value={capitalize(interviewType)} />
          <TopBarBadge label="Industry" value={truncate(industry, 24)} />
          <TopBarBadge label="Level" value={truncate(level.split("(")[0].trim(), 20)} />

          {/* Elapsed time — ECHO wires the live clock */}
          <div className="flex flex-col items-start">
            <span className="text-edge/50 text-[10px] uppercase tracking-widest font-semibold leading-none mb-0.5">
              Elapsed
            </span>
            <div className="flex items-center gap-1 text-clean text-xs font-bold font-mono">
              <Clock size={11} className="text-signal" />
              {/* ECHO: session state (idle/recording/processing/feedback) */}
              <span className="tabular-nums">{formatElapsed(elapsed)}</span>
            </div>
          </div>
        </div>

        {/* Right: exit */}
        <button
          onClick={onExit}
          aria-label="Exit session"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-edge/20 text-edge hover:text-clean hover:border-edge/50 transition-colors text-xs font-semibold"
        >
          <X size={13} /> Exit
        </button>
      </header>

      {/* ================================================================
          MAIN AREA — two-column layout
          ================================================================ */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* ----------------------------------------------------------------
            LEFT COLUMN (40%) — Question display panel
            ---------------------------------------------------------------- */}
        <section
          className="
            w-full lg:w-[40%]
            flex flex-col
            border-b lg:border-b-0 lg:border-r border-edge/10
            p-5 lg:p-8
            bg-chamber/30
          "
          aria-label="Question panel"
        >
          {/* Question counter */}
          <div className="flex items-center justify-between mb-5">
            <span className="text-signal text-xs font-black uppercase tracking-widest">
              Question {currentIndex + 1} of {totalQuestions}
            </span>
            {answered.has(currentIndex) && (
              <span className="flex items-center gap-1 text-cleared text-xs font-semibold">
                <CheckCircle size={12} /> Answered
              </span>
            )}
          </div>

          {/* Question text */}
          <div className="flex-1">
            <div className="p-5 rounded-2xl bg-obsidian border border-edge/10 shadow-lg">
              <p className="text-clean text-xl font-bold leading-relaxed">
                {currentQuestion?.text ?? "Loading question…"}
              </p>
            </div>

            {/* GROVE: transition animation between questions */}

            {/* STAR method hint (collapsible) */}
            {currentQuestion?.starHint && currentQuestion.starHint.length > 0 && (
              <StarHint hints={currentQuestion.starHint} />
            )}
          </div>

          {/* Interviewer context chip */}
          <div className="mt-6 flex items-center gap-2 text-edge/50 text-xs">
            <span className="w-6 h-6 rounded-full bg-signal/20 flex items-center justify-center text-signal text-[10px] font-black">
              AI
            </span>
            <span>
              Tailored for <strong className="text-edge/80">{jobTitle}</strong>
            </span>
          </div>
        </section>

        {/* ----------------------------------------------------------------
            RIGHT COLUMN (60%) — Response area
            ---------------------------------------------------------------- */}
        <section
          className="
            w-full lg:w-[60%]
            flex flex-col
            p-5 lg:p-8
            gap-4
          "
          aria-label="Response area"
        >
          {/* Input mode toggle label */}
          <div className="flex items-center gap-3">
            <span className="text-edge/50 text-xs font-semibold uppercase tracking-widest">
              Your Response
            </span>

            {/* Mode indicators — Echo activates these */}
            <div className="flex items-center gap-2 ml-auto">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-edge/20 text-edge/60 text-xs">
                <FileText size={11} /> Text
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-signal/30 bg-signal/5 text-signal/80 text-xs">
                <Mic size={11} /> Voice
              </div>
            </div>
          </div>

          {/* ----------------------------------------------------------------
              ECHO PLACEHOLDER ZONES
              ---------------------------------------------------------------- */}

          {/* Voice input — Web Speech API */}
          {voice.isSupported ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-4 px-4 py-3 rounded-2xl border border-signal/20 bg-signal/5">
                {/* Mic toggle button */}
                <div className="relative flex-shrink-0">
                  {voice.isRecording && (
                    <div className="absolute inset-0 rounded-full bg-flag/20 animate-ping scale-150" />
                  )}
                  <button
                    onClick={() =>
                      voice.isRecording
                        ? voice.stop()
                        : voice.start(responseText)
                    }
                    className={`relative w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 ${
                      voice.isRecording
                        ? "bg-flag hover:bg-red-600"
                        : "bg-signal/80 hover:bg-signal"
                    }`}
                    aria-label={voice.isRecording ? "Stop recording" : "Start recording"}
                  >
                    {voice.isRecording ? (
                      <Square size={16} className="text-white" />
                    ) : (
                      <Mic size={16} className="text-white" />
                    )}
                  </button>
                </div>

                {/* Waveform */}
                <div className="flex-1">
                  <WaveformVisualizer
                    state={voice.isRecording ? "recording" : isProcessing ? "processing" : "idle"}
                    height={36}
                    barCount={16}
                  />
                </div>

                {/* Status label */}
                <span className="text-xs text-edge/60 flex-shrink-0">
                  {voice.isRecording ? "Recording…" : "Tap mic"}
                </span>
              </div>

              {/* Interim transcript preview */}
              {voice.interimText && (
                <p className="text-edge/50 text-xs italic px-1">
                  {voice.interimText}
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-edge/10 bg-chamber/30">
              <MicOff size={13} className="text-edge/40 flex-shrink-0" />
              <span className="text-edge/50 text-xs">
                Voice input not available in this browser — type your response below.
              </span>
            </div>
          )}

          {/* ECHO: voice transcript display goes here */}
          {/* Echo streams live transcript from speech-to-text into this region */}
          <div className="flex-1 relative">
            <textarea
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              placeholder="Type your response here, or use voice recording above…"
              className="
                w-full h-full min-h-[200px] lg:min-h-[280px]
                bg-chamber/50 border border-edge/10
                text-clean placeholder-edge/30
                rounded-2xl p-5
                text-sm leading-relaxed
                resize-none
                focus:outline-none focus:border-signal/40
                transition-colors
              "
              aria-label="Response text area"
            />

            {/* Word count */}
            <div
              className={[
                "absolute bottom-4 right-4 text-xs font-mono tabular-nums transition-colors",
                wordCount > 400
                  ? "text-alert"
                  : wordCount > 50
                  ? "text-signal/60"
                  : "text-edge/30",
              ].join(" ")}
            >
              {wordCount} words
            </div>
          </div>

          {/* Word count guidance */}
          <p className="text-edge/40 text-xs">
            Aim for <span className="text-signal/60 font-semibold">100–250 words</span> per
            answer. Specific, structured responses score higher.
          </p>
        </section>
      </main>

      {/* ================================================================
          FEEDBACK OVERLAY — shown after AI grades an answer
          User MUST click the button inside to proceed; bottom bar Next is disabled
          ================================================================ */}
      {feedback && !isProcessing && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg px-4">
          <div className="bg-chamber border border-signal/20 rounded-2xl p-4 shadow-2xl">
            <p className="text-signal text-xs font-black uppercase tracking-widest mb-2">
              AI Feedback
            </p>
            <p className="text-clean text-sm leading-relaxed mb-3">{feedback}</p>
            {scores && (
              <div className="grid grid-cols-4 gap-2 mb-4">
                {[
                  { label: "STAR", value: scores.star },
                  { label: "Clarity", value: scores.clarity },
                  { label: "Specificity", value: scores.specificity },
                  { label: "Relevance", value: scores.relevance },
                ].map((s) => (
                  <div key={s.label} className="text-center">
                    <div className="text-lg font-black text-clean">{s.value}</div>
                    <div className="text-edge/60 text-[10px] uppercase tracking-widest">
                      {s.label}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {/* The ONLY way to advance — bottom bar Next button is disabled while this is visible */}
            <button
              onClick={isLastQuestion ? onEndSession : (onNextQuestion ?? handleNext)}
              className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-signal hover:bg-depth text-white font-bold text-xs transition-all"
            >
              {isLastQuestion ? (
                <>View Results <ArrowRight size={13} /></>
              ) : (
                <>Next Question <ArrowRight size={13} /></>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          BOTTOM BAR — progress + navigation
          ================================================================ */}
      <footer className="flex items-center justify-between px-5 py-4 border-t border-edge/10 bg-chamber/60 backdrop-blur-sm sticky bottom-0 z-30 gap-4 flex-wrap">
        {/* Progress dots */}
        <ProgressDots total={totalQuestions} current={currentIndex} />

        {/* Action buttons */}
        <div className="flex items-center gap-3 ml-auto">
          {/* End session */}
          <button
            onClick={onEndSession}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-flag/30 text-flag/80 hover:bg-flag/10 hover:border-flag/60 text-xs font-semibold transition-all"
          >
            <StopCircle size={13} /> End Session
          </button>

          {/* Next question / Submit last — disabled while feedback overlay is visible */}
          <button
            onClick={handleNext}
            disabled={isProcessing || (!responseText.trim() && !answered.has(currentIndex)) || (!!feedback && !isProcessing)}
            className={[
              "flex items-center gap-1.5 px-5 py-2 rounded-full font-bold text-xs transition-all",
              (responseText.trim() || answered.has(currentIndex)) && !isProcessing && !feedback
                ? "bg-signal hover:bg-depth text-white"
                : "bg-chamber/50 text-edge/30 cursor-not-allowed border border-edge/10",
            ].join(" ")}
          >
            {isProcessing ? (
              <span className="animate-pulse">Processing…</span>
            ) : isLastQuestion ? (
              <>
                Submit <CheckCircle size={13} />
              </>
            ) : (
              <>
                Next Question <ArrowRight size={13} />
              </>
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatElapsed(s: number) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function truncate(s: string, max: number) {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}
