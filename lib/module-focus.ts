/**
 * Shared Single-Module Focus state resolution and cross-component client sync.
 * Works safely in both Server Components and Client Components.
 */

export type ModuleId = "recruitment" | "development" | "learning";

export const ALL_MODULE_IDS: ModuleId[] = ["recruitment", "development", "learning"];

export const MODULE_FOCUS_COOKIE = "presenz_focus_module";

export const MODULE_FOCUS_EVENT = "presenz:focus-changed";

export const MODULE_DISPLAY_NAMES: Record<ModuleId, string> = {
  recruitment: "Recruitment",
  development: "Development",
  learning: "Learning",
};

export const GOAL_TO_FOCUS_MODULE: Record<string, ModuleId | null> = {
  get_hired: "recruitment",
  academic_entrance: "recruitment",
  improve_speaking: "development",
  perform_under_pressure: "learning",
  all_three: null,
};

export interface ModuleFocusState {
  isAllThree: boolean;
  focusedModule: ModuleId | null;
  activeSet: ModuleId[];
}

export interface ModuleFocusEventDetail {
  userId: string;
  moduleId: ModuleId | null;
}

export function isModuleId(v: unknown): v is ModuleId {
  return v === "recruitment" || v === "development" || v === "learning";
}

/**
 * Parses a focus cookie scoped to a specific userId (`${userId}:${moduleId}`).
 * Prevents focus leakage when switching accounts in the same browser.
 */
export function parseFocusCookie(
  rawCookie: string | undefined,
  userId: string | null
): ModuleId | null {
  if (!rawCookie || !userId) return null;

  let decoded = rawCookie;
  try {
    decoded = decodeURIComponent(rawCookie);
  } catch {
    decoded = rawCookie;
  }

  const sepIdx = decoded.lastIndexOf(":");
  if (sepIdx <= 0) return null;

  const cookieUserId = decoded.slice(0, sepIdx);
  const candidateModule = decoded.slice(sepIdx + 1);

  if (cookieUserId !== userId || !isModuleId(candidateModule)) {
    return null;
  }

  return candidateModule;
}

/**
 * Deterministically resolves which module is currently focused (or whether
 * an All-Three user still needs to pick their starting module).
 */
export function resolveModuleFocusState(params: {
  activeModules?: string[] | null;
  primaryGoal?: string | null;
  cookieFocus?: ModuleId | null;
}): ModuleFocusState {
  const { activeModules, primaryGoal, cookieFocus } = params;

  const validActive = Array.from(
    new Set((activeModules ?? []).filter(isModuleId))
  );

  // Explicit single-module profile (e.g., ["recruitment"] or switched focus)
  if (validActive.length === 1) {
    return {
      isAllThree: false,
      focusedModule: validActive[0],
      activeSet: validActive,
    };
  }

  // Single-goal fallback when profile still holds empty or default 3-module array
  const goalFocus =
    primaryGoal && primaryGoal !== "all_three"
      ? GOAL_TO_FOCUS_MODULE[primaryGoal] ?? null
      : null;

  if (goalFocus && (validActive.length === 0 || validActive.length === 3)) {
    return {
      isAllThree: false,
      focusedModule: goalFocus,
      activeSet: [goalFocus],
    };
  }

  // Multi-module / All-Three flow: cookie determines active focus, or null until first pick
  const activeSet =
    validActive.length > 0 ? validActive : [...ALL_MODULE_IDS];
  const focusedModule =
    cookieFocus && activeSet.includes(cookieFocus) ? cookieFocus : null;

  return {
    isAllThree: true,
    focusedModule,
    activeSet,
  };
}

/**
 * Client-side helper to persist the focused module in a user-scoped cookie,
 * mirror it in localStorage, and notify mounted dashboard components immediately.
 */
export function persistClientFocusModule(
  userId: string,
  moduleId: ModuleId | null
): void {
  if (typeof window === "undefined" || !userId) return;

  if (typeof document !== "undefined") {
    if (moduleId) {
      const value = encodeURIComponent(`${userId}:${moduleId}`);
      document.cookie = `${MODULE_FOCUS_COOKIE}=${value}; path=/; max-age=2592000; SameSite=Lax`;
    } else {
      document.cookie = `${MODULE_FOCUS_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
    }
  }

  try {
    const storageKey = `${MODULE_FOCUS_COOKIE}_${userId}`;
    if (moduleId) {
      window.localStorage.setItem(storageKey, moduleId);
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }

  window.dispatchEvent(
    new CustomEvent<ModuleFocusEventDetail>(MODULE_FOCUS_EVENT, {
      detail: { userId, moduleId },
    })
  );
}
