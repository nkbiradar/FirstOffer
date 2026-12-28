// Years-of-experience for a listing, read from its own text (eligibility,
// requirements, details, role, original post) and batch. Used when a listing
// is saved (lib/data/admin-opportunities.ts) and by the /opportunities
// "Experience" filter. The same rules were used once in SQL to fill in the
// listings that existed before this column (see supabase/schema.sql).
//
// Result: { min, max } in whole years. max = null means "min or more" (3+).
// Nothing found -> fresher (0–0) when the batch is a graduation year or the
// text says fresher; "Experienced" batch -> 1+; otherwise null (unknown,
// which the filter treats as fresher, since this is a fresher job board).

export type Experience = { min: number; max: number | null };

const YRS = String.raw`(?:years?|yrs?)`;
const NUM = String.raw`(\d{1,2}(?:\.\d)?)`;

function n(s: string): number {
  return Math.min(30, Math.floor(Number(s)));
}

export function parseExperience(text: string, batch: string[] = []): Experience | null {
  const t = text.replace(/\u2013|\u2014/g, "-").toLowerCase();

  // "0-2 years", "1 to 3 yrs", "2 - 5 years of experience"
  let m = t.match(new RegExp(`${NUM}\\s*(?:-|to)\\s*${NUM}\\s*\\+?\\s*${YRS}`));
  if (m) {
    const a = n(m[1]);
    const b = n(m[2]);
    if (b >= a) return { min: a, max: b };
  }
  // "3+ years", "minimum 2 years", "at least 1 year", "2 years or more"
  m =
    t.match(new RegExp(`${NUM}\\s*\\+\\s*${YRS}`)) ||
    t.match(new RegExp(`(?:minimum|min\\.?|at\\s*least)\\s*(?:of\\s*)?${NUM}\\s*${YRS}`)) ||
    t.match(new RegExp(`${NUM}\\s*${YRS}\\s*(?:or\\s*more|and\\s*above)`));
  if (m) return { min: n(m[1]), max: null };
  // "experience: 2 years", "2 years of experience", "2 yrs exp"
  m =
    t.match(new RegExp(`experience\\s*[:\\-]?\\s*${NUM}\\s*${YRS}`)) ||
    t.match(new RegExp(`${NUM}\\s*${YRS}\\s*(?:of\\s*)?(?:relevant\\s*|work\\s*|industry\\s*)?(?:experience|exp\\b)`));
  if (m) {
    const a = n(m[1]);
    return { min: a, max: a };
  }
  if (/\bfreshers?\b|\b0\s*(?:years?|yrs?)\b|no experience|entry[\s-]?level/.test(t)) return { min: 0, max: 0 };

  const b = batch.map((x) => x.toLowerCase());
  if (b.some((x) => /\b20[2-3]\d\b/.test(x))) return { min: 0, max: 0 };
  if (b.some((x) => x.includes("experienc"))) return { min: 1, max: null };
  return null;
}

/** Filter buckets shown on /opportunities (?exp=...). */
export const EXPERIENCE_BUCKETS = [
  { slug: "fresher", label: "Fresher", min: 0, max: 0 },
  { slug: "0-1", label: "0–1 yrs", min: 0, max: 1 },
  { slug: "1-3", label: "1–3 yrs", min: 1, max: 3 },
  { slug: "3-5", label: "3–5 yrs", min: 3, max: 5 },
  { slug: "5-plus", label: "5+ yrs", min: 5, max: 99 },
] as const;

export type ExperienceBucket = (typeof EXPERIENCE_BUCKETS)[number]["slug"];

export function getExperienceBucket(slug: string | undefined) {
  return EXPERIENCE_BUCKETS.find((b) => b.slug === slug);
}

/** "Fresher", "0–2 yrs", "3+ yrs" for badges. */
export function experienceLabel(min: number | null, max: number | null): string | null {
  if (min === null) return null;
  if (max === null) return `${min}+ yrs`;
  if (min === 0 && max === 0) return "Fresher";
  if (min === max) return `${min} yr${min === 1 ? "" : "s"}`;
  return `${min}–${max} yrs`;
}
