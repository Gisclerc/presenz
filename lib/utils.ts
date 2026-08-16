/**
 * utils.ts — Presenz shared utilities
 * JDV Labs / Echo — August 8, 2026
 */

/**
 * Escapes HTML special characters to prevent XSS attacks.
 * Apply to all user-generated content before rendering in raw HTML contexts.
 *
 * Note: React JSX text interpolation ({value}) already escapes HTML automatically.
 * Use this function for defense-in-depth, especially for transcript content
 * and any place where dangerouslySetInnerHTML might be used.
 */
export const escapeHtml = (str: string): string =>
  str.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)
  );

/**
 * Sanitize a string for safe display — trims whitespace and escapes HTML.
 * Returns empty string for null/undefined input.
 */
export const sanitize = (str: string | undefined | null): string => {
  if (!str) return '';
  return escapeHtml(str.trim());
};

/**
 * Truncate a string to maxLength characters, appending ellipsis if truncated.
 */
export const truncate = (str: string, maxLength: number): string => {
  if (!str || str.length <= maxLength) return str ?? '';
  return str.slice(0, maxLength) + '…';
};

/**
 * Clamp a number between min and max (inclusive).
 */
export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/**
 * Format a duration in seconds as "M:SS".
 */
export const formatDuration = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};
