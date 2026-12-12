// ─────────────────────────────────────────────────────────────────────────────
// lib/gemini.ts — Shared Google Gemini REST client for Presenz
// Replaces @anthropic-ai/sdk across all AI route handlers.
// ─────────────────────────────────────────────────────────────────────────────

export interface GeminiInlineData {
  mimeType: string;
  data: string; // base64-encoded payload
}

export interface GeminiMessage {
  role: "user" | "assistant";
  content: string;
  inlineData?: GeminiInlineData[];
}

export interface GenerateGeminiOptions {
  system?: string;
  messages: GeminiMessage[];
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown>;
  timeoutMs?: number;
  signal?: AbortSignal;
  model?: string;
}

interface GeminiResponsePart {
  text?: string;
  thought?: boolean;
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiResponsePart[];
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

/**
 * Case-insensitive lookup for the Google Gemini API key.
 * Checks GEMINI_API_KEY, Gemini_API_Key, GOOGLE_API_KEY, and any case variant.
 */
export function getGeminiApiKey(): string {
  const directCandidates = [
    process.env.GEMINI_API_KEY,
    process.env.Gemini_API_Key,
    process.env.GOOGLE_API_KEY,
  ];

  for (const candidate of directCandidates) {
    const trimmed = candidate?.trim();
    if (trimmed && trimmed !== "[SENSITIVE]") {
      return trimmed;
    }
  }

  for (const [key, value] of Object.entries(process.env)) {
    const lower = key.toLowerCase();
    if (lower === "gemini_api_key" || lower === "google_api_key") {
      const trimmed = value?.trim();
      if (trimmed && trimmed !== "[SENSITIVE]") {
        return trimmed;
      }
    }
  }

  return "";
}

export function isGeminiConfigured(): boolean {
  return Boolean(getGeminiApiKey());
}

export function getGeminiModel(): string {
  const direct = process.env.GEMINI_MODEL?.trim();
  if (direct) return direct;

  for (const [key, value] of Object.entries(process.env)) {
    if (key.toLowerCase() === "gemini_model" && value?.trim()) {
      return value.trim();
    }
  }

  return DEFAULT_GEMINI_MODEL;
}

/**
 * Generates text (or structured JSON) from the Google Gemini REST API.
 * Automatically filters Gemini 2.5 thinking parts and allocates output-token headroom.
 */
export async function generateGeminiText(options: GenerateGeminiOptions): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("AI service not configured");
  }

  const model = options.model || getGeminiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  // Convert messages to Gemini format and merge consecutive same-role turns
  type GeminiContentPart = { text: string } | { inlineData: GeminiInlineData };
  const contents: Array<{ role: "user" | "model"; parts: GeminiContentPart[] }> = [];
  for (const msg of options.messages) {
    const role: "user" | "model" = msg.role === "assistant" ? "model" : "user";
    const msgParts: GeminiContentPart[] = [];
    if (msg.inlineData && msg.inlineData.length > 0) {
      for (const item of msg.inlineData) {
        msgParts.push({ inlineData: item });
      }
    }
    if (msg.content || msgParts.length === 0) {
      msgParts.push({ text: msg.content ?? "" });
    }
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push(...msgParts);
    } else {
      contents.push({ role, parts: msgParts });
    }
  }

  if (contents.length === 0) {
    throw new Error("At least one message is required");
  }

  // Gemini 2.5 models share maxOutputTokens with internal thinking tokens;
  // allocate generous headroom so JSON/text outputs never truncate mid-response.
  const requestedTokens = options.maxTokens ?? 1024;
  const maxOutputTokens = Math.min(Math.max(requestedTokens * 3, 4096), 16384);

  const generationConfig: Record<string, unknown> = {
    maxOutputTokens,
  };

  if (typeof options.temperature === "number") {
    generationConfig.temperature = options.temperature;
  }

  if (options.jsonMode || options.responseSchema) {
    generationConfig.responseMimeType = "application/json";
  }

  if (options.responseSchema) {
    generationConfig.responseSchema = options.responseSchema;
  }

  const requestBody: Record<string, unknown> = {
    contents,
    generationConfig,
  };

  if (options.system && options.system.trim()) {
    requestBody.systemInstruction = {
      parts: [{ text: options.system }],
    };
  }

  // Timeout + external AbortSignal coordination
  const controller = new AbortController();
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  if (options.timeoutMs && options.timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs);
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    const rawBody = await res.text();
    let data: GeminiGenerateResponse | null = null;
    try {
      data = JSON.parse(rawBody) as GeminiGenerateResponse;
    } catch {
      // handled below if !res.ok
    }

    if (!res.ok) {
      const apiMsg = data?.error?.message || rawBody.slice(0, 300) || `HTTP ${res.status}`;
      throw new Error(`Gemini API error (${res.status}): ${apiMsg}`);
    }

    const parts = data?.candidates?.[0]?.content?.parts ?? [];
    // Filter out Gemini 2.5 thought parts so only final output text is returned
    const outputParts = parts.filter(
      (part) => !part.thought && typeof part.text === "string"
    );
    const text = outputParts.map((part) => part.text as string).join("").trim();

    if (!text) {
      const finishReason = data?.candidates?.[0]?.finishReason;
      throw new Error(
        `Gemini returned an empty response${finishReason ? ` (finishReason: ${finishReason})` : ""}`
      );
    }

    return text;
  } catch (err: unknown) {
    if (timedOut || (err instanceof Error && err.name === "AbortError")) {
      const abortErr = new Error(
        timedOut
          ? `Gemini request timed out after ${options.timeoutMs}ms`
          : "Gemini request was aborted"
      );
      abortErr.name = "AbortError";
      throw abortErr;
    }
    throw err;
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

/**
 * Safely parses JSON returned by Gemini, stripping markdown fences and
 * recovering from minor wrapper text or trailing commas.
 */
export function parseGeminiJson<T = Record<string, unknown>>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Extract first outermost JSON object or array
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    const firstBracket = cleaned.indexOf("[");
    const lastBracket = cleaned.lastIndexOf("]");

    let candidate = cleaned;
    if (
      firstBrace !== -1 &&
      lastBrace > firstBrace &&
      (firstBracket === -1 || firstBrace < firstBracket)
    ) {
      candidate = cleaned.slice(firstBrace, lastBrace + 1);
    } else if (firstBracket !== -1 && lastBracket > firstBracket) {
      candidate = cleaned.slice(firstBracket, lastBracket + 1);
    }

    try {
      return JSON.parse(candidate) as T;
    } catch {
      const withoutTrailingCommas = candidate.replace(/,\s*([}\]])/g, "$1");
      return JSON.parse(withoutTrailingCommas) as T;
    }
  }
}
