import type { Metadata } from "next";
import Link from "next/link";
import OpportunityCard from "@/components/OpportunityCard";
import UnlockContactCard from "@/components/UnlockContactCard";
import ReferralOpeningApply from "@/components/ReferralOpeningApply";
import ReferralOpeningPreview, { toPublicOpening } from "@/components/ReferralOpeningPreview";
import { getActiveReferralOpenings, getMyReferralApplications } from "@/lib/data/referral-openings";
import AppMembersOnlyNote from "@/components/AppMembersOnlyNote";
import { isAppRequest } from "@/lib/nativeAppServer";
import { getInternalOpportunities } from "@/lib/data/opportunities";
import { getUser } from "@/lib/supabase/auth";
import { hasInternalAccess, hasSdePremiumAccess } from "@/lib/data/subscriptions";
import { SDE_PREMIUM_PRICE_INR, FULL_ACCESS_SALE_END_LABEL, INTERNAL_PRICE_INR, INTERNAL_SALE_MRP_INR, getInternalPriceInr, isDiwaliOfferActive, OFFER_BADGE, FULL_ACCESS_SALE_BACK_LABEL } from "@/lib/payments/razorpay";
import { getSiteUrl } from "@/lib/site-url";
import { getNonce } from "@/lib/security/csp";
import { buildLandingBreadcrumbsJsonLd } from "@/lib/seo/job-posting";

// New kits (28 Nov 2026) — shown first with a NEW badge.
const NEW_KITS = [
  {
    slug: "technical",
    emoji: "🧠",
    title: "Most-Asked Technical Questions",
    topics: "35 questions · OOPs · DBMS & SQL · OS · Networks · Web · Testing · your project · role-wise plan",
  },
  {
    slug: "hr",
    emoji: "🤝",
    title: "HR & Managerial Round",
    topics: "26 questions · Tell me about yourself · relocation, bond, salary · STAR stories · sample answers",
  },
];

const DATA_AI_KITS = [
  { slug: "sql", emoji: "🗄️", title: "SQL for Data Analysts", topics: "Joins · ranking · window functions · duplicates" },
  { slug: "python", emoji: "🐼", title: "Python & Pandas", topics: "Cleaning · groupby · merge · dates · outliers" },
  { slug: "excel", emoji: "📊", title: "Excel, Statistics & Power BI", topics: "Lookups · pivots · p-values · A/B tests · DAX" },
  { slug: "ml", emoji: "🤖", title: "Machine Learning Basics", topics: "Overfitting · metrics · trees · scaling · K-means" },
  { slug: "genai", emoji: "✨", title: "Generative AI & LLMs", topics: "Prompting · embeddings · RAG · evaluation · safety" },
];

// Deliberately excluded from Google's index (see the noindex comment in
// generateMetadata below) — this product is meant to be discovered by
// visitors of the site itself, not search engines, since the entire pitch
// is "these roles aren't posted publicly."
export const metadata: Metadata = {
  title: "Internal HR Openings — Exclusive Roles",
  description:
    `Exclusive openings shared directly by HRs and recruiters, with significantly lower competition than public listings. ₹${INTERNAL_PRICE_INR} for 3 months.`,
  alternates: { canonical: `${getSiteUrl()}/internal-openings` },
  robots: { index: false, follow: true },
};

// The paywall/marketing page for the site's second, fully independent
// subscription product (see lib/payments/razorpay.ts's getProductConfig
// and the design note on the `subscriptions` table in supabase/schema.sql).
// Anyone signed in or out can browse this page and see which internal
// roles exist — OpportunityCard never renders apply details (HR email,
// application link, how-to-apply text), so nothing gated leaks here. The
// actual unlock happens on an individual opportunity's detail page
// (app/opportunities/[id]/page.tsx), exactly like the ₹49/month product.
// Fixed number of locked "mystery" teaser slots shown to a visitor who
// hasn't unlocked yet — deliberately NOT tied to the real count of internal
// openings that day (see MYSTERY_SLOT_COUNT below). The actual number of
// openings is still shown honestly as text; only the identity of the
// companies/roles behind that number is withheld, which is the actual
// paywall — see applyInternalFilter/getInternalOpportunities for the
// exclusion that backs this on the public listings side too.
const MYSTERY_SLOT_COUNT = 6;

export default async function InternalOpeningsPage() {
  const nonce = await getNonce();
  const user = await getUser();
  const isUnlocked = user ? await hasInternalAccess(user.id) : false;
  // Android app: no prices or purchase buttons (Google Play policy).
  const inApp = await isAppRequest();
  // A locked visitor never needs the actual company/role rows — only the
  // total count for the "N exclusive openings" line — so this fetches just
  // 1 row (discarded below) instead of the real listing data whenever
  // locked. Real rows are only ever fetched, and only ever rendered, once
  // isUnlocked is true.
  const { opportunities, total } = await getInternalOpportunities(isUnlocked ? 50 : 1);
  // Referral companies added at /admin/referral-openings. Locked visitors
  // only see how many there are, never the company names.
  const allReferralOpenings = await getActiveReferralOpenings();
  // SDE Premium Group referrals get their own section; the regular section
  // keeps the Internal HR-only ones.
  const premiumOpenings = allReferralOpenings.filter((o) => o.is_premium);
  const referralOpenings = allReferralOpenings.filter((o) => !o.is_premium);
  // Premium = the ₹199 SDE Premium plan, or Internal HR (premium included).
  const isPremiumUnlocked = isUnlocked || (user ? await hasSdePremiumAccess(user.id) : false);
  const myReferralApps = isPremiumUnlocked && user ? await getMyReferralApplications(user.id) : {};
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const referralDefaults: Record<string, string> = {
    email: String(meta.referral_email ?? user?.email ?? ""),
    mobile: String(meta.referral_mobile ?? ""),
  };
  for (const k of ["linkedin", "github", "coding", "portfolio", "college", "experience", "notice"]) {
    if (typeof meta[`referral_${k}`] === "string") referralDefaults[k] = meta[`referral_${k}`] as string;
  }

  const breadcrumbsJsonLd = buildLandingBreadcrumbsJsonLd("Internal HR Openings", "/internal-openings");

  return (
    <main className="page page-wide">
      {/* eslint-disable-next-line react/no-danger -- JSON-LD requires raw script content */}
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }}
      />

      <div className="container">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span className="breadcrumbs-sep" aria-hidden="true">/</span>
          <span className="breadcrumbs-current" aria-current="page">Internal HR Openings</span>
        </nav>

        <section className="internal-hr-hero">
          <span className="internal-hr-hero-badge">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Exclusive Access
          </span>
          <h1 className="internal-hr-hero-title">Get Jobs Before Everyone Else</h1>
          <p className="internal-hr-hero-sub">
            Exclusive openings shared directly by HRs &amp; recruiters — with significantly lower competition.
          </p>

          <ul className="internal-hr-hero-checklist">
            <li>🤝 Get referred at Accenture, IBM, Deloitte, Capgemini, Cognizant & more</li>
            <li>⭐ SDE Premium Group referrals included — no extra payment</li>
            <li>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Direct HR-shared openings
            </li>
            <li>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Low-competition opportunities
            </li>
            <li>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Early access to fresh roles
            </li>
            <li>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Roles that may not be widely posted
            </li>
            <li>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Bonus: 8 Interview Question Kits (PDF) — 2 new
            </li>
          </ul>

          {isUnlocked ? (
            <p className="internal-hr-hero-unlocked">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              You&apos;re unlocked — open any opening below to see the full apply details.
            </p>
          ) : (
            <div id="unlock-internal-hr">
              {inApp ? (
                <AppMembersOnlyNote
                  isSignedIn={Boolean(user)}
                  next="/internal-openings"
                  what="Internal HR Openings are available to FirstOffer Internal HR members."
                />
              ) : (
                <UnlockContactCard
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
              )}
            </div>
          )}
        </section>

        {/* ⭐ SDE Premium Group (Dec 2026): premium referrals, marked
            "SDE Premium Group referral" at /admin/referral-openings. Unlocked by
            the ₹199 / 1-month SDE Premium plan or by Internal HR. Locked
            visitors see company details only (toPublicOpening). */}
        <section className={`sde-premium ${isPremiumUnlocked ? "is-unlocked" : "is-locked"}`} id="sde-premium">
          <div className="sde-premium-head">
            <span className="sde-premium-badge">⭐ SDE PREMIUM GROUP</span>
            <span aria-label="Rated 5 out of 5" className="sde-premium-stars">
              ★★★★★
            </span>
          </div>
          <h2>
            Premium referrals at top tech companies —{" "}
            <span className="sde-premium-accent">100% unlocked for every member</span>
          </h2>
          <p className="sde-premium-sub">
            Hand-picked SDE, data and AI referral openings, each with the referral form, JD and Job ID — so you can
            request your referral in minutes, not hours of searching.
          </p>
          <ul className="sde-premium-perks">
            <li>✅ Every premium referral opening, the moment we post it</li>
            <li>✅ Referral form, JD link and Job ID for each role</li>
            <li>✅ Freshers &amp; 2025–2028 batches — eligibility shown upfront</li>
            <li>✅ Already on Internal HR? It&apos;s included in your plan</li>
          </ul>

          {isPremiumUnlocked && user ? (
            premiumOpenings.length > 0 ? (
              <div className="referral-openings-list">
                {premiumOpenings.map((o) => (
                  <ReferralOpeningApply
                    appliedAt={myReferralApps[o.id] ?? null}
                    defaults={referralDefaults}
                    key={o.id}
                    opening={o}
                  />
                ))}
              </div>
            ) : (
              <div className="referral-openings-empty">
                You&apos;re in! New premium referrals will appear here as soon as we post them — check back soon.
              </div>
            )
          ) : (
            <>
              {premiumOpenings.length > 0 && (
                <div className="referral-openings-list">
                  {premiumOpenings.slice(0, 6).map((o) => (
                    <ReferralOpeningPreview key={o.id} opening={toPublicOpening(o)} />
                  ))}
                </div>
              )}
              <div className="sde-premium-unlock">
                {inApp ? (
                  <AppMembersOnlyNote
                    isSignedIn={Boolean(user)}
                    next="/internal-openings#sde-premium"
                    what="Premium referrals are available to FirstOffer SDE Premium members."
                  />
                ) : (
                  <UnlockContactCard isSignedIn={Boolean(user)} price={SDE_PREMIUM_PRICE_INR} product="sde_premium" />
                )}
              </div>
            </>
          )}
        </section>

        {/* Referrals: always shown. Company-wise referrals are posted by the
            admin at /admin/referral-openings (lib/data/referral-openings.ts →
            components/ReferralOpeningApply.tsx). Members see each company's
            apply form, or an empty state until one is posted; locked visitors
            see company details (ReferralOpeningPreview) but never the referrer's
            email, apply link, JD link or applicant note. */}
        <section className={`referral-openings ${isUnlocked ? "is-unlocked" : "is-locked"}`} id="referral-openings">
          <span className="interview-kit-eyebrow">Referrals · Members only</span>
          <h2>
            🤝{" "}
            {referralOpenings.length > 0
              ? `${referralOpenings.length} compan${referralOpenings.length === 1 ? "y is" : "ies are"} accepting referrals now`
              : "Get referred by our employees"}
          </h2>
          <p>
            We post referral openings here company-wise. Share your resume, email, mobile and the details each company
            asks for — our employees will refer you and we&apos;ll reach out on your email or mobile.
          </p>
          {isUnlocked && user ? (
            referralOpenings.length > 0 ? (
              <div className="referral-openings-list">
                {referralOpenings.map((o) => (
                  <ReferralOpeningApply
                    appliedAt={myReferralApps[o.id] ?? null}
                    defaults={referralDefaults}
                    key={o.id}
                    opening={o}
                  />
                ))}
              </div>
            ) : (
              <div className="referral-openings-empty">
                No referral openings right now. New companies will appear here as soon as we post them — check back soon.
              </div>
            )
          ) : referralOpenings.length > 0 ? (
            // Locked: company details only — contact/apply fields are stripped
            // server-side by toPublicOpening() and never sent to the browser.
            <div className="referral-openings-list">
              {referralOpenings.map((o) => (
                <ReferralOpeningPreview key={o.id} opening={toPublicOpening(o)} />
              ))}
            </div>
          ) : (
            <a className="btn btn-secondary referral-locked-cta" href="#unlock-internal-hr">
              🔒 Unlock Internal HR to get referred
            </a>
          )}
        </section>

        {/* Members-only perk: Career Kit 2027 (included with Internal HR since
            17 Nov 2026) — downloads live on /career-kit, served by app/api/career-kit. */}
        <section className={`interview-kit ${isUnlocked ? "is-unlocked" : "is-locked"}`}>
          <span aria-hidden="true" className="interview-kit-icon" style={{ fontSize: 26 }}>
            📇
          </span>
          <div className="interview-kit-body">
            <span className="interview-kit-eyebrow">Career Kit 2027 · Included</span>
            <h2>3,100+ HR contacts, 740+ HR emails &amp; 500+ career links</h2>
            <p>
              Company-wise HR contacts, a 12-country HR email directory, 500+ official career pages, the referral guide,
              referral mail template and an ATS-friendly resume template — 8 files, download and keep.
            </p>
          </div>
          {isUnlocked ? (
            <a className="btn btn-primary interview-kit-cta" href="/career-kit">
              Open Career Kit
            </a>
          ) : (
            <a className="btn btn-secondary interview-kit-cta" href="#unlock-internal-hr">
              🔒 Unlock to download
            </a>
          )}
        </section>

        {/* NEW (28 Nov 2026): Technical + HR/managerial round kits — same
            members-only route (?kit=technical | hr), highlighted with a NEW badge. */}
        <section className={`kit-list kit-list-new ${isUnlocked ? "is-unlocked" : "is-locked"}`}>
          <div className="kit-list-head">
            <span className="interview-kit-eyebrow">
              <span className="kit-new-badge">NEW</span> Interview Kits · Members only
            </span>
            <h2>🎯 Got an interview? Just prepare these questions</h2>
            <p>
              The technical and HR questions companies actually ask freshers — role-wise, with what the interviewer is
              checking, model answers and the follow-up they&apos;ll ask next.
            </p>
            <div className="kit-list-chips">
              <span>61 questions</span>
              <span>Technical + HR rounds</span>
              <span>Role-wise plan</span>
            </div>
          </div>
          <ul className="kit-list-grid">
            {NEW_KITS.map((k) => (
              <li className="kit-list-item" key={k.slug}>
                <span aria-hidden="true" className="kit-list-emoji">
                  {k.emoji}
                </span>
                <div className="kit-list-text">
                  <strong>
                    {k.title} <span className="kit-new-badge">NEW</span>
                  </strong>
                  <span>{k.topics}</span>
                </div>
                {isUnlocked ? (
                  <a className="btn btn-sm btn-primary" href={`/api/internal/interview-kit?kit=${k.slug}`}>
                    Download
                  </a>
                ) : (
                  <a className="btn btn-sm btn-secondary" href="#unlock-internal-hr">
                    🔒 Unlock
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* Members-only perk: the Coding Interview Kit PDF (served by
            app/api/internal/interview-kit, which re-checks access). */}
        <section className={`interview-kit ${isUnlocked ? "is-unlocked" : "is-locked"}`}>
          <span aria-hidden="true" className="interview-kit-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" strokeLinejoin="round" />
              <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5ZM9 8h7M9 11.5h5" strokeLinecap="round" />
            </svg>
          </span>
          <div className="interview-kit-body">
            <span className="interview-kit-eyebrow">Internal Interview Questions · Members only</span>
            <h2>Coding Interview Kit — 30 questions companies keep asking</h2>
            <p>
              24 must-practice problems plus 6 bonus fresher favourites — each with a simple explanation, tested Python
              solution, complexity, edge cases and the follow-up the interviewer may ask next.
            </p>
          </div>
          {isUnlocked ? (
            <a className="btn btn-primary interview-kit-cta" href="/api/internal/interview-kit">
              Download PDF
            </a>
          ) : (
            <a className="btn btn-secondary interview-kit-cta" href="#unlock-internal-hr">
              🔒 Unlock to download
            </a>
          )}
        </section>

        {/* Data Analytics & AI kits — same members-only route (?kit=…). */}
        <section className={`kit-list ${isUnlocked ? "is-unlocked" : "is-locked"}`}>
          <div className="kit-list-head">
            <span className="interview-kit-eyebrow">Data Analytics &amp; AI · Members only</span>
            <h2>🔥 Most-asked Data &amp; AI interview questions</h2>
            <p>
              The questions that come up again and again in Data Analyst, Data Science and AI/LLM interviews — with
              model answers and the follow-ups interviewers ask next.
            </p>
            <div className="kit-list-chips">
              <span>100 questions</span>
              <span>5 PDF kits</span>
              <span>Tested code &amp; queries</span>
            </div>
          </div>
          <ul className="kit-list-grid">
            {DATA_AI_KITS.map((k) => (
              <li className="kit-list-item" key={k.slug}>
                <span aria-hidden="true" className="kit-list-emoji">
                  {k.emoji}
                </span>
                <div className="kit-list-text">
                  <strong>{k.title}</strong>
                  <span>{k.topics}</span>
                </div>
                {isUnlocked ? (
                  <a className="btn btn-sm btn-primary" href={`/api/internal/interview-kit?kit=${k.slug}`}>
                    Download
                  </a>
                ) : (
                  <a className="btn btn-sm btn-secondary" href="#unlock-internal-hr">
                    🔒 Unlock
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>

        <div className="dashboard-section-header" style={{ marginTop: 40 }}>
          <h2>Internal Openings</h2>
          <p className="section-sub">
            {total === 0
              ? "No internal openings live right now."
              : `${total} exclusive opening${total === 1 ? "" : "s"} shared by HRs today.`}
          </p>
        </div>

        {/* Sets the right expectation for update cadence: unlike the rest of
            the site (new public opportunities appear continuously and get
            one combined digest email a day), this section has no fixed
            schedule — it only changes when an HR actually shares a new
            internal opening with us, which could be daily or could be a
            gap of several days. Without this, "why hasn't this updated in
            2 days?" reads as a bug rather than the expected behavior. */}
        <div className="internal-hr-update-note">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5" strokeLinecap="round" />
            <circle cx="12" cy="16" r="0.5" fill="currentColor" />
          </svg>
          <p>
            This list doesn&apos;t refresh daily like the rest of the site — it updates only when an HR shares a new
            internal opening with us directly, so it may stay the same for a few days at a time.
          </p>
        </div>

        {total === 0 ? (
          <div className="empty-state">
            <h3>No internal openings live right now</h3>
            <p>
              New HR-shared roles are added as they come in — check back soon
              {inApp ? "." : ", or unlock above to get notified first."}
            </p>
          </div>
        ) : isUnlocked ? (
          <div className="opportunity-grid">
            {opportunities.map((opportunity) => (
              <OpportunityCard key={opportunity.id} opportunity={opportunity} isSignedIn={Boolean(user)} />
            ))}
          </div>
        ) : (
          // The suspense/paywall grid: real openings exist (total > 0,
          // confirmed above), but not one real company name or role title
          // renders here — every card shows the exact same generic
          // "Company Hidden" label and the same three value-prop tags,
          // never anything pulled from the actual opportunity rows, so
          // nothing here could be mistaken for genuine content. This
          // replaced an earlier version that used blank shimmering bars
          // instead of readable text/tags — visitors read those as a
          // rendering bug rather than an intentional paywall. Each card
          // still links back up to the unlock card rather than anywhere
          // real, since there's nothing real to link to yet.
          <div className="internal-mystery-grid">
            {Array.from({ length: MYSTERY_SLOT_COUNT }).map((_, index) => (
              <Link
                href="#unlock-internal-hr"
                className="internal-mystery-card"
                key={index}
                aria-label="Locked internal opening — unlock to see the company and role"
              >
                <span className="internal-mystery-lock" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                    <rect x="5" y="11" width="14" height="9" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className="internal-mystery-company">Company Hidden</span>
                <span className="internal-mystery-role">{inApp ? "Members only" : "Role locked until unlock"}</span>
                <div className="internal-mystery-tags" aria-hidden="true">
                  <span className="internal-mystery-tag">Special Hiring</span>
                  <span className="internal-mystery-tag">Low Competition</span>
                  <span className="internal-mystery-tag">Shared by HR</span>
                </div>
                <span className="internal-mystery-cta" aria-hidden="true">{inApp ? "Members only" : "Unlock to Reveal"}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
