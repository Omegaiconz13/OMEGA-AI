/**
 * First-touch campaign capture for the public site.
 *
 * There is no analytics SDK here: the values are kept in sessionStorage so a
 * contact request can carry the campaign that brought the visitor in. Nothing
 * is sent anywhere until the visitor prepares a support message.
 */

export type UtmParams = {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
};

const STORAGE_KEY = "omega.utm.v1";

const PARAM_KEYS = [
  ["utm_source", "source"],
  ["utm_medium", "medium"],
  ["utm_campaign", "campaign"],
  ["utm_term", "term"],
  ["utm_content", "content"],
] as const;

function read(): UtmParams | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as UtmParams;
  } catch {
    return null;
  }
}

function clean(value: string): string {
  return value.trim().slice(0, 200);
}

/** Read any campaign on the current URL, merge it into the session, and return the result. */
export function captureUtm(): UtmParams | null {
  if (typeof window === "undefined") return null;
  try {
    const query = new URLSearchParams(window.location.search);
    const found: UtmParams = {};
    for (const [param, key] of PARAM_KEYS) {
      const value = query.get(param);
      if (value) found[key] = clean(value);
    }
    if (Object.keys(found).length > 0) {
      const merged = { ...read(), ...found };
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
    return read();
  } catch {
    return read();
  }
}

export function getUtm(): UtmParams | null {
  return read();
}

/** A compact line for a support request, or null when there is no campaign. */
export function formatUtmDetails(): string | null {
  const utm = getUtm();
  if (!utm) return null;
  const parts = [
    utm.source ? `source=${utm.source}` : null,
    utm.medium ? `medium=${utm.medium}` : null,
    utm.campaign ? `campaign=${utm.campaign}` : null,
    utm.term ? `term=${utm.term}` : null,
    utm.content ? `content=${utm.content}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? `Campaign: ${parts.join(" · ")}` : null;
}
