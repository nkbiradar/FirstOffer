import type { Metadata } from "next";
import { EXPERIENCE_BUCKETS, getExperienceBucket } from "@/lib/experience";
import Link from "next/link";
import OpportunityCard from "@/components/OpportunityCard";
import { getUser } from "@/lib/supabase/auth";
import { getPublishedOpportunities, getRoleCategoryCounts } from "@/lib/data/opportunities";
import { isRoleSlug } from "@/lib/roles";
import { getSiteUrl } from "@/lib/site-url";
import { buildLandingBreadcrumbsJsonLd } from "@/lib/seo/job-posting";
import type { OpportunityType, WorkMode } from "@/types/supabase";
import { getNonce } from "@/lib/security/csp";
import { todayShortLabel } from "@/lib/ui-format";

const VALID_TYPES: OpportunityType[] = ["internship", "full_time"];
const VALID_MODES: WorkMode[] = ["remote", "hybrid", "onsite"];

type SearchParams = { [key: string]: string | string[] | undefined };

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

// This is the page most likely to rank for the searches that actually
// bring freshers here — "fresher jobs", "fresher IT openings", "internship
// for freshers" — so title/description are keyword-led rather than just
// restating the brand. Kept static (not reading every filter into the
// title) since query-string variations of this URL aren't separately
// indexed by Google anyway; the canonical below points every variant back
// to the one page.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  const typeParam = firstValue(params.type);
  // Bare title, no "| FirstOffer" suffix: the root layout's title template
  // ("%s | FirstOffer") already appends it for every nested route segment
  // like this one — adding it here too produced a live "... | FirstOffer |
  // FirstOffer" <title> tag. openGraph/twitter titles below are untouched
  // by that template, so they keep the brand suffix for social shares.
  const bareTitle =
    typeParam === "internship"
      ? "Fresher Internships — Live Openings Updated Daily"
      : typeParam === "full_time"
        ? "Fresher Full-Time Jobs — Live Openings Updated Daily"
        : "Fresher Jobs & Internships — Live IT & Off-Campus Openings";
  const socialTitle = `${bareTitle} | FirstOffer`;
  const description =
    "Browse live fresher jobs, fresher IT openings, internships and off-campus opportunities — updated daily, no account needed to search, apply directly on the company's own link.";
  const canonical = `${getSiteUrl()}/opportunities`;

  return {
    title: bareTitle,
    description,
    alternates: { canonical },
    openGraph: { title: socialTitle, description, url: canonical, type: "website" },
    twitter: { card: "summary", title: socialTitle, description },
  };
}

export default async function OpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const nonce = await getNonce();
  const user = await getUser();
  const params = await searchParams;
  const query = firstValue(params.q)?.trim() || "";
  const typeParam = firstValue(params.type);
  const type = VALID_TYPES.includes(typeParam as OpportunityType)
    ? (typeParam as OpportunityType)
    : undefined;
  const modeParam = firstValue(params.mode);
  const workMode = VALID_MODES.includes(modeParam as WorkMode) ? (modeParam as WorkMode) : undefined;
  const batch = firstValue(params.batch)?.trim() || "";
  const location = firstValue(params.location)?.trim() || "";
  const roleParam = firstValue(params.role);
  const roleCategory = isRoleSlug(roleParam) ? roleParam : undefined;
  const experience = getExperienceBucket(firstValue(params.exp))?.slug;
  const page = Math.max(1, Number(firstValue(params.page)) || 1);

  // The filtered listing, plus two cheap unfiltered count-only queries
  // (pageSize: 1 — only `total` is used) for the hero's live stat trio.
  // internshipTotals + fullTimeTotals should equal siteTotals, but full-time
  // is derived by subtraction rather than a 4th query, so it stays correct
  // even if some published row somehow has no opportunity_type set.
  const [{ opportunities, total, pageSize }, siteTotals, internshipTotals, roleCounts] = await Promise.all([
    getPublishedOpportunities({
      query,
      type,
      workMode,
      batch: batch || undefined,
      location: location || undefined,
      roleCategory,
      experience,
      page,
    }),
    getPublishedOpportunities({ pageSize: 1 }),
    getPublishedOpportunities({ type: "internship", pageSize: 1 }),
    getRoleCategoryCounts(),
  ]);
  const liveTotal = siteTotals.total;
  const internshipTotal = internshipTotals.total;
  const fullTimeTotal = Math.max(0, liveTotal - internshipTotal);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = Boolean(query || type || workMode || batch || location || roleCategory || experience);

  // Builds an /opportunities URL carrying every currently-active filter,
  // with the given overrides applied (a key set to undefined clears that
  // filter). Keeps every filter link/pagination link in sync with q, type,
  // mode, batch, and location at once instead of dropping the others.
  function buildHref(overrides: { type?: string; mode?: string; role?: string; exp?: string; page?: number } = {}) {
    const next = new URLSearchParams();
    if (query) next.set("q", query);

    const nextRole = "role" in overrides ? overrides.role : roleCategory;
    if (nextRole) next.set("role", nextRole);

    const nextType = "type" in overrides ? overrides.type : type;
    if (nextType) next.set("type", nextType);

    const nextMode = "mode" in overrides ? overrides.mode : workMode;
    if (nextMode) next.set("mode", nextMode);

    const nextExp = "exp" in overrides ? overrides.exp : experience;
    if (nextExp) next.set("exp", nextExp);

    if (batch) next.set("batch", batch);
    if (location) next.set("location", location);

    // Changing any filter starts again from page 1.
    const nextPage = overrides.page ?? (Object.keys(overrides).length > 0 ? 1 : page);
    if (nextPage > 1) next.set("page", String(nextPage));

    const qs = next.toString();
    return qs ? `/opportunities?${qs}` : "/opportunities";
  }

  const breadcrumbsJsonLd = buildLandingBreadcrumbsJsonLd("All Opportunities", "/opportunities");

  return (
    <main className="page page-wide opportunities-page">
      {/* eslint-disable-next-line react/no-danger -- JSON-LD requires raw script content */}
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }}
      />
      <div className="container">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link prefetch={false} href="/">Home</Link>
          <span className="breadcrumbs-sep" aria-hidden="true">/</span>
          <span className="breadcrumbs-current" aria-current="page">All Opportunities</span>
        </nav>
        <section className="opportunities-hero">
          <div className="opportunities-hero-text">
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              {total} live right now • Updated {todayShortLabel()}
            </span>
            <h1>Fresher Jobs &amp; Internships</h1>
            <p>Search and filter live fresher IT openings, internships, full-time roles, and off-campus opportunities.</p>
            <p className="opportunities-note">
              <strong>Our role:</strong> we make it easier for your resume to reach the
              right recruiters and get you the interview call. If calls still
              aren&apos;t coming, it&apos;s usually the resume &mdash; align it with
              the job description before you apply.
            </p>
          </div>

          <div className="opps-stats">
            <div className="opps-stat">
              <span className="opps-stat-value">{liveTotal}</span>
              <span className="opps-stat-label">Live openings</span>
            </div>
            <div className="opps-stat">
              <span className="opps-stat-value">{internshipTotal}</span>
              <span className="opps-stat-label">Internships</span>
            </div>
            <div className="opps-stat">
              <span className="opps-stat-value">{fullTimeTotal}</span>
              <span className="opps-stat-label">Full-time</span>
            </div>
          </div>
        </section>

        <div className="filter-bar">
          <div className="toolbar">
            <form action="/opportunities" className="search-form" method="get">
              {type && <input name="type" type="hidden" value={type} />}
              {workMode && <input name="mode" type="hidden" value={workMode} />}
              {batch && <input name="batch" type="hidden" value={batch} />}
              {location && <input name="location" type="hidden" value={location} />}
              {roleCategory && <input name="role" type="hidden" value={roleCategory} />}
              <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.3-4.3" strokeLinecap="round" />
              </svg>
              <input
                aria-label="Search by company, role, or skill"
                defaultValue={query}
                name="q"
                placeholder="Search by company, role, or skill"
                type="search"
              />
              <button type="submit">Search</button>
            </form>

            <div className="type-filters">
              <Link prefetch={false} className={`filter-pill ${!type ? "active" : ""}`} href={buildHref({ type: undefined })}>
                All
              </Link>
              <Link prefetch={false}
                className={`filter-pill ${type === "internship" ? "active" : ""}`}
                href={buildHref({ type: "internship" })}
              >
                Internships
              </Link>
              <Link prefetch={false}
                className={`filter-pill ${type === "full_time" ? "active" : ""}`}
                href={buildHref({ type: "full_time" })}
              >
                Full-Time
              </Link>
            </div>
          </div>

          {roleCounts.length > 0 && (
            <div className="role-filters" role="group" aria-label="Filter by role">
              <span className="role-filters-label">Role</span>
              <div className="role-filters-scroll">
                <Link prefetch={false} className={`filter-pill ${!roleCategory ? "active" : ""}`} href={buildHref({ role: undefined })}>
                  All roles
                </Link>
                {roleCounts.map((c) => (
                  <Link prefetch={false}
                    className={`filter-pill ${roleCategory === c.slug ? "active" : ""}`}
                    href={buildHref({ role: c.slug })}
                    key={c.slug}
                  >
                    {c.label} <span className="role-filter-count">{c.count}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="toolbar filter-bar-row-secondary">
            <div className="type-filters" aria-label="Years of experience">
              <Link prefetch={false} className={`filter-pill ${!experience ? "active" : ""}`} href={buildHref({ exp: undefined })}>
                Any Experience
              </Link>
              {EXPERIENCE_BUCKETS.map((b) => (
                <Link
                  prefetch={false}
                  className={`filter-pill ${experience === b.slug ? "active" : ""}`}
                  href={buildHref({ exp: b.slug })}
                  key={b.slug}
                >
                  {b.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="toolbar filter-bar-row-secondary">
            <div className="type-filters">
              <Link prefetch={false} className={`filter-pill ${!workMode ? "active" : ""}`} href={buildHref({ mode: undefined })}>
                Any Work Mode
              </Link>
              <Link prefetch={false} className={`filter-pill ${workMode === "remote" ? "active" : ""}`} href={buildHref({ mode: "remote" })}>
                Remote
              </Link>
              <Link prefetch={false} className={`filter-pill ${workMode === "hybrid" ? "active" : ""}`} href={buildHref({ mode: "hybrid" })}>
                Hybrid
              </Link>
              <Link prefetch={false} className={`filter-pill ${workMode === "onsite" ? "active" : ""}`} href={buildHref({ mode: "onsite" })}>
                On-site
              </Link>
            </div>

            <form action="/opportunities" method="get" className="filter-form">
              {query && <input name="q" type="hidden" value={query} />}
              {type && <input name="type" type="hidden" value={type} />}
              {workMode && <input name="mode" type="hidden" value={workMode} />}
              {roleCategory && <input name="role" type="hidden" value={roleCategory} />}
              {experience && <input name="exp" type="hidden" value={experience} />}
              <input className="filter-input" name="batch" defaultValue={batch} placeholder="Batch (e.g. 2026)" type="text" />
              <input className="filter-input" name="location" defaultValue={location} placeholder="Location" type="text" />
              <button className="btn btn-secondary btn-sm" type="submit">
                Apply
              </button>
            </form>
          </div>
        </div>

        <p className="result-count">
          {total} opportunit{total === 1 ? "y" : "ies"} found
        </p>

        {opportunities.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.3-4.3" strokeLinecap="round" />
              </svg>
            </span>
            <h3>No opportunities match yet</h3>
            <p>
              {hasFilters
                ? "Try a different search term or clear your filters to see everything that's live."
                : "No opportunities are available right now — check back soon."}
            </p>
            {hasFilters && (
              <Link prefetch={false} className="btn btn-secondary btn-sm" href="/opportunities">
                Clear filters
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="opportunity-grid">
              {opportunities.map((opportunity) => (
                <OpportunityCard key={opportunity.id} opportunity={opportunity} isSignedIn={Boolean(user)} />
              ))}
            </div>

            {totalPages > 1 && (
              <nav aria-label="Pagination" className="pagination">
                {page > 1 ? (
                  <Link prefetch={false} href={buildHref({ page: page - 1 })}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Previous
                  </Link>
                ) : (
                  <span />
                )}
                <span>
                  Page {page} of {totalPages}
                </span>
                {page < totalPages ? (
                  <Link prefetch={false} href={buildHref({ page: page + 1 })}>
                    Next
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}
