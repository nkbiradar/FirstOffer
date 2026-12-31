import { cache } from "react";
import { getStudentCountLabel } from "@/lib/data/student-count";
import NoCopyGuard from "@/components/NoCopyGuard";
import CopyEmailButton from "@/components/CopyEmailButton";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  getOpportunityWithExpiryStatus,
  getRelatedOpportunities,
} from "@/lib/data/opportunities";
import type { OpportunityWithCompany } from "@/lib/data/opportunities";
import { avatarGradient, initials, splitSkills } from "@/lib/ui-format";
import { getSiteUrl } from "@/lib/site-url";
import { getUser, isAdminEmail } from "@/lib/supabase/auth";
import { isOpportunityApplied } from "@/lib/data/user-applications";
import { hasFullAccess } from "@/lib/data/opportunity-unlocks";
import { hasInternalAccess } from "@/lib/data/subscriptions";
import {
  FULL_ACCESS_SALE_END_LABEL,
  FULL_ACCESS_SALE_MRP_INR,
  getFullAccessPriceInr,
  getInternalPriceInr,
  isDiwaliOfferActive,
  INTERNAL_SALE_MRP_INR,
  isFullAccessSaleActive,
  isFullAccessPriceRisePending,
  FULL_ACCESS_NEXT_PRICE_INR,
  FULL_ACCESS_PRICE_RISE_LABEL, OFFER_BADGE, FULL_ACCESS_SALE_BACK_LABEL,
} from "@/lib/payments/razorpay";
import { maskContact } from "@/lib/seo/mask-contact";
import {
  buildJobPostingJsonLd,
  buildJobBreadcrumbsJsonLd,
} from "@/lib/seo/job-posting";
import ApplyTracker from "@/components/ApplyTracker";
import ApplyLink from "@/components/ApplyLink";
import UnlockContactCard from "@/components/UnlockContactCard";
import AppMembersOnlyNote from "@/components/AppMembersOnlyNote";
import { isAppRequest } from "@/lib/nativeAppServer";
import OpportunityCard from "@/components/OpportunityCard";
import AdminDeleteOpportunityButton from "@/components/admin/AdminDeleteOpportunityButton";
import { getNonce } from "@/lib/security/csp";

const TYPE_LABELS: Record<string, string> = {
  internship: "Internship",
  full_time: "Full-time",
};

const WORK_MODE_LABELS: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "Work From Office",
};

// Some (not all) Google Forms used for applying ask a gatekeeping question
// like "Name of Premium Membership group?" to confirm the applicant is a
// real, paying subscriber. Checking every single Google Form by hand isn't
// realistic, so instead of an opt-in field admins fill in per-opportunity,
// this note is shown automatically on every opportunity whose apply link is
// a Google Form — a subscriber who doesn't hit that question on a given
// form simply ignores the tip. opportunity.premium_group_hint (set from the
// admin edit form) can still override this per-opportunity for the rare
// case where a different answer is needed.
const DEFAULT_PREMIUM_GROUP_HINT = "SDE Premium Group";

// The admin form has a dedicated "Google Form URL" field, but plenty of
// existing opportunities have their Google Form link pasted into the
// generic "Application URL" field instead (getApplyAction() below treats
// them identically for the Apply button, so there's never been a reason to
// be consistent about which one is used) — check whichever URL actually
// ends up as the apply link, not just the google_form_url column.
function isGoogleFormLink(url: string | null | undefined): boolean {
  if (!url) return false;
  return /forms\.gle|docs\.google\.com\/forms/i.test(url);
}

type ApplyAction = { label: string; href: string };

type Params = { id: string };

const getCachedOpportunityDetail = cache(getOpportunityWithExpiryStatus);

function getApplyAction(
  opportunity: Pick<OpportunityWithCompany, "application_url" | "google_form_url" | "hr_email">,
): ApplyAction | null {
  if (opportunity.application_url) {
    return { label: "Apply Now", href: opportunity.application_url };
  }
  if (opportunity.google_form_url) {
    return { label: "Apply Now (Google Form)", href: opportunity.google_form_url };
  }
  if (opportunity.hr_email) {
    return { label: "Apply via Email", href: `mailto:${opportunity.hr_email}` };
  }
  return null;
}

function formatDate(value: string | null) {
  if (!value) return null;
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function clip155(s: string) {
  return s.length <= 155 ? s : `${s.slice(0, 152).replace(/\s+\S*$/, "")}…`;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params;
  const { opportunity, isExpired } = await getCachedOpportunityDetail(id);

  if (!opportunity) {
    return { title: "Opportunity not found", robots: { index: false, follow: true } };
  }

  const companyName = opportunity.company?.name ?? "";
  const is2026Batch = opportunity.batch?.some((b) => b.includes("2026"));
  const batchKeyword = is2026Batch ? "2026 Batch" : "Freshers";

  // Kept short so Google shows it whole (~60 chars); the batch keyword moves
  // into the description when the full title would be too long.
  const longTitle = companyName
    ? `${opportunity.role} at ${companyName} — Fresher Jobs ${is2026Batch ? "2026 " : ""}| FirstOffer`
    : `${opportunity.role} — Fresher Jobs in India | FirstOffer`;
  const title =
    longTitle.length <= 65
      ? longTitle
      : companyName && `${opportunity.role} at ${companyName} | FirstOffer`.length <= 65
        ? `${opportunity.role} at ${companyName} | FirstOffer`
        : `${opportunity.role} | FirstOffer`;

  const descriptionParts = [
    opportunity.opportunity_type && TYPE_LABELS[opportunity.opportunity_type],
    companyName && `at ${companyName}`,
    opportunity.location,
    opportunity.work_mode && WORK_MODE_LABELS[opportunity.work_mode],
    `Open for ${batchKeyword}`,
  ].filter(Boolean);

  const description =
    descriptionParts.length > 0
      ? clip155(`${opportunity.role} ${descriptionParts.join(" · ")} — apply directly to the HR on FirstOffer.`)
      : "Find internships, full-time tech roles and off-campus opportunities for freshers on FirstOffer.";

  const url = `${getSiteUrl()}/opportunities/${id}`;

  return {
    // absolute: the root layout template would add a second "| FirstOffer".
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    // Internal HR Openings are deliberately excluded from every public
    // listing/sitemap (see lib/data/opportunities.ts's applyInternalFilter)
    // so they're only discoverable via /internal-openings — noindex here
    // keeps them out of search results too, consistent with that.
    robots:
      isExpired || opportunity.is_internal
        ? { index: false, follow: true }
        : { index: true, follow: true },
    openGraph: {
      title,
      description,
      url,
      type: "article",
      siteName: "FirstOffer",
      images: [
        {
          url: opportunity.company?.logo_url || "/images/hero-journey.webp",
          width: 1200,
          height: 630,
          alt: `${opportunity.role} at ${companyName}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}


export default async function OpportunityDetailPage({ params }: { params: Promise<Params> }) {
  const nonce = await getNonce();
  const { id } = await params;
  const { opportunity, isExpired } = await getCachedOpportunityDetail(id);
  if (!opportunity) notFound();

  const [user, relatedOpportunities] = await Promise.all([
    getUser(),
    getRelatedOpportunities(opportunity, 3),
  ]);
  const isAdmin = isAdminEmail(user?.email);

  const isApplied = user ? await isOpportunityApplied(user.id, id) : false;

  // additional_details is a free-text "anything that doesn't fit elsewhere"
  // catch-all (see components/admin/OpportunityForm.tsx's hint on that
  // field) -- in practice admins sometimes paste a WhatsApp number or other
  // contact info into it, same failure mode Step 15's how_to_apply fix
  // addressed. It's included here (and gated below) for the same reason.
  const hasApplyContent = Boolean(
    opportunity.application_url ||
      opportunity.google_form_url ||
      opportunity.hr_email ||
      opportunity.hr_contact ||
      opportunity.how_to_apply ||
      opportunity.premium_group_hint ||
      opportunity.additional_details,
  );
  // Today's FREE opportunity (admin-picked, see is_free_pick): apply
  // details open free to anyone who signs in with Google (no payment).
  const isFreePick = Boolean(opportunity.is_free_pick) && !opportunity.is_internal;
  const applyUnlocked = isFreePick
    ? Boolean(user)
    : user && hasApplyContent
      ? opportunity.is_internal
        ? await hasInternalAccess(user.id)
        : await hasFullAccess(user.id)
      : false;
  const canShowApply = !isExpired && (!hasApplyContent || applyUnlocked);
  // Android app: no prices or purchase buttons (Google Play policy).
  const inApp = await isAppRequest();

  const fullAccessPrice = getFullAccessPriceInr();
  const fullAccessPriceNote = isFullAccessSaleActive()
    ? `${OFFER_BADGE}: ₹${FULL_ACCESS_SALE_MRP_INR} → ₹${fullAccessPrice} for 3 months, till ${FULL_ACCESS_SALE_END_LABEL}. Back to ₹${FULL_ACCESS_SALE_MRP_INR} from ${FULL_ACCESS_SALE_BACK_LABEL}.`
    : isFullAccessPriceRisePending()
      ? `🔥 Offer: ₹${FULL_ACCESS_NEXT_PRICE_INR} → ₹${fullAccessPrice} for 3 months, ends ${FULL_ACCESS_PRICE_RISE_LABEL}.`
      : `Just ₹${Math.round(fullAccessPrice / 3)}/month — one payment covers 3 months.`;

  const {
    role,
    opportunity_type,
    batch,
    stipend,
    salary,
    location,
    work_mode,
    degree,
    branches,
    eligibility,
    skills,
    responsibilities,
    requirements,
    additional_details,
    how_to_apply,
    hr_email,
    hr_contact,
    deadline,
    company,
  } = opportunity;

  const applyAction = !isExpired ? getApplyAction(opportunity) : null;

  // Auto-applies to every opportunity whose resolved apply link is a Google
  // Form (see isGoogleFormLink()'s comment above) — opportunity.premium_group_hint
  // overrides it when the admin has explicitly set a different answer for
  // this specific listing.
  const premiumGroupHint = opportunity.premium_group_hint?.trim()
    ? opportunity.premium_group_hint.trim()
    : isGoogleFormLink(applyAction?.href)
      ? DEFAULT_PREMIUM_GROUP_HINT
      : null;
  const compensation = [stipend, salary].filter(Boolean);
  const workModeLabel = work_mode ? WORK_MODE_LABELS[work_mode] : null;
  const deadlineLabel = formatDate(deadline);
  const companyName = company?.name ?? "";
  const { a, b } = avatarGradient(companyName || role);

  const overviewParts = [
    opportunity_type && TYPE_LABELS[opportunity_type],
    companyName && `at ${companyName}`,
    location,
    workModeLabel,
    batch.length > 0 && `open to the ${batch.join(" / ")} batch${batch.length > 1 ? "es" : ""}`,
  ].filter(Boolean);

  // Structured data:
  // Valid JobPosting schema is only applied to ACTIVE opportunities.
  // Google guidance explicitly says to remove JobPosting schema or set validThrough in past for expired jobs.
  const jobPostingJsonLd = !isExpired ? buildJobPostingJsonLd(opportunity) : null;
  const breadcrumbsJsonLd = buildJobBreadcrumbsJsonLd(opportunity);

  return (
    <main className="page opportunity-detail no-copy">
      <NoCopyGuard />
      {/* BreadcrumbList schema */}
      {/* eslint-disable-next-line react/no-danger -- JSON-LD requires raw script content */}
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }}
      />

      {/* JobPosting schema for Google for Jobs */}
      {jobPostingJsonLd && (
        /* eslint-disable-next-line react/no-danger -- JSON-LD requires raw script content */
        <script
          type="application/ld+json"
        nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jobPostingJsonLd) }}
        />
      )}

      <div className="container" style={{ maxWidth: 760, padding: 0 }}>
        {/* Visual Breadcrumbs */}
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link prefetch={false} href="/">Home</Link>
          <span className="breadcrumbs-sep" aria-hidden="true">/</span>
          <Link prefetch={false} href="/fresher-jobs">Fresher Jobs</Link>
          <span className="breadcrumbs-sep" aria-hidden="true">/</span>
          <span className="breadcrumbs-current" aria-current="page">
            {companyName ? `${role} at ${companyName}` : role}
          </span>
        </nav>

        {isAdmin && (
          <div className="admin-quick-actions">
            <span className="admin-quick-actions-label">Admin</span>
            <Link prefetch={false} className="btn btn-secondary btn-sm" href={`/admin/opportunities/${id}/edit`}>
              Edit
            </Link>
            <AdminDeleteOpportunityButton id={id} role={role} />
          </div>
        )}

        {isExpired && (
          <div className="expired-banner" role="alert">
            <div className="expired-banner-header">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>Applications Closed for This Position</span>
            </div>
            <p>
              This job opening at {companyName || "the company"} has reached its deadline or expired.
              FirstOffer updates listings daily so you only spend time on active fresher jobs. Explore
              similar live openings below.
            </p>
            <div className="expired-banner-actions">
              <Link prefetch={false} className="btn btn-primary btn-sm" href="/fresher-jobs">
                Browse Live Fresher Jobs
              </Link>
              <Link prefetch={false} className="btn btn-secondary btn-sm" href="/tech-jobs">
                Tech Jobs
              </Link>
            </div>
          </div>
        )}

        <header className="card detail-header">
          {companyName && (
            <div className="detail-company-row">
              <span
                className="company-avatar"
                style={{ ["--avatar-a" as string]: a, ["--avatar-b" as string]: b }}
              >
                {initials(companyName)}
              </span>
              <p className="opportunity-company" style={{ fontSize: 14 }}>
                {company?.slug && !opportunity.is_internal ? (
                  <Link prefetch={false} href={`/companies/${company.slug}`} title={`More ${companyName} jobs for freshers`}>
                    {companyName}
                  </Link>
                ) : (
                  companyName
                )}
              </p>
            </div>
          )}

          <h1>{role}</h1>

          <div className="detail-meta-row">
            {opportunity.is_immediate_hiring && <span className="badge badge-immediate">⚡ Immediate Hiring</span>}
            {opportunity_type && <span className={`badge badge-${opportunity_type}`}>{TYPE_LABELS[opportunity_type]}</span>}
            {location && <span className="badge badge-neutral">{location}</span>}
            {workModeLabel && <span className="badge badge-neutral">{workModeLabel}</span>}
            {batch.length > 0 && <span className="badge badge-neutral">Batch {batch.join(" / ")}</span>}
            {isExpired && <span className="badge badge-urgency-critical">Expired</span>}
          </div>

          {compensation.length > 0 && <p className="opportunity-comp">{compensation.join(" · ")}</p>}

          {isFreePick && !isExpired && (
            <div className="free-pick-detail-note">
              <strong>Free today</strong> —{" "}
              {user ? "apply details are unlocked for you, free." : "sign in with Google to see the apply details, free."}{" "}
              <Link prefetch={false} href="/opportunities">Want every opportunity like this? Unlock all &rarr;</Link>
            </div>
          )}

          {!isExpired && (
            <>
              {canShowApply && applyAction && (
                <div className="apply-inline">
                  <ApplyLink action={applyAction} initialApplied={isApplied} isSignedIn={Boolean(user)} opportunityId={id} />
                  <ApplyTracker opportunityId={id} initialApplied={isApplied} isSignedIn={Boolean(user)} />
                </div>
              )}
              {canShowApply && !applyAction && (
                <div className="apply-inline">
                  <ApplyTracker opportunityId={id} initialApplied={isApplied} isSignedIn={Boolean(user)} />
                </div>
              )}
              {!canShowApply && (
                <div className="apply-inline">
                  {isFreePick && !user ? (
                    <Link prefetch={false}
                      className="btn btn-primary apply-now"
                      href={`/login?next=${encodeURIComponent(`/opportunities/${id}`)}`}
                    >
                      Sign in with Google to apply — free
                    </Link>
                  ) : inApp ? (
                    <AppMembersOnlyNote isSignedIn={Boolean(user)} next={`/opportunities/${id}`} />
                  ) : opportunity.is_internal ? (
                    <UnlockContactCard
                      opportunityId={id}
                      isSignedIn={Boolean(user)}
                      price={getInternalPriceInr()}
                      wasPrice={isDiwaliOfferActive() ? INTERNAL_SALE_MRP_INR : undefined}
                      priceNote={
                        isDiwaliOfferActive()
                          ? `${OFFER_BADGE}: ₹${INTERNAL_SALE_MRP_INR} → ₹${getInternalPriceInr()} for 3 months, till ${FULL_ACCESS_SALE_END_LABEL}. Back to ₹${INTERNAL_SALE_MRP_INR} from ${FULL_ACCESS_SALE_BACK_LABEL}.`
                          : undefined
                      }
                      product="internal_hr"
                    />
                  ) : (
                    <UnlockContactCard
                      opportunityId={id}
                      isSignedIn={Boolean(user)}
                      memberLabel={await getStudentCountLabel()}
                      price={fullAccessPrice}
                      wasPrice={isFullAccessSaleActive() ? FULL_ACCESS_SALE_MRP_INR : undefined}
                      priceNote={fullAccessPriceNote}
                    />
                  )}
                </div>
              )}
            </>
          )}

          <div className="resume-tip-banner">
            <span className="resume-tip-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path
                  d="M9 18h6M10 21h4M12 3a6 6 0 00-6 6c0 2.5 1.5 4 2.5 5.2.5.6.5 1 .5 1.8h6c0-.8 0-1.2.5-1.8C16.5 13 18 11.5 18 9a6 6 0 00-6-6z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <p>
              <strong>Tailor your resume to the JD.</strong> That&apos;s what actually gets freshers shortlisted.{" "}
              <Link prefetch={false} href={`/resume-match?opportunityId=${id}`}>Check your resume&apos;s keyword match &rarr;</Link>
            </p>
          </div>
        </header>

        {overviewParts.length > 0 && (
          <section className="card">
            <h2>About the opportunity</h2>
            <p>
              A {overviewParts.join(" · ")}
              {compensation.length > 0 ? ` — compensation: ${compensation.join(" · ")}.` : "."}
            </p>
          </section>
        )}

        {(degree.length > 0 || branches.length > 0 || eligibility) && (
          <section className="card">
            <h2>Eligibility Criteria</h2>
            {degree.length > 0 && <p>Degree: {degree.join(", ")}</p>}
            {branches.length > 0 && <p>Branch: {branches.join(", ")}</p>}
            {eligibility && <p className="preserve-whitespace">{eligibility}</p>}
          </section>
        )}

        {splitSkills(skills).length > 0 && (
          <section className="card">
            <h2>Required Skills</h2>
            <p className="opportunity-skills">
              {splitSkills(skills).map((skill) => (
                <span className="skill-chip" key={skill}>
                  {skill}
                </span>
              ))}
            </p>
          </section>
        )}

        {responsibilities.length > 0 && (
          <section className="card">
            <h2>Responsibilities</h2>
            <ul>
              {responsibilities.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        {requirements.length > 0 && (
          <section className="card">
            <h2>Requirements</h2>
            <ul>
              {requirements.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Job details are public (visitors + Google); only contact/apply
            info inside the text is masked until unlocked (lib/seo/mask-contact.ts). */}
        {additional_details && (
          <section className="card">
            <h2>Job Details</h2>
            <p className="preserve-whitespace">
              {canShowApply ? additional_details : maskContact(additional_details)}
            </p>
          </section>
        )}

        {!isExpired &&
          ((canShowApply
            ? Boolean(how_to_apply || hr_email || hr_contact || premiumGroupHint)
            : hasApplyContent) ||
            deadlineLabel) && (
          <section className={`card${canShowApply ? " no-copy" : ""}`}>
            <h2>Application Information</h2>
            {canShowApply && how_to_apply && <p className="preserve-whitespace">{how_to_apply}</p>}
            {canShowApply && hr_email && (
              <p>
                HR Email:{" "}
                <span className="allow-copy">
                  <a href={`mailto:${hr_email}`}>{hr_email}</a>
                </span>{" "}
                <CopyEmailButton email={hr_email} />
              </p>
            )}
            {canShowApply && hr_contact && <p>HR Contact: {hr_contact}</p>}
            {canShowApply && premiumGroupHint && (
              <p className="premium-group-hint">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <rect x="3" y="11" width="18" height="10" rx="2" />
                  <path d="M7 11V7a5 5 0 0110 0v4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>
                  Some application forms for this role ask for a <strong>&quot;Premium Membership Group&quot;</strong> —
                  if yours does, enter: <strong>{premiumGroupHint}</strong>
                </span>
              </p>
            )}
            {!canShowApply && hasApplyContent && (
              <p className="unlock-contact-desc">
                {inApp
                  ? "How to apply — including any email, contact, or application link — is available to FirstOffer members."
                  : "How to apply — including any email, contact, or application link — is locked. Unlock above to view it."}
              </p>
            )}
            {deadlineLabel && <p>Application Deadline: {deadlineLabel}</p>}
          </section>
        )}

        {!isExpired && canShowApply && applyAction && (
          <ApplyLink action={applyAction} className="btn-block" initialApplied={isApplied} isSignedIn={Boolean(user)} opportunityId={id} />
        )}

        {/* Related Opportunities Section */}
        {relatedOpportunities.length > 0 && (
          <section className="related-jobs-section">
            <div className="related-jobs-header">
              <div>
                <h2>Related Fresher Jobs &amp; Opportunities</h2>
                <p>Explore more live openings matching your background and interests.</p>
              </div>
              <Link prefetch={false} href="/fresher-jobs">
                View all jobs
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
            <div className="opportunity-grid">
              {relatedOpportunities.map((relOpp) => (
                <OpportunityCard key={relOpp.id} opportunity={relOpp} isSignedIn={Boolean(user)} />
              ))}
            </div>
          </section>
        )}
      </div>

      {!isExpired && canShowApply && applyAction && (
        <div className="apply-bar">
          <ApplyLink action={applyAction} initialApplied={isApplied} isSignedIn={Boolean(user)} opportunityId={id} />
        </div>
      )}
    </main>
  );
}
