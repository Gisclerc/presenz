/**
 * Shared safe module & post-authentication redirect resolution.
 * Prevents open redirects by strictly allowing relative in-app paths only.
 */

export type SearchParamValue = string | string[] | undefined;

function firstParam(value: SearchParamValue): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * Maps module query parameters (both current and internal route slugs)
 * to their corresponding dashboard module route.
 */
export function resolveModuleDashboardPath(
  moduleParam: SearchParamValue
): string | null {
  const normalized = firstParam(moduleParam)?.trim().toLowerCase();
  if (!normalized) return null;

  switch (normalized) {
    case "landit":
    case "recruitment":
      return "/dashboard/recruitment";
    case "orate":
    case "development":
      return "/dashboard/development";
    case "learning":
    case "c3st":
      return "/dashboard/learning";
    default:
      return null;
  }
}

/**
 * Validates and normalizes a redirect_url query parameter.
 * Only allows relative paths starting with a single "/" (blocks "//",
 * protocol schemes, backslashes, control characters, and auth page loops).
 */
export function sanitizeRedirectUrl(rawUrl: SearchParamValue): string | null {
  const candidate = firstParam(rawUrl)?.trim();
  if (!candidate) return null;

  // Block ASCII control characters and backslashes (browsers normalize \/ to //)
  if (/[\u0000-\u001F\u007F\\]/.test(candidate)) {
    return null;
  }

  // Must start with a single "/" and never "//"
  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return null;
  }

  try {
    const parsed = new URL(candidate, "https://presenz.local");
    if (parsed.origin !== "https://presenz.local") {
      return null;
    }

    // Avoid redirect loops back to auth entry routes
    const lowerPath = parsed.pathname.toLowerCase();
    if (
      lowerPath === "/sign-in" ||
      lowerPath.startsWith("/sign-in/") ||
      lowerPath === "/sign-up" ||
      lowerPath.startsWith("/sign-up/")
    ) {
      return null;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

/**
 * Resolves the safe post-authentication destination from query params:
 * 1. Explicit module slug (?module=landit|recruitment|orate|development|learning|c3st)
 * 2. Validated relative ?redirect_url=...
 * 3. Fallback (defaults to "/dashboard")
 */
export function resolvePostAuthDestination(params: {
  module?: SearchParamValue;
  redirect_url?: SearchParamValue;
  fallback?: string;
}): string {
  const modulePath = resolveModuleDashboardPath(params.module);
  if (modulePath) return modulePath;

  const safeRedirect = sanitizeRedirectUrl(params.redirect_url);
  if (safeRedirect) return safeRedirect;

  return params.fallback ?? "/dashboard";
}
