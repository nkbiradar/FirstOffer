import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Opportunity, OpportunityType, WorkMode } from "@/types/supabase";
import { categorizeRole, ROLE_CATEGORIES } from "@/lib/roles";
import { getExperienceBucket } from "@/lib/experience";

export type OpportunityCompanySummary = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  website: string | null;
};

export type OpportunityWithCompany = Opportunity & {
  company: OpportunityCompanySummary | null;
};

export type ListOpportunitiesOptions = {
  query?: string;
  type?: OpportunityType;
  page?: number;
  pageSize?: number;
  // Additional listing filters (Discovery & SEO enhancement) — all optional
  // and additive; omitting them preserves the exact previous behavior.
  workMode?: WorkMode;
  batch?: string;
  location?: string;
  /** Match ANY of these location terms (city pages: "Bangalore" + "Bengaluru"). */
  locations?: string[];
  /** Role category slug from lib/roles.ts (e.g. "software", "data"). */
  roleCategory?: string;
  /** Match ANY of these role categories (keyword landing pages, e.g. "IT jobs"). */
  roleCategories?: string[];
  /** Only openings from this company (company landing pages). */
  companyId?: string;
  /** Years-of-experience bucket slug from lib/experience.ts ("fresher", "1-3"...). */
  experience?: string;
};

export type ListOpportunitiesResult = {
  opportunities: OpportunityWithCompany[];
  total: number;
  page: number;
  pageSize: number;
};

// ── Keeping Supabase egress low ──────────────────────────────────────────
// The free Supabase plan allows 5 GB of egress (data sent out of the
// database) per month, and the old project got blocked for going over it.
// Two things keep usage low here:
//  1. Never `select("*")` on public pages. `source_text` (the full original
//     Telegram post) is the biggest column and no public page shows it, so
//     it is never fetched. List pages fetch only what a card shows.
//  2. Every public read is wrapped in unstable_cache (shared across
//     visitors and Google's crawler), so a page view normally costs zero
//     database reads. Admin changes call refreshPublicData()
//     (lib/data/cached.ts), which clears PUBLIC_TAG, so new listings still
//     show up immediately.
const COMPANY_EMBED = "company:companies(id, name, slug, logo_url, website)";

/** Everything the opportunity detail page needs (no source_text / admin-only columns). */
const OPPORTUNITY_DETAIL_SELECT = `id, company_id, role, opportunity_type, batch, degree, branches, stipend, salary, location, work_mode, skills, responsibilities, requirements, eligibility, additional_details, experience_min, experience_max, application_url, google_form_url, hr_email, hr_contact, how_to_apply, premium_group_hint, deadline, status, is_internal, is_free_pick, is_immediate_hiring, published_at, expires_at, created_at, updated_at, ${COMPANY_EMBED}`;

/** Just what OpportunityCard, feeds and JSON-LD lists use — for every list page. */
const OPPORTUNITY_CARD_SELECT = `id, company_id, role, opportunity_type, batch, experience_min, experience_max, stipend, salary, location, work_mode, skills, deadline, status, is_internal, is_free_pick, is_immediate_hiring, published_at, expires_at, created_at, updated_at, ${COMPANY_EMBED}`;

const PUBLIC_TAG = "public-data";
/** Lists refresh at least every 10 min (admin edits clear the cache instantly). */
const LIST_CACHE_SECONDS = 10 * 60;
/** One opportunity's detail page data. */
const DETAIL_CACHE_SECONDS = 30 * 60;

/**
 * Removes characters that would otherwise break a PostgREST filter
 * expression (comma is the `or()` separator, parens/%/_ have filter
 * meaning). Keeps search "simple" on purpose — see Step 3 scope.
 */
function sanitizeSearchTerm(term: string) {
  return term
    .trim()
    .replace(/[,()%_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleCase(term: string) {
  return term.charAt(0).toUpperCase() + term.slice(1).toLowerCase();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QueryBuilder = any;

/**
 * Builds a PostgREST `or()` filter expression for a simple search across
 * role, company name, and skills — and ONLY returns that string. It must
 * never hand back (or await-and-return) the live query builder itself:
 * Supabase/PostgREST builders are "thenable", so awaiting one inside an
 * async function auto-executes the query instead of letting the caller
 * keep chaining .order()/.range() afterward. Returning a plain string
 * here sidesteps that trap entirely.
 *
 * Skills use array-contains (`cs`), which is case-sensitive, so a few
 * common casing variants are checked to cover typical input like
 * "python" matching a stored skill of "Python".
 */
async function buildSearchFilter(
  supabase: Awaited<ReturnType<typeof createPublicClient>>,
  rawTerm: string,
): Promise<string | null> {
  const term = sanitizeSearchTerm(rawTerm);
  if (!term) return null;

  const { data: matchingCompanies } = await supabase
    .from("companies")
    .select("id")
    .ilike("name", `%${term}%`);

  const companyIds = (matchingCompanies ?? []).map((row: { id: string }) => row.id);

  const skillVariants = Array.from(
    new Set([term, term.toLowerCase(), term.toUpperCase(), titleCase(term)]),
  );

  const orFilters = [
    `role.ilike.%${term}%`,
    ...skillVariants.map((variant) => `skills.cs.{${variant}}`),
  ];

  if (companyIds.length > 0) {
    orFilters.push(`company_id.in.(${companyIds.join(",")})`);
  }

  return orFilters.join(",");
}

/**
 * yyyy-mm-dd "today" in IST — used to compare against the `deadline` date
 * column (see the auto-expiry note below).
 */
function todayDateKey() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/**
 * Published + not expired. "Not expired" checks two independent things —
 * an opportunity must clear BOTH to stay visible:
 *  - `expires_at` (timestamp) — set automatically by
 *    createOpportunity()/updateOpportunity() in lib/data/admin-opportunities.ts
 *    to `published_at` + 3 days. This is the site's own "nothing stays
 *    listed for more than 3 days" freshness policy, independent of the
 *    job's own deadline.
 *  - `deadline` (date) — the job's own application deadline, entered by
 *    the admin via the form/bulk import. A published opportunity whose
 *    deadline has passed is excluded even if it's still within its 3-day
 *    window.
 * Either one passing is enough to hide it from every public read here,
 * even before the lazy admin-side sweep (see sweepExpiredOpportunities in
 * lib/data/admin-opportunities.ts) gets a chance to flip its `status` to
 * "expired" in the database. Shared by applyPublishedFilter and
 * applyInternalFilter below — everything about "is this live" is
 * identical between the two products; only is_internal differs.
 */
// A published row with no expires_at (old imports) counts as expired once
// it is older than LEGACY_LIVE_MS — otherwise it stays "live" forever and
// Google Jobs keeps getting a stale JobPosting (SEO fix, 23 Dec 2026).
const LEGACY_LIVE_MS = 3 * 24 * 60 * 60 * 1000;

function applyStatusAndExpiryFilter(builder: QueryBuilder): QueryBuilder {
  const now = new Date();
  const legacyCutoff = new Date(now.getTime() - LEGACY_LIVE_MS).toISOString();
  return builder
    .eq("status", "published")
    .or(`expires_at.gt.${now.toISOString()},and(expires_at.is.null,published_at.gt.${legacyCutoff})`)
    .or(`deadline.is.null,deadline.gte.${todayDateKey()}`);
}

/**
 * Published + not expired + NOT an Internal HR Opening. Used by every
 * general public listing (homepage, /opportunities, category pages,
 * sitemap, related-opportunities) — internal openings are deliberately
 * excluded here so they only ever surface through /internal-openings (see
 * getInternalOpportunities below). That exclusion is the actual substance
 * behind the "not on regular job portals" pitch of that product, not just
 * copy.
 */
function applyPublishedFilter(builder: QueryBuilder): QueryBuilder {
  return applyStatusAndExpiryFilter(builder).eq("is_internal", false);
}

/**
 * The mirror image of applyPublishedFilter — published + not expired +
 * IS an Internal HR Opening. Used only by getInternalOpportunities, for
 * the /internal-openings page.
 */
function applyInternalFilter(builder: QueryBuilder): QueryBuilder {
  return applyStatusAndExpiryFilter(builder).eq("is_internal", true);
}

/** Latest published, non-expired opportunities — used on the homepage. */
async function loadLatestOpportunities(limit = 6): Promise<OpportunityWithCompany[]> {
  const supabase = await createPublicClient();
  const builder = applyPublishedFilter(
    supabase.from("opportunities").select(OPPORTUNITY_CARD_SELECT),
  );

  const { data, error } = await builder
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getLatestOpportunities failed:", error.message);
    return [];
  }

  return (data ?? []) as OpportunityWithCompany[];
}

export const getLatestOpportunities = unstable_cache(loadLatestOpportunities, ["latest-opportunities-v2"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

/**
 * Today's FREE opportunity — the one public, live opportunity the admin
 * has flagged `is_free_pick`. Its apply details are shown to every visitor
 * (signed in or not) so a first-timer can apply once and see the value
 * before paying. Null when none is set or the flagged one has expired.
 */
export async function getFreePickOpportunity(): Promise<OpportunityWithCompany | null> {
  const supabase = await createPublicClient();
  const { data, error } = await applyPublishedFilter(
    supabase.from("opportunities").select(OPPORTUNITY_DETAIL_SELECT),
  )
    .eq("is_free_pick", true)
    .order("published_at", { ascending: false })
    .limit(1);

  if (error) {
    // Most likely the is_free_pick migration hasn't been run yet — the
    // homepage just renders without the free card.
    console.error("getFreePickOpportunity failed:", error.message);
    return null;
  }
  return ((data ?? [])[0] as OpportunityWithCompany | undefined) ?? null;
}

/** yyyy-mm-dd in IST — the site is India-focused (₹, Bengaluru, etc.), so "today" is judged in IST rather than the server's UTC clock. */
function istDateKey(iso: string) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export type HomepageOpportunities = {
  today: OpportunityWithCompany[];
  earlier: OpportunityWithCompany[];
  todayDateLabel: string;
  /**
   * The REAL count of everything published today (IST), independent of
   * `limit` below. `today.length` is NOT this number once more than
   * `limit` opportunities go live in a day — `today` is capped for card
   * rendering, so on a busy day (e.g. 41 published, limit 30) the old code
   * used `today.length` for the "Opportunities today" stat tile and quietly
   * undercounted it, because the display query's `.limit(30)` had already
   * dropped rows before the today/earlier split ever ran.
   */
  todayCount: number;
};

/**
 * Published, non-expired opportunities split into "published today" (IST)
 * and "earlier" — for the homepage's Today's Opportunities / Earlier
 * Opportunities sections. Both newest-first. Nothing here is hardcoded:
 * every opportunity comes straight from Supabase on every request.
 */
export async function getHomepageOpportunities(limit = 30): Promise<HomepageOpportunities> {
  const supabase = await createPublicClient();
  const builder = applyPublishedFilter(
    supabase.from("opportunities").select(OPPORTUNITY_CARD_SELECT),
  );

  const todayDateLabel = new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  const [{ data, error }, todayCountResult] = await Promise.all([
    builder.order("published_at", { ascending: false }).limit(limit),
    // Separate lookup just for the accurate "published today" count, never
    // truncated by `limit` the way the display query is. Head-only count:
    // the database returns just the number, no rows.
    applyPublishedFilter(
      supabase.from("opportunities").select("id", { count: "exact", head: true }),
    ).gte("published_at", new Date(`${todayKey}T00:00:00+05:30`).toISOString()),
  ]);

  if (error) {
    console.error("getHomepageOpportunities failed:", error.message);
    return { today: [], earlier: [], todayDateLabel, todayCount: 0 };
  }

  const rows = (data ?? []) as OpportunityWithCompany[];

  const today = rows.filter((row) => row.published_at && istDateKey(row.published_at) === todayKey);
  const earlier = rows.filter((row) => !row.published_at || istDateKey(row.published_at) !== todayKey);

  let todayCount = today.length;
  if (todayCountResult.error) {
    console.error("getHomepageOpportunities (todayCount) failed:", todayCountResult.error.message);
  } else {
    todayCount = todayCountResult.count ?? todayCount;
  }

  return { today, earlier, todayDateLabel, todayCount };
}

export type SiteStats = {
  totalOpportunities: number;
  totalCompanies: number;
  totalSubscribers: number;
  totalInterviews: number;
  totalOffers: number;
  totalStartups: number;
  /** Every opportunity ever posted (live + expired, drafts excluded) — the homepage "Opportunities Posted" stat. */
  totalPostedEver: number;
};

/**
 * Every distinct company that has EVER had an opportunity posted (any
 * status — published, expired, whatever), not just ones with something
 * live right now. This is the "1000+ startups hire freshers through us"
 * trust number — lifetime, so it only ever grows, unlike totalCompanies
 * above which tracks currently-live postings and shrinks as things expire.
 *
 * Deliberately counts distinct company_id on `opportunities`, NOT
 * `select("id", { count: "exact", head: true })` on `companies` — the
 * companies table has rows for companies that were created (e.g. during a
 * bulk-import draft) but never actually got a published opportunity (253
 * of 849 rows, checked live), so counting the table directly would
 * overstate real hiring companies by a wide margin. Paginated with
 * `.range()` the same way getSiteVisitStats() in lib/data/site-visits.ts
 * does, since `opportunities` has 1000+ rows and a plain `.select()` would
 * silently truncate at Supabase's default cap.
 */
async function countLifetimeHiringCompanies(): Promise<number> {
  const admin = createAdminClient();

  // Preferred: let Postgres count companies that have at least one
  // opportunity (inner join, head-only) — returns one number, no rows.
  const joined = await admin
    .from("companies")
    .select("id, opportunities!inner(id)", { count: "exact", head: true });
  if (!joined.error && typeof joined.count === "number") {
    return joined.count;
  }
  if (joined.error) {
    console.error("countLifetimeHiringCompanies (join count) failed, falling back:", joined.error.message);
  }

  // Fallback: page through company_id values (heavier — only used if the
  // join count above ever fails; getSiteStats is cached for an hour).
  const companyIds = new Set<string>();
  const PAGE_SIZE = 1000;

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("opportunities")
      .select("company_id")
      .not("company_id", "is", null)
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      console.error("countLifetimeHiringCompanies failed:", error.message);
      break;
    }
    for (const row of (data ?? []) as { company_id: string | null }[]) {
      if (row.company_id) companyIds.add(row.company_id);
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  return companyIds.size;
}

/**
 * Real, live counts for the homepage hero stat tiles — total published
 * (non-expired) opportunities, how many distinct companies currently have
 * at least one, how many people have signed in with Google (every
 * signed-in user gets the daily digest, opt-outs aside — see
 * getOptedOutUserIds() in lib/email/resend-client.ts — so this is a fair
 * "subscribers" number for the homepage, not a separate mailing list), and
 * how many published testimonials (lib/data/testimonials.ts, added by hand
 * at /admin/testimonials — see outcome select there) report each outcome.
 *
 * Deliberately sourced from testimonials, NOT the self-serve
 * user_applications "did you hear back?" tracker — that one depends on
 * signed-in users bothering to come back and log an outcome, which in
 * practice almost nobody does (checked live: 0 of 27 rows had an outcome
 * set), so it would show "0 Interviews / 0 Offers" on the homepage forever.
 * Testimonials are admin-curated real success stories instead, so this
 * number only ever grows as new ones are added at /admin/testimonials and
 * is never stuck at zero.
 *
 * totalInterviews counts ALL published testimonials (outcome 'interview'
 * OR 'selected') rather than just 'interview' — getting selected implies
 * an interview happened along the way, so folding 'selected' in keeps a
 * placed student from silently disappearing out of the interview count.
 * totalOffers counts only outcome = 'selected' (an actual placement).
 * These use the plain RLS-scoped client, same as getPublishedTestimonials()
 * — `is_published = true` is public-readable, no admin client needed.
 *
 * `listUsers({ page: 1, perPage: 1 })` is a cheap way to get the true
 * total: GoTrue returns it in the `x-total-count` header regardless of
 * `perPage`, so this doesn't pull all user rows just to count them (the
 * same class of bug fixed in getAdminDashboardStats() — an unbounded
 * `.select()` silently capped at Supabase's default 1000-row limit).
 */
export async function getSiteStats(): Promise<SiteStats> {
  const supabase = await createPublicClient();
  const admin = createAdminClient();

  const [totalResult, companyRowsResult, usersResult, interviewsResult, offersResult, totalStartups, postedEverResult] =
    await Promise.all([
      applyPublishedFilter(
        supabase.from("opportunities").select("id", { count: "exact", head: true }),
      ),
      applyPublishedFilter(
        supabase.from("opportunities").select("company_id").not("company_id", "is", null),
      ),
      admin.auth.admin.listUsers({ page: 1, perPage: 1 }),
      supabase.from("testimonials").select("id", { count: "exact", head: true }).eq("is_published", true),
      supabase
        .from("testimonials")
        .select("id", { count: "exact", head: true })
        .eq("is_published", true)
        .eq("outcome", "selected"),
      countLifetimeHiringCompanies(),
      admin.from("opportunities").select("id", { count: "exact", head: true }).neq("status", "draft"),
    ]);

  if (totalResult.error) {
    console.error("getSiteStats (total) failed:", totalResult.error.message);
  }
  if (companyRowsResult.error) {
    console.error("getSiteStats (companies) failed:", companyRowsResult.error.message);
  }
  if (usersResult.error) {
    console.error("getSiteStats (subscribers) failed:", usersResult.error.message);
  }
  if (interviewsResult.error) {
    console.error("getSiteStats (interviews) failed:", interviewsResult.error.message);
  }
  if (offersResult.error) {
    console.error("getSiteStats (offers) failed:", offersResult.error.message);
  }

  const companyIds = new Set(
    ((companyRowsResult.data ?? []) as { company_id: string | null }[]).map((row) => row.company_id),
  );

  // listUsers()'s error-path return type (`{ users: [] }`) has no `total`
  // field at all, so `?.` alone doesn't satisfy TS here — narrow with `in`.
  let totalSubscribers =
    usersResult.data && "total" in usersResult.data ? usersResult.data.total : 0;
  // 19 Dec 2026: listUsers() came back with no total and the homepage showed
  // "0 students". Every sign-in also creates a profiles row (same count, checked
  // live: 4,784 = 4,784), so fall back to a head-only count on profiles.
  if (!totalSubscribers) {
    const profilesCount = await admin.from("profiles").select("user_id", { count: "exact", head: true });
    if (profilesCount.error) {
      console.error("getSiteStats (profiles count) failed:", profilesCount.error.message);
    } else {
      totalSubscribers = profilesCount.count ?? 0;
    }
  }

  return {
    totalOpportunities: totalResult.count ?? 0,
    totalCompanies: companyIds.size,
    totalSubscribers,
    totalInterviews: interviewsResult.count ?? 0,
    totalOffers: offersResult.count ?? 0,
    totalStartups,
    totalPostedEver: postedEverResult.count ?? 0,
  };
}

export type LiveRoleRow = { id: string; role: string; company_id: string | null; categories: string[] };

/** Every live public opportunity's id, title, company and role categories. */
async function loadLiveRoleIndex(): Promise<LiveRoleRow[]> {
  const supabase = await createPublicClient();
  const { data, error } = await applyPublishedFilter(
    supabase.from("opportunities").select("id, role, company_id"),
  ).limit(2000);
  if (error) {
    console.error("getLiveRoleIndex failed:", error.message);
    return [];
  }
  return ((data ?? []) as { id: string; role: string; company_id: string | null }[]).map((row) => ({
    ...row,
    categories: categorizeRole(row.role),
  }));
}

export const getLiveRoleIndex = unstable_cache(loadLiveRoleIndex, ["live-role-index-v2"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

/** Live opportunity count per role category (only categories with jobs). */
export async function getRoleCategoryCounts(): Promise<{ slug: string; label: string; count: number }[]> {
  const index = await getLiveRoleIndex();
  return ROLE_CATEGORIES.map((c) => ({
    slug: c.slug,
    label: c.label,
    count: index.filter((row) => row.categories.includes(c.slug)).length,
  })).filter((c) => c.count > 0);
}

/**
 * Published, non-expired opportunities with optional search/type filters
 * and simple offset pagination — used on the /opportunities listing page.
 */
async function loadPublishedOpportunities(
  options: ListOpportunitiesOptions = {},
): Promise<ListOpportunitiesResult> {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = options.pageSize ?? 12;
  const supabase = await createPublicClient();

  let builder: QueryBuilder = supabase
    .from("opportunities")
    .select(OPPORTUNITY_CARD_SELECT, { count: "exact" });
  builder = applyPublishedFilter(builder);

  if (options.type) {
    builder = builder.eq("opportunity_type", options.type);
  }

  if (options.workMode) {
    builder = builder.eq("work_mode", options.workMode);
  }

  if (options.companyId) {
    builder = builder.eq("company_id", options.companyId);
  }

  if (options.batch) {
    const batchTerm = sanitizeSearchTerm(options.batch);
    if (batchTerm) {
      builder = builder.contains("batch", [batchTerm]);
    }
  }

  const expBucket = getExperienceBucket(options.experience);
  if (expBucket) {
    // A listing matches when its experience range overlaps the bucket.
    // Not stated (null) counts as fresher, so it only shows in 0-year buckets.
    if (expBucket.min === 0) {
      builder = builder.or(`experience_min.is.null,experience_min.lte.${expBucket.max}`);
    } else {
      builder = builder
        .lte("experience_min", expBucket.max)
        .or(`experience_max.is.null,experience_max.gte.${expBucket.min}`);
    }
  }

  if (options.location) {
    const locationTerm = sanitizeSearchTerm(options.location);
    if (locationTerm) {
      builder = builder.ilike("location", `%${locationTerm}%`);
    }
  }

  if (options.locations && options.locations.length > 0) {
    const terms = options.locations.map(sanitizeSearchTerm).filter(Boolean);
    if (terms.length > 0) {
      builder = builder.or(terms.map((t) => `location.ilike.%${t}%`).join(","));
    }
  }

  if (options.roleCategory) {
    // Categories come from the job title (lib/roles.ts), so resolve the
    // matching ids first — a few hundred live rows at most.
    const ids = (await getLiveRoleIndex())
      .filter((row) => row.categories.includes(options.roleCategory as string))
      .map((row) => row.id);
    if (ids.length === 0) return { opportunities: [], total: 0, page, pageSize };
    builder = builder.in("id", ids);
  }

  if (options.roleCategories && options.roleCategories.length > 0) {
    const wanted = options.roleCategories;
    const ids = (await getLiveRoleIndex())
      .filter((row) => row.categories.some((c) => wanted.includes(c)))
      .map((row) => row.id);
    if (ids.length === 0) return { opportunities: [], total: 0, page, pageSize };
    builder = builder.in("id", ids);
  }

  if (options.query) {
    const searchFilter = await buildSearchFilter(supabase, options.query);
    if (searchFilter) {
      builder = builder.or(searchFilter);
    }
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await builder
    .order("published_at", { ascending: false })
    .range(from, to);

  if (error) {
    console.error("getPublishedOpportunities failed:", error.message);
    return { opportunities: [], total: 0, page, pageSize };
  }

  return {
    opportunities: (data ?? []) as OpportunityWithCompany[],
    total: count ?? 0,
    page,
    pageSize,
  };
}

/** Cached per distinct set of filters (search, city, role, page...). */
export const getPublishedOpportunities = unstable_cache(loadPublishedOpportunities, ["published-opportunities-v2"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

export type InternalOpportunitiesResult = {
  opportunities: OpportunityWithCompany[];
  total: number;
};

/**
 * Published, non-expired Internal HR Openings, newest first — the entire
 * listing behind /internal-openings. Cards render exactly like any other
 * opportunity (role, company, batch, location — see OpportunityCard),
 * since the actual gated content is the apply details on the detail page,
 * not the card itself; browsing this list requires no subscription, only
 * unlocking a specific opportunity's apply details does (see
 * hasInternalAccess in lib/data/subscriptions.ts).
 */
async function loadInternalOpportunities(limit = 50): Promise<InternalOpportunitiesResult> {
  const supabase = await createPublicClient();
  const builder = applyInternalFilter(
    supabase.from("opportunities").select(OPPORTUNITY_CARD_SELECT, { count: "exact" }),
  );

  const { data, count, error } = await builder
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getInternalOpportunities failed:", error.message);
    return { opportunities: [], total: 0 };
  }

  return { opportunities: (data ?? []) as OpportunityWithCompany[], total: count ?? 0 };
}

export const getInternalOpportunities = unstable_cache(loadInternalOpportunities, ["internal-opportunities-v2"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

/**
 * A single opportunity by id, for the public detail page. Uses the normal
 * (RLS-scoped) client on purpose: there's no explicit status/expiry filter
 * here because the "Anyone can read published, non-expired opportunities"
 * RLS policy already enforces that — a direct hit on a draft or expired
 * opportunity's id correctly gets no row back, not just a client-side check.
 */
async function loadOpportunityById(id: string): Promise<OpportunityWithCompany | null> {
  const supabase = await createPublicClient();
  const { data, error } = await supabase
    .from("opportunities")
    .select(OPPORTUNITY_DETAIL_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("getOpportunityById failed:", error.message);
    return null;
  }

  return data as OpportunityWithCompany | null;
}

export const getOpportunityById = unstable_cache(loadOpportunityById, ["opportunity-by-id-v2"], {
  revalidate: DETAIL_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

export type OpportunitySitemapEntry = { id: string; updated_at: string };

/**
 * id + updated_at for every published, non-expired opportunity — used by
 * app/sitemap.ts. A dedicated lightweight query (no company join, no full
 * row) so the sitemap doesn't pull down every field for every opportunity.
 */
async function loadAllPublishedOpportunityIds(): Promise<OpportunitySitemapEntry[]> {
  const supabase = await createPublicClient();
  const builder = applyPublishedFilter(
    supabase.from("opportunities").select("id, updated_at"),
  );

  const { data, error } = await builder
    .order("published_at", { ascending: false })
    .limit(1000);

  if (error) {
    console.error("getAllPublishedOpportunityIds failed:", error.message);
    return [];
  }

  return (data ?? []) as OpportunitySitemapEntry[];
}

export const getAllPublishedOpportunityIds = unstable_cache(loadAllPublishedOpportunityIds, ["sitemap-opportunity-ids-v2"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

export type OpportunityDetailResult = {
  opportunity: OpportunityWithCompany | null;
  isExpired: boolean;
};

/**
 * Loads an opportunity and checks whether it is active or expired.
 * If expired (passed 3-day window or deadline passed), allows the detail page
 * to show a polite 'Expired' notice and related active jobs instead of an abrupt 404,
 * while preventing active Google Jobs schema from remaining attached.
 */
async function loadOpportunityWithExpiryStatus(id: string): Promise<OpportunityDetailResult> {
  // Reject junk ids (crawlers, typos) before touching the database.
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return { opportunity: null, isExpired: false };
  }
  const active = await loadOpportunityById(id);
  if (active) {
    return { opportunity: active, isExpired: false };
  }

  // If not found via public RLS client, inspect via admin client
  // to detect if it is an expired job rather than an unknown URL.
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("opportunities")
      .select(OPPORTUNITY_DETAIL_SELECT)
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      return { opportunity: null, isExpired: false };
    }

    const row = data as unknown as OpportunityWithCompany;
    if (row.status === "draft") {
      return { opportunity: null, isExpired: false };
    }

    const isPastExpires = row.expires_at
      ? new Date(row.expires_at) <= new Date()
      : row.published_at
        ? Date.now() - Date.parse(row.published_at) > LEGACY_LIVE_MS
        : false;
    const isPastDeadline = row.deadline ? row.deadline < todayDateKey() : false;
    const isExpired = row.status === "expired" || isPastExpires || isPastDeadline;

    return {
      opportunity: row,
      isExpired,
    };
  } catch {
    return { opportunity: null, isExpired: false };
  }
}

/** Cached per id: Google re-crawls old job pages a lot, and each visit used to hit the database 2-3 times. */
export const getOpportunityWithExpiryStatus = unstable_cache(loadOpportunityWithExpiryStatus, ["opportunity-detail-v2"], {
  revalidate: DETAIL_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

/**
 * Fetches real related opportunities for an opportunity detail page.
 * Prioritizes active jobs in similar roles or same opportunity type.
 */
async function loadRelatedOpportunities(
  currentId: string,
  opportunityType: string | null,
  limit: number,
): Promise<OpportunityWithCompany[]> {
  const supabase = await createPublicClient();
  let builder = applyPublishedFilter(supabase.from("opportunities").select(OPPORTUNITY_CARD_SELECT));
  builder = builder.neq("id", currentId);

  if (opportunityType) {
    builder = builder.eq("opportunity_type", opportunityType);
  }

  const { data, error } = await builder
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error || !data || data.length === 0) {
    return loadLatestOpportunities(limit);
  }

  return (data ?? []) as OpportunityWithCompany[];
}

const getRelatedOpportunitiesCached = unstable_cache(loadRelatedOpportunities, ["related-opportunities-v2"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

export async function getRelatedOpportunities(
  current: OpportunityWithCompany,
  limit = 3,
): Promise<OpportunityWithCompany[]> {
  return getRelatedOpportunitiesCached(current.id, current.opportunity_type, limit);
}

/**
 * Queries real jobs for /tech-jobs SEO landing page.
 * Targets software engineering, web development, data and IT fresher openings.
 */
async function loadTechOpportunities(limit = 24): Promise<{
  opportunities: OpportunityWithCompany[];
  total: number;
}> {
  const supabase = await createPublicClient();
  const techKeywords = [
    "developer",
    "engineer",
    "software",
    "frontend",
    "backend",
    "full stack",
    "data",
    "analyst",
    "qa",
    "intern",
    "tech",
  ];

  let builder = applyPublishedFilter(
    supabase.from("opportunities").select(OPPORTUNITY_CARD_SELECT, { count: "exact" }),
  );

  const orFilter = techKeywords.map((k) => `role.ilike.%${k}%`).join(",");
  builder = builder.or(orFilter);

  const { data, count, error } = await builder
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error || !data || data.length === 0) {
    const fallback = await getPublishedOpportunities({ pageSize: limit });
    return { opportunities: fallback.opportunities, total: fallback.total };
  }

  return {
    opportunities: (data ?? []) as OpportunityWithCompany[],
    total: count ?? data.length,
  };
}

/**
 * Queries real jobs for /off-campus-jobs SEO landing page.
 * Targets off-campus fresher drives with direct application URLs or forms.
 */
async function loadOffCampusOpportunities(limit = 24): Promise<{
  opportunities: OpportunityWithCompany[];
  total: number;
}> {
  const supabase = await createPublicClient();
  let builder = applyPublishedFilter(
    supabase.from("opportunities").select(OPPORTUNITY_CARD_SELECT, { count: "exact" }),
  );

  // Focus on listings with direct application routes
  builder = builder.or("application_url.not.is.null,google_form_url.not.is.null,hr_email.not.is.null");

  const { data, count, error } = await builder
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error || !data || data.length === 0) {
    const fallback = await getPublishedOpportunities({ pageSize: limit });
    return { opportunities: fallback.opportunities, total: fallback.total };
  }

  return {
    opportunities: (data ?? []) as OpportunityWithCompany[],
    total: count ?? data.length,
  };
}

export const getTechOpportunities = unstable_cache(loadTechOpportunities, ["tech-opportunities-v2"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

export const getOffCampusOpportunities = unstable_cache(loadOffCampusOpportunities, ["off-campus-opportunities-v2"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});

/**
 * Live listings that come with a direct HR email, for the /hr-email-list
 * SEO page. Only card columns are fetched: the email itself is never sent to
 * the page (it stays behind the unlock on each opportunity), and `sharedTotal`
 * is how many listings with an HR email have ever been published.
 */
async function loadHrEmailOpportunities(limit = 24): Promise<{
  opportunities: OpportunityWithCompany[];
  total: number;
  sharedTotal: number;
}> {
  const supabase = await createPublicClient();
  const live = applyPublishedFilter(
    supabase.from("opportunities").select(OPPORTUNITY_CARD_SELECT, { count: "exact" }),
  ).not("hr_email", "is", null);

  const [{ data, count, error }, shared] = await Promise.all([
    live.order("published_at", { ascending: false }).limit(limit),
    createAdminClient()
      .from("opportunities")
      .select("id", { count: "exact", head: true })
      .neq("status", "draft")
      .not("hr_email", "is", null),
  ]);

  if (error) console.error("getHrEmailOpportunities failed:", error.message);
  const rows = (data ?? []) as OpportunityWithCompany[];
  return { opportunities: rows, total: count ?? rows.length, sharedTotal: shared.count ?? 0 };
}

export const getHrEmailOpportunities = unstable_cache(loadHrEmailOpportunities, ["hr-email-opportunities-v1"], {
  revalidate: LIST_CACHE_SECONDS,
  tags: [PUBLIC_TAG],
});
