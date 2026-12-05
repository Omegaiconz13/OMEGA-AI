export function initialSessionTitle(prompt: string, filenames: string[] = [], fallback = "New conversation"): string {
  const source = prompt.trim() || filenames.join(", ").trim();
  if (source.length < 4) return fallback;
  const normalized = source.replace(/\s+/g, " ");
  return normalized.length > 40 ? `${normalized.slice(0, 39).trimEnd()}…` : normalized;
}
