// ─────────────────────────────────────────────────────────────────────────────
// useInterviewSession.ts — Echo / JDV Labs Sim Team
// Sprint 2 · 2026-08-01
//
// Interview Session State Machine — custom React hook
// Owns: all session state, API calls, conversation history, streaming
// Does NOT own: UI rendering (Sable), animations (Grove)
//
// State machine (all transitions hardcoded — no undefined states):
//
//   idle ──────────────────────► loading   (startSession called)
//   loading ───────────────────► question  (API success — got first question)
//   loading ───────────────────► error     (API failure)
//   question ──────────────────► processing (submitAnswer called)
//   processing ────────────────► feedback  (API response received)
//   feedback (not last) ───────► loading   (nextQuestion called)
//   loading ───────────────────► question  (API success — got next question)
//   feedback (last) ───────────► complete  (nextQuestion called)
//   any ───────────────────────► error     (unhandled exception)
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

export interface QuestionRecord {
  questionText: string;
  userAnswer: string;
  feedback: string | null;
  scores: { star: number; clarity: number; specificity: number; relevance: number } | null;
}

export interface AnswerScores {
  star: number;        // 0–10
  clarity: number;     // 0–10
  specificity: number; // 0–10
  relevance: number;   // 0–10
}

export interface UseInterviewSession {
  // State
  state: SessionState;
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
  endSession: () => void;
  setUserAnswer: (text: string) => void;
  addQuestionRecord: (record: QuestionRecord) => void;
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
  | { type: "FEEDBACK_RECEIVED"; feedback: string; scores: AnswerScores; conversationTurns: ConversationTurn[] }
  | { type: "NEXT_QUESTION" }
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
        ...state,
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

    // processing → feedback
    case "FEEDBACK_RECEIVED":
      return {
        ...state,
        sessionState: "feedback",
        feedback: action.feedback,
        scores: action.scores,
        conversationHistory: [
          ...state.conversationHistory,
          ...action.conversationTurns,
        ],
      };

    // feedback → loading (when more questions remain)
    case "NEXT_QUESTION":
      if (state.sessionState !== "feedback") return state;
      return {
        ...state,
        sessionState: "loading",
        error: null,
      };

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

/**
 * Reads a streaming response from /api/landit/interview.
 * Returns the full accumulated text when the stream closes.
 */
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
    // Handle Server-Sent Events format: "data: {...}\n\n"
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
          // Plain text chunk — not JSON SSE
          accumulated += data;
        }
      } else if (line.trim() && !line.startsWith(":")) {
        // Raw text streaming (non-SSE)
        accumulated += line;
      }
    }
  }

  return accumulated;
}

/**
 * Parse scores from AI feedback text.
 * Looks for JSON block or inline score markers.
 * Falls back to default scores if parsing fails.
 */
function parseScoresFromFeedback(text: string): { feedback: string; scores: AnswerScores } {
  // Try to extract JSON block: ```json { ... } ```
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/i);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1]);
      const scores: AnswerScores = {
        star: clamp(parsed.star ?? parsed.starScore ?? 7, 0, 10),
        clarity: clamp(parsed.clarity ?? parsed.clarityScore ?? 7, 0, 10),
        specificity: clamp(parsed.specificity ?? parsed.specificityScore ?? 7, 0, 10),
        relevance: clamp(parsed.relevance ?? parsed.relevanceScore ?? 7, 0, 10),
      };
      const feedback = text.replace(/```json[\s\S]*?```/i, "").trim();
      return { feedback, scores };
    } catch {
      // fall through
    }
  }

  // Try inline: "STAR: 8/10, Clarity: 7/10, ..."
  const starMatch = text.match(/STAR[:\s]+(\d+(?:\.\d+)?)/i);
  const clarityMatch = text.match(/Clarity[:\s]+(\d+(?:\.\d+)?)/i);
  const specificityMatch = text.match(/Specific(?:ity)?[:\s]+(\d+(?:\.\d+)?)/i);
  const relevanceMatch = text.match(/Relevan(?:ce|t)[:\s]+(\d+(?:\.\d+)?)/i);

  if (starMatch || clarityMatch || specificityMatch || relevanceMatch) {
    return {
      feedback: text,
      scores: {
        star: starMatch ? clamp(parseFloat(starMatch[1]), 0, 10) : 7,
        clarity: clarityMatch ? clamp(parseFloat(clarityMatch[1]), 0, 10) : 7,
        specificity: specificityMatch ? clamp(parseFloat(specificityMatch[1]), 0, 10) : 7,
        relevance: relevanceMatch ? clamp(parseFloat(relevanceMatch[1]), 0, 10) : 7,
      },
    };
  }

  // No scores in response — return defaults
  return {
    feedback: text,
    scores: { star: 7, clarity: 7, specificity: 7, relevance: 7 },
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useInterviewSession(): UseInterviewSession {
  const [state, dispatch] = useReducer(reducer, initialState);
  // Ref so async closures always see the latest state without stale closure issues
  const stateRef = useRef(state);
  stateRef.current = state;

  // ── startSession: idle → loading → question ──────────────────────────────
  const startSession = useCallback(async (config: InterviewConfig, intakeContext?: Record<string, unknown> | null) => {
    const totalQ = config.totalQuestions ?? 5;
    dispatch({ type: "START_LOADING", totalQuestions: totalQ });

    try {
      const response = await fetch("/api/landit/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          jobTitle: config.jobTitle,
          industry: config.industry,
          level: config.level,
          interviewType: config.interviewType,
          totalQuestions: totalQ,
          intakeContext: intakeContext ?? undefined, // Sprint R1: wire intake context for personalization
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "API error" }));
        throw new Error(err.error ?? `HTTP ${response.status}`);
      }

      const data = await response.json();

      dispatch({
        type: "SESSION_STARTED",
        sessionId: data.session_id ?? crypto.randomUUID(),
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

    try {
      const response = await fetch("/api/landit/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "evaluate",
          session_id: current.sessionId,
          questionNumber: current.currentQuestionNumber,
          question: current.currentQuestion,
          answer,
          conversationHistory: current.conversationHistory,
          jobTitle: current.sessionId, // passed via session context on server
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Evaluation failed" }));
        throw new Error(err.error ?? `HTTP ${response.status}`);
      }

      let rawFeedback: string;

      // Handle streaming vs JSON response
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("text/event-stream") || contentType.includes("text/plain")) {
        rawFeedback = await readStream(response);
      } else {
        const data = await response.json();
        rawFeedback = data.feedback ?? data.content ?? JSON.stringify(data);
      }

      const { feedback, scores } = parseScoresFromFeedback(rawFeedback);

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

    try {
      const response = await fetch("/api/landit/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "next_question",
          session_id: current.sessionId,
          questionNumber: current.currentQuestionNumber + 1,
          totalQuestions: current.totalQuestions,
          conversationHistory: current.conversationHistory,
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
    endSession,
    setUserAnswer,
    addQuestionRecord,
  };
}
