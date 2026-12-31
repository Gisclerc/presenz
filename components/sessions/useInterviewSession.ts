// ─────────────────────────────────────────────────────────────────────────────
// useInterviewSession.ts — Echo / JDV Labs Sim Team
// Sprint 2 · 2026-08-01
// Updated: consume server data.scores directly, populate questionRecords,
//          preserve role/intake context across all turns, persist sessions to DB
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useReducer, useRef } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

export type SessionState =
  | "idle"        // Before session starts
  | "loading"     // API call in flight
  | "question"    // Displaying question, awaiting user response
  | "recording"   // User is speaking (mic mode) — mic layer sets this
  | "processing"  // User submitted, AI evaluating
  | "feedback"    // Showing AI feedback on last answer
  | "complete"    // All questions answered
  | "error";      // Something went wrong

export interface InterviewConfig {
  jobTitle: string;
  industry: string;
  level: string;
  interviewType: "behavioral" | "technical" | "situational";
  totalQuestions?: number;
}

export interface AnswerScores {
  star: number;        // 0–10
  clarity: number;     // 0–10
  specificity: number; // 0–10
  relevance: number;   // 0–10
}

export interface QuestionRecord {
  questionText: string;
  userAnswer: string;
  feedback: string | null;
  scores: AnswerScores | null;
}

export interface UseInterviewSession {
  // State
  state: SessionState;
  sessionId: string | null;
  currentQuestion: string;
  currentQuestionNumber: number;  // 1-based
  totalQuestions: number;
  userAnswer: string;
  feedback: string;
  scores: AnswerScores | null;
  sessionComplete: boolean;
  error: string | null;
  questionRecords: QuestionRecord[];
  // Actions
  startSession: (config: InterviewConfig, intakeContext?: Record<string, unknown> | null) => Promise<void>;
  submitAnswer: (answer: string) => Promise<void>;
  nextQuestion: () => void;
  retryQuestion: () => void;
  endSession: () => void;
  setUserAnswer: (text: string) => void;
  addQuestionRecord: (record: QuestionRecord) => void;
  saveSessionProgress: (durationSeconds: number, status?: "completed" | "abandoned") => Promise<void>;
}

// ─── Conversation history (for multi-turn context) ───────────────────────────

interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

// ─── Internal state shape ─────────────────────────────────────────────────────

interface SessionInternalState {
  sessionState: SessionState;
  sessionId: string | null;
  currentQuestion: string;
  currentQuestionNumber: number;   // 1-based
  totalQuestions: number;
  userAnswer: string;
  feedback: string;
  scores: AnswerScores | null;
  error: string | null;
  conversationHistory: ConversationTurn[];
  questionRecords: QuestionRecord[];
}

const initialState: SessionInternalState = {
  sessionState: "idle",
  sessionId: null,
  currentQuestion: "",
  currentQuestionNumber: 0,
  totalQuestions: 5,
  userAnswer: "",
  feedback: "",
  scores: null,
  error: null,
  conversationHistory: [],
  questionRecords: [],
};

// ─── Reducer — all transitions explicit ───────────────────────────────────────

type SessionAction =
  | { type: "START_LOADING"; totalQuestions: number }
  | { type: "SESSION_STARTED"; sessionId: string; question: string; totalQuestions: number }
  | { type: "QUESTION_LOADED"; question: string }
  | { type: "SET_USER_ANSWER"; answer: string }
  | { type: "SUBMIT_ANSWER"; answer: string }
  | {
      type: "FEEDBACK_RECEIVED";
      feedback: string;
      scores: AnswerScores | null;
      conversationTurns: ConversationTurn[];
    }
  | { type: "NEXT_QUESTION" }
  | { type: "RETRY_QUESTION" }
  | { type: "SESSION_COMPLETE" }
  | { type: "SET_ERROR"; error: string }
  | { type: "END_SESSION" }
  | { type: "SET_RECORDING" }
  | { type: "STOP_RECORDING" }
  | { type: "ADD_QUESTION_RECORD"; record: QuestionRecord };

function reducer(state: SessionInternalState, action: SessionAction): SessionInternalState {
  switch (action.type) {
    // idle → loading
    case "START_LOADING":
      return {
        ...initialState,
        sessionState: "loading",
        totalQuestions: action.totalQuestions,
        error: null,
      };

    // loading → question (first question)
    case "SESSION_STARTED":
      return {
        ...state,
        sessionState: "question",
        sessionId: action.sessionId,
        currentQuestion: action.question,
        currentQuestionNumber: 1,
        totalQuestions: action.totalQuestions,
        userAnswer: "",
        feedback: "",
        scores: null,
        questionRecords: [],
        conversationHistory: [
          { role: "assistant", content: action.question },
        ],
      };

    // loading → question (subsequent questions)
    case "QUESTION_LOADED":
      return {
        ...state,
        sessionState: "question",
        currentQuestion: action.question,
        currentQuestionNumber: state.currentQuestionNumber + 1,
        userAnswer: "",
        feedback: "",
        scores: null,
        conversationHistory: [
          ...state.conversationHistory,
          { role: "assistant", content: action.question },
        ],
      };

    // question → recording (mic interaction layer)
    case "SET_RECORDING":
      return state.sessionState === "question"
        ? { ...state, sessionState: "recording" }
        : state;

    // recording → question (mic stopped but not submitted)
    case "STOP_RECORDING":
      return state.sessionState === "recording"
        ? { ...state, sessionState: "question" }
        : state;

    // question | recording → processing
    case "SUBMIT_ANSWER":
      if (state.sessionState !== "question" && state.sessionState !== "recording") {
        return state; // guard — no undefined transition
      }
      return {
        ...state,
        sessionState: "processing",
        userAnswer: action.answer,
        conversationHistory: [
          ...state.conversationHistory,
          { role: "user", content: action.answer },
        ],
      };

    // Update answer text (stays in question/recording state)
    case "SET_USER_ANSWER":
      return { ...state, userAnswer: action.answer };

    // processing → feedback (records completed Q&A turn automatically)
    case "FEEDBACK_RECEIVED": {
      const record: QuestionRecord = {
        questionText: state.currentQuestion,
        userAnswer: state.userAnswer,
        feedback: action.feedback,
        scores: action.scores,
      };
      return {
        ...state,
        sessionState: "feedback",
        feedback: action.feedback,
        scores: action.scores,
        questionRecords: [...state.questionRecords, record],
        conversationHistory: [
          ...state.conversationHistory,
          ...action.conversationTurns,
        ],
      };
    }

    // feedback → loading (when more questions remain)
    case "NEXT_QUESTION":
      if (state.sessionState !== "feedback") return state;
      return {
        ...state,
        sessionState: "loading",
        error: null,
      };

    // feedback → question (retry/re-record same question)
    case "RETRY_QUESTION": {
      if (state.sessionState !== "feedback") return state;
      const nextRecords = state.questionRecords.slice(0, -1);
      const nextHistory = [...state.conversationHistory];
      if (
        nextHistory.length > 0 &&
        nextHistory[nextHistory.length - 1].role === "assistant"
      ) {
        nextHistory.pop();
      }
      if (
        nextHistory.length > 0 &&
        nextHistory[nextHistory.length - 1].role === "user"
      ) {
        nextHistory.pop();
      }
      return {
        ...state,
        sessionState: "question",
        userAnswer: "",
        feedback: "",
        scores: null,
        error: null,
        questionRecords: nextRecords,
        conversationHistory: nextHistory,
      };
    }

    // feedback → complete (when all questions answered)
    case "SESSION_COMPLETE":
      return {
        ...state,
        sessionState: "complete",
      };

    // any → error
    case "SET_ERROR":
      return {
        ...state,
        sessionState: "error",
        error: action.error,
      };

    // any → idle (reset)
    case "END_SESSION":
      return { ...initialState };

    // Append a completed Q&A record
    case "ADD_QUESTION_RECORD":
      return {
        ...state,
        questionRecords: [...state.questionRecords, action.record],
      };

    default:
      return state;
  }
}

// ─── API helpers ──────────────────────────────────────────────────────────────

async function readStream(response: Response): Promise<string> {
  if (!response.body) {
    const json = await response.json();
    return JSON.stringify(json);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let accumulated = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n");
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        const data = line.slice(6).trim();
        if (data === "[DONE]") continue;
        try {
          const parsed = JSON.parse(data);
          if (parsed.text) accumulated += parsed.text;
          else if (parsed.content) accumulated += parsed.content;
        } catch {
          accumulated += data;
        }
      } else if (line.trim() && !line.startsWith(":")) {
        accumulated += line;
      }
    }
  }

  return accumulated;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function parseScoreNum(value: unknown): number | null {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  return clamp(Math.round(num), 0, 10);
}

function validateScoresObject(raw: unknown): AnswerScores | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const star = parseScoreNum(obj.star ?? obj.starScore ?? obj.structure);
  const clarity = parseScoreNum(obj.clarity ?? obj.clarityScore);
  const specificity = parseScoreNum(obj.specificity ?? obj.specificityScore);
  const relevance = parseScoreNum(obj.relevance ?? obj.relevanceScore);
  if (star === null || clarity === null || specificity === null || relevance === null) {
    return null;
  }
  return { star, clarity, specificity, relevance };
}

/**
 * Fallback parser only used if the API did not return a structured `scores` object.
 * Returns `scores: null` rather than fabricating fake 7/7/7/7 scores if none exist.
 */
function parseScoresFromFeedback(text: string): { feedback: string; scores: AnswerScores | null } {
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (jsonMatch) {
    try {
      const validated = validateScoresObject(JSON.parse(jsonMatch[1]));
      if (validated) {
        const feedback = text.replace(/```(?:json)?\s*[\s\S]*?\s*```/gi, "").trim();
        return { feedback, scores: validated };
      }
    } catch {
      // fall through
    }
  }

  const starMatch = text.match(/STAR[:\s]+(\d+(?:\.\d+)?)/i);
  const clarityMatch = text.match(/Clarity[:\s]+(\d+(?:\.\d+)?)/i);
  const specificityMatch = text.match(/Specific(?:ity)?[:\s]+(\d+(?:\.\d+)?)/i);
  const relevanceMatch = text.match(/Relevan(?:ce|t)[:\s]+(\d+(?:\.\d+)?)/i);

  if (starMatch && clarityMatch && specificityMatch && relevanceMatch) {
    const validated = validateScoresObject({
      star: parseFloat(starMatch[1]),
      clarity: parseFloat(clarityMatch[1]),
      specificity: parseFloat(specificityMatch[1]),
      relevance: parseFloat(relevanceMatch[1]),
    });
    if (validated) {
      return { feedback: text, scores: validated };
    }
  }

  return { feedback: text, scores: null };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useInterviewSession(): UseInterviewSession {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Preserve interview config and intakeContext across evaluate & next_question turns
  const configRef = useRef<InterviewConfig | null>(null);
  const intakeContextRef = useRef<Record<string, unknown> | null>(null);

  // ── startSession: idle → loading → question ──────────────────────────────
  const startSession = useCallback(async (config: InterviewConfig, intakeContext?: Record<string, unknown> | null) => {
    const totalQ = config.totalQuestions ?? 5;
    configRef.current = config;
    intakeContextRef.current = intakeContext ?? null;
    dispatch({ type: "START_LOADING", totalQuestions: totalQ });

    try {
      // 1. Ask AI for first question (also checks free-tier quota)
      const response = await fetch("/api/recruitment/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          jobTitle: config.jobTitle,
          industry: config.industry,
          level: config.level,
          interviewType: config.interviewType,
          totalQuestions: totalQ,
          intakeContext: intakeContext ?? undefined,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "API error" }));
        throw new Error(err.error ?? `HTTP ${response.status}`);
      }

      const data = await response.json();

      // 2. Create persistent DB session record (non-fatal)
      let persistentSessionId: string = data.session_id ?? crypto.randomUUID();
      try {
        const sessRes = await fetch("/api/recruitment/interview/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobTitle: config.jobTitle,
            industry: config.industry,
            role: config.level,
            sessionType: config.interviewType,
          }),
        });
        if (sessRes.ok) {
          const sessData = await sessRes.json();
          if (sessData.sessionId) persistentSessionId = sessData.sessionId;
        }
      } catch {
        // Non-fatal: continue with client/API session id
      }

      dispatch({
        type: "SESSION_STARTED",
        sessionId: persistentSessionId,
        question: data.question ?? "Tell me about yourself and your background.",
        totalQuestions: data.totalQuestions ?? totalQ,
      });
    } catch (err) {
      dispatch({
        type: "SET_ERROR",
        error: err instanceof Error ? err.message : "Failed to start session",
      });
    }
  }, []);

  // ── submitAnswer: question → processing → feedback ───────────────────────
  const submitAnswer = useCallback(async (answer: string) => {
    const current = stateRef.current;
    if (
      current.sessionState !== "question" &&
      current.sessionState !== "recording"
    ) return;

    dispatch({ type: "SUBMIT_ANSWER", answer });

    const activeConfig = configRef.current;

    try {
      const response = await fetch("/api/recruitment/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "evaluate",
          session_id: current.sessionId,
          questionNumber: current.currentQuestionNumber,
          question: current.currentQuestion,
          answer,
          conversationHistory: current.conversationHistory,
          jobTitle: activeConfig?.jobTitle,
          industry: activeConfig?.industry,
          level: activeConfig?.level,
          interviewType: activeConfig?.interviewType,
          intakeContext: intakeContextRef.current ?? undefined,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Evaluation failed" }));
        throw new Error(err.error ?? `HTTP ${response.status}`);
      }

      let feedback: string;
      let scores: AnswerScores | null;

      // Handle streaming vs JSON response
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("text/event-stream") || contentType.includes("text/plain")) {
        const rawFeedback = await readStream(response);
        const parsed = parseScoresFromFeedback(rawFeedback);
        feedback = parsed.feedback;
        scores = parsed.scores;
      } else {
        const data = await response.json();
        const serverScores = validateScoresObject(data.scores);
        const rawFeedback = data.feedback ?? data.content ?? "";

        if (serverScores) {
          feedback = String(rawFeedback).trim();
          scores = serverScores;
        } else {
          const parsed = parseScoresFromFeedback(String(rawFeedback));
          feedback = parsed.feedback;
          scores = parsed.scores;
        }
      }

      dispatch({
        type: "FEEDBACK_RECEIVED",
        feedback,
        scores,
        conversationTurns: [
          { role: "assistant", content: feedback },
        ],
      });
    } catch (err) {
      dispatch({
        type: "SET_ERROR",
        error: err instanceof Error ? err.message : "Evaluation failed",
      });
    }
  }, []);

  // ── nextQuestion: feedback → loading → question (or → complete) ──────────
  const nextQuestion = useCallback(async () => {
    const current = stateRef.current;
    if (current.sessionState !== "feedback") return;

    const isLastQuestion = current.currentQuestionNumber >= current.totalQuestions;

    if (isLastQuestion) {
      dispatch({ type: "SESSION_COMPLETE" });
      return;
    }

    // feedback → loading
    dispatch({ type: "NEXT_QUESTION" });

    const activeConfig = configRef.current;

    try {
      const response = await fetch("/api/recruitment/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "next_question",
          session_id: current.sessionId,
          questionNumber: current.currentQuestionNumber + 1,
          totalQuestions: current.totalQuestions,
          conversationHistory: current.conversationHistory,
          jobTitle: activeConfig?.jobTitle,
          industry: activeConfig?.industry,
          level: activeConfig?.level,
          interviewType: activeConfig?.interviewType,
          intakeContext: intakeContextRef.current ?? undefined,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Failed to load question" }));
        throw new Error(err.error ?? `HTTP ${response.status}`);
      }

      const data = await response.json();
      dispatch({
        type: "QUESTION_LOADED",
        question: data.question ?? `Question ${current.currentQuestionNumber + 1}`,
      });
    } catch (err) {
      dispatch({
        type: "SET_ERROR",
        error: err instanceof Error ? err.message : "Failed to load next question",
      });
    }
  }, []);

  // ── saveSessionProgress: persist completed/early-ended session to DB ─────
  const saveSessionProgress = useCallback(
    async (durationSeconds: number, status: "completed" | "abandoned" = "completed") => {
      const current = stateRef.current;
      if (!current.sessionId || current.questionRecords.length === 0) return;

      const scored = current.questionRecords.filter((r) => r.scores !== null);
      const overallScore =
        scored.length > 0
          ? Math.round(
              (scored.reduce(
                (sum, r) =>
                  sum +
                  ((r.scores!.star +
                    r.scores!.clarity +
                    r.scores!.specificity +
                    r.scores!.relevance) /
                    4) *
                    10,
                0
              ) /
                scored.length) *
                100
            ) / 100
          : null;

      const subscores =
        scored.length > 0
          ? {
              star: Math.round((scored.reduce((s, r) => s + r.scores!.star, 0) / scored.length) * 10) / 10,
              clarity: Math.round((scored.reduce((s, r) => s + r.scores!.clarity, 0) / scored.length) * 10) / 10,
              specificity: Math.round((scored.reduce((s, r) => s + r.scores!.specificity, 0) / scored.length) * 10) / 10,
              relevance: Math.round((scored.reduce((s, r) => s + r.scores!.relevance, 0) / scored.length) * 10) / 10,
            }
          : null;

      try {
        await fetch("/api/recruitment/interview/session", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: current.sessionId,
            status,
            durationSeconds,
            overallScore,
            subscores,
            records: current.questionRecords,
            conversationHistory: current.conversationHistory,
          }),
        });
      } catch {
        // Non-fatal: results page still reads from sessionStorage
      }
    },
    []
  );

  // ── retryQuestion: feedback → question (re-record same question) ─────────
  const retryQuestion = useCallback(() => {
    dispatch({ type: "RETRY_QUESTION" });
  }, []);

  // ── endSession: any → idle ────────────────────────────────────────────────
  const endSession = useCallback(() => {
    dispatch({ type: "END_SESSION" });
  }, []);

  // ── setUserAnswer: update answer text in question/recording state ─────────
  const setUserAnswer = useCallback((text: string) => {
    dispatch({ type: "SET_USER_ANSWER", answer: text });
  }, []);

  // ── addQuestionRecord: append a completed Q&A record ─────────────────────
  const addQuestionRecord = useCallback((record: QuestionRecord) => {
    dispatch({ type: "ADD_QUESTION_RECORD", record });
  }, []);

  // ─── Exposed interface ────────────────────────────────────────────────────
  return {
    state: state.sessionState,
    sessionId: state.sessionId,
    currentQuestion: state.currentQuestion,
    currentQuestionNumber: state.currentQuestionNumber,
    totalQuestions: state.totalQuestions,
    userAnswer: state.userAnswer,
    feedback: state.feedback,
    scores: state.scores,
    sessionComplete: state.sessionState === "complete",
    error: state.error,
    questionRecords: state.questionRecords,
    startSession,
    submitAnswer,
    nextQuestion,
    retryQuestion,
    endSession,
    setUserAnswer,
    addQuestionRecord,
    saveSessionProgress,
  };
}
