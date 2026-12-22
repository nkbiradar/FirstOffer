import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/auth";
import { getUserApplications } from "@/lib/data/user-applications";
import { getStreakSummary } from "@/lib/data/streak";
import StreakCard from "@/components/StreakCard";
import { getUserUnlocks } from "@/lib/data/opportunity-unlocks";
import { getUserSubscription, isSubscriptionAccessActive, hasLegacyFullAccessPricing } from "@/lib/data/subscriptions";
import { isEmailOptedOut } from "@/lib/data/email-preference";
import { MONTHLY_PRICE_INR, LEGACY_MONTHLY_PRICE_INR, INTERNAL_PRICE_INR, getFullAccessPriceInr, getInternalPriceInr } from "@/lib/payments/razorpay";
import OpportunityCard from "@/components/OpportunityCard";
import OutcomeTracker from "@/components/OutcomeTracker";
import CountUp from "@/components/CountUp";
import { syncReferralRewards } from "@/lib/data/referrals";
import { displayName } from "@/lib/data/referral-rewards";
import CancelSubscriptionButton from "@/components/CancelSubscriptionButton";
import { formatRelativeTime } from "@/lib/ui-format";
import type { ApplicationOutcome } from "@/types/supabase";

// "Did you hear back?" only shows up once enough time has passed to be a
// reasonable question — asking the day someone applies is just noise.
const OUTCOME_PROMPT_DELAY_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

type StatusFilter = "all" | "pending" | ApplicationOutcome;
const VALID_FILTERS: StatusFilter[] = ["all", "pending", "interview", "offer", "rejected", "no_response"];

const FILTER_LABELS: Record<StatusFilter, string> = {
  all: "All",
  pending: "Awaiting update",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  no_response: "No response",
};

function StatIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d={path} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// formatRelativeTime (imported above) is built for PAST dates ("2d ago") —
// wrong for a subscription's renewal/cancellation date, which is in the
// future. This is the future-facing counterpart, used only for those two
// fields below.
function formatFutureDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

type SearchParams = { [key: string]: string | string[] | undefined };

// The replacement for the old /applications page — same underlying data
// (user_applications + OutcomeTracker), but framed as a real dashboard:
// summary stat tiles, a status filter, and a panel showing whether this
// user has full site-wide access. Two independent sources feed that panel
// now: a legacy one-time `opportunity_unlocks` row (grandfathered lifetime
// customers from before the pricing switch — `unlocks` here will only
// ever hold 0 or 1 row for a given user) and a recurring `subscriptions`
// row (the current full-access plan — ₹99/month regular, ₹49/month for
// founding members, see lib/data/subscriptions.ts). A
// user has at most one of the two in practice, but both are read so
// whichever applies renders correctly. Deliberately still a server
// component reading a `status` query param, no client-side filtering JS —
// same convention /opportunities already uses for its filter pills, so
// this page degrades gracefully with JS off too.
/** First name from the Google profile ("NAYAN KUMAR" → "Nayan"); "" if none. */
function firstNameOf(meta: Record<string, unknown> | null | undefined): string {
  const raw = String(meta?.given_name ?? meta?.full_name ?? meta?.name ?? "").trim();
  const first = raw.split(/\s+/)[0] ?? "";
  if (!/^[\p{L}.'-]{2,24}$/u.test(first)) return "";
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await getUser();
  if (!user) redirect("/login?next=/dashboard");

  const params = await searchParams;
  const statusParam = Array.isArray(params.status) ? params.status[0] : params.status;
  const status: StatusFilter = VALID_FILTERS.includes(statusParam as StatusFilter)
    ? (statusParam as StatusFilter)
    : "all";

  // Runs first so a free month earned since the last visit is granted
  // before the subscription is read below.
  const firstName = firstNameOf(user.user_metadata);
  // (The referral card is no longer shown, but rewards already earned by
  // earlier referrals are still granted here.)
  await syncReferralRewards(user.id, displayName(user)).catch((e) => {
    console.error("syncReferralRewards threw:", e);
    return null;
  });

  const [applications, unlocks, subscription, internalSubscription, emailOptedOut, isLegacyFullAccessUser] =
    await Promise.all([
      getUserApplications(user.id),
      getUserUnlocks(user.id),
      getUserSubscription(user.id),
      getUserSubscription(user.id, "internal_hr"),
      isEmailOptedOut(user.id),
      hasLegacyFullAccessPricing(user.id),
    ]);

  const interviewCount = applications.filter((a) => a.outcome === "interview").length;
  const offerCount = applications.filter((a) => a.outcome === "offer").length;
  // Legacy one-time payment model: a user has at most one paid row, ever —
  // its presence means grandfathered lifetime access, not "this many
  // opportunities."
  const fullAccessUnlock = unlocks[0] ?? null;
  const subscriptionActive = isSubscriptionAccessActive(subscription);
  const hasFullAccess = Boolean(fullAccessUnlock) || subscriptionActive;
  const internalActive = isSubscriptionAccessActive(internalSubscription);
  // A one-time monthly payment (current model) stores an Order id here
  // ("order_..."); a real recurring Autopay mandate from before the switch
  // stores a Subscription id ("sub_...") — see
  // app/api/subscriptions/create/route.ts's comment. Used to show accurate
  // "pay again" vs "renews"/Cancel copy for each case.
  const isManualFullAccess = !subscription?.razorpay_subscription_id.startsWith("sub_");
  const isManualInternal = !internalSubscription?.razorpay_subscription_id.startsWith("sub_");

  const filtered =
    status === "all"
      ? applications
      : status === "pending"
        ? applications.filter((a) => !a.outcome)
        : applications.filter((a) => a.outcome === status);

  return (
    <main className="page page-wide">
      <div className="container">
        <div className="page-header">
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            Dashboard
          </span>
          <h1>Welcome back{firstName ? `, ${firstName}` : ""} 👋</h1>
          <p>Every opportunity you&apos;ve applied to and unlocked, all in one place.</p>
        </div>

        {hasFullAccess && (
          <div className="access-unlocked-banner">
            <span className="access-unlocked-icon" aria-hidden="true">✅</span>
            <p>
              <strong>You&apos;re ready to apply!</strong> Full apply access is unlocked — HR emails, official
              application links, and Google Forms are visible on every opportunity.
            </p>
          </div>
        )}

        {/* Internal HR perk: Resume Makeover (app/resume → /api/resume-review/member). */}
        {(hasFullAccess || internalActive) && (
          <section className="member-resume-card" aria-labelledby="member-resume-title">
            <span className="member-resume-icon" aria-hidden="true">📄</span>
            <div className="member-resume-text">
              <span className="member-resume-eyebrow">Included in your plan</span>
              <strong id="member-resume-title">Get your resume reviewed by top MNC HRs</strong>
              <span>
                Our team rebuilds it into a 90%+ ATS-friendly resume for the role you want — delivered to your email
                within 24 hours.
              </span>
            </div>
            <Link prefetch={false} className="btn btn-primary member-resume-btn" href="/resume#makeover">
              Review my resume
            </Link>
          </section>
        )}

        {/* "Share your win" — open to every signed-in student. Submissions are
            saved as drafts; the admin verifies and publishes them from
            /admin/testimonials, and they then appear in the site's
            "got an interview call at..." popup and Success Stories. */}
        <section className="share-story-banner" aria-labelledby="share-win-title">
          <span className="share-story-banner-icon" aria-hidden="true">🎉</span>
          <div className="share-story-banner-text">
            <strong id="share-win-title">
              {interviewCount + offerCount > 0
                ? "Congrats on your interview / offer! Share it with us"
                : "Got an interview call or an offer? Share it with us"}
            </strong>
            <span>We&apos;ll feature your win on FirstOffer. Takes 1 minute and keeps other freshers going.</span>
          </div>
          <div className="share-story-banner-actions">
            <Link prefetch={false} className="share-story-btn" href="/share-your-story?outcome=interview">
              📞 Got an interview call
            </Link>
            <Link prefetch={false} className="share-story-btn share-story-btn-primary" href="/share-your-story?outcome=selected">
              🏆 Got an offer
            </Link>
          </div>
        </section>


        <StreakCard summary={await getStreakSummary(user.id, user.user_metadata?.weekly_goal)} />

        <div className="dashboard-stats">
          <div className="admin-stat">
            <span className="admin-stat-icon">
              <StatIcon path="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </span>
            <span className="admin-stat-value">
              <CountUp value={applications.length} />
            </span>
            <span className="admin-stat-label">Applications Tracked</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-icon">
              <StatIcon path="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3zM9 12l2 2 4-4" />
            </span>
            <span className="admin-stat-value">
              <CountUp value={interviewCount} />
            </span>
            <span className="admin-stat-label">Interview Calls</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-icon">
              <StatIcon path="M12 15a4 4 0 100-8 4 4 0 000 8zM6 21l1.5-4.5M18 21l-1.5-4.5" />
            </span>
            <span className="admin-stat-value">
              <CountUp value={offerCount} />
            </span>
            <span className="admin-stat-label">Offers</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-icon">
              <StatIcon
                path={
                  hasFullAccess
                    ? "M5 13l4 4L19 7"
                    : "M12 15v2M7 10V7a5 5 0 0110 0v3M5 10h14v9a2 2 0 01-2 2H7a2 2 0 01-2-2v-9z"
                }
              />
            </span>
            <span className="admin-stat-value">{hasFullAccess ? "Unlocked" : "Locked"}</span>
            <span className="admin-stat-label">Full Site Access</span>
          </div>
        </div>

        <div className="toolbar">
          <div className="dashboard-tabs">
            {VALID_FILTERS.map((f) => (
              <Link prefetch={false}
                key={f}
                href={f === "all" ? "/dashboard" : `/dashboard?status=${f}`}
                className={`filter-pill ${status === f ? "active" : ""}`}
              >
                {FILTER_LABELS[f]}
              </Link>
            ))}
          </div>
        </div>

        {applications.length === 0 ? (
          <div className="empty-state">
            <h3>No applications tracked yet</h3>
            <p>Open an opportunity and click &quot;Mark as Applied&quot; to track it here.</p>
            <Link prefetch={false} className="btn btn-secondary btn-sm" href="/opportunities">
              Browse Opportunities
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <h3>Nothing in this filter yet</h3>
            <p>Try a different status, or view all your applications.</p>
            <Link prefetch={false} className="btn btn-secondary btn-sm" href="/dashboard">
              View All
            </Link>
          </div>
        ) : (
          <div className="opportunity-grid">
            {filtered.map((opportunity) => (
              <div className="application-item" key={opportunity.id}>
                <OpportunityCard opportunity={opportunity} isSignedIn />
                <OutcomeTracker
                  opportunityId={opportunity.id}
                  appliedLabel={formatRelativeTime(opportunity.applied_at)}
                  initialOutcome={opportunity.outcome}
                  eligibleForPrompt={Date.now() - new Date(opportunity.applied_at).getTime() >= OUTCOME_PROMPT_DELAY_MS}
                  canShareStory
                />
              </div>
            ))}
          </div>
        )}

        <div className="dashboard-section">
          <div className="dashboard-section-header">
            <h2>Site access</h2>
          </div>

          {fullAccessUnlock ? (
            <div className="unlock-list">
              <div className="unlock-item" style={{ cursor: "default" }}>
                <span className="unlock-item-avatar">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                    <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <div className="unlock-item-body">
                  <p className="unlock-item-role">Full access — every opportunity, unlocked</p>
                  <p className="unlock-item-meta">One-time payment · never expires</p>
                </div>
                <span className="unlock-item-amount">
                  ₹{(fullAccessUnlock.amount_paise / 100).toFixed(0)}
                  <span className="unlock-item-date">{formatRelativeTime(fullAccessUnlock.paid_at) ?? ""}</span>
                </span>
              </div>
            </div>
          ) : subscription && subscription.status !== "created" ? (
            <div className="unlock-list">
              <div className="unlock-item" style={{ cursor: "default" }}>
                <span className="unlock-item-avatar">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                    <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <div className="unlock-item-body">
                  <p className="unlock-item-role">
                    {subscriptionActive ? "Full access — every opportunity, unlocked" : "Membership ended"}
                  </p>
                  <p className="unlock-item-meta">
                    {subscriptionActive && isManualFullAccess && (
                      <>
                        ₹{((subscription?.amount_paise ?? 0) / 100).toFixed(0)} one-time payment
                        {subscription?.current_period_end && (
                          <> · valid until {formatFutureDate(subscription.current_period_end)}<span data-app-hide>, pay again anytime to keep it going</span></>
                        )}
                      </>
                    )}
                    {subscriptionActive && !isManualFullAccess && !subscription?.cancelled_at && (
                      <>
                        ₹{((subscription?.amount_paise ?? 0) / 100).toFixed(0)}/month membership
                        {subscription?.current_period_end && <> · renews {formatFutureDate(subscription.current_period_end)}</>}
                      </>
                    )}
                    {subscriptionActive && !isManualFullAccess && subscription?.cancelled_at && (
                      <>
                        Cancelled — access ends{" "}
                        {subscription?.current_period_end ? formatFutureDate(subscription.current_period_end) : "at period end"}
                      </>
                    )}
                    {!subscriptionActive && <span data-app-hide>Pay again from any opportunity page to unlock access</span>}
                  </p>
                </div>
                {subscriptionActive && !isManualFullAccess && !subscription?.cancelled_at && <CancelSubscriptionButton />}
                {!subscriptionActive && (
                  <Link prefetch={false} className="btn btn-secondary btn-sm" href="/opportunities" data-app-hide>
                    Pay again
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <h3>Full access not unlocked yet</h3>
              <p data-app-hide>
                A ₹{getFullAccessPriceInr()} one-time payment unlocks
                the application link, Google Form, and HR email/contact on <strong>every</strong> opportunity on
                FirstOffer — including new ones as they go live — for 3 months. No auto-renewal; pay again whenever
                you want to keep it going.
              </p>
              {isLegacyFullAccessUser && (
                <p style={{ fontSize: 13, fontWeight: 600, opacity: 0.8 }} data-app-hide>
                  🔒 You&apos;ve got founding-member pricing locked in at ₹{LEGACY_MONTHLY_PRICE_INR}/month — new
                  members now pay ₹{MONTHLY_PRICE_INR}.
                </p>
              )}
              <Link prefetch={false} className="btn btn-secondary btn-sm" href="/opportunities">
                Browse Opportunities
              </Link>
            </div>
          )}
        </div>

        <div className="dashboard-section">
          <div className="dashboard-section-header">
            <h2>🔥 Internal HR Openings access</h2>
          </div>

          {internalSubscription && internalSubscription.status !== "created" ? (
            <div className="unlock-list">
              <div className="unlock-item unlock-item-internal" style={{ cursor: "default" }}>
                <span className="unlock-item-avatar unlock-item-avatar-internal">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                    <rect x="5" y="11" width="14" height="9" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <div className="unlock-item-body">
                  <p className="unlock-item-role">
                    {internalActive ? "Internal HR Openings — unlocked" : "Membership ended"}
                  </p>
                  <p className="unlock-item-meta">
                    {internalActive && isManualInternal && (
                      <>
                        ₹{((internalSubscription?.amount_paise ?? INTERNAL_PRICE_INR * 100) / 100).toFixed(0)} one-time payment
                        {internalSubscription?.current_period_end && (
                          <> · valid until {formatFutureDate(internalSubscription.current_period_end)}<span data-app-hide>, pay again anytime to keep it going</span></>
                        )}
                      </>
                    )}
                    {internalActive && !isManualInternal && !internalSubscription?.cancelled_at && (
                      <>
                        ₹39/month membership
                        {internalSubscription?.current_period_end && (
                          <> · renews {formatFutureDate(internalSubscription.current_period_end)}</>
                        )}
                      </>
                    )}
                    {internalActive && !isManualInternal && internalSubscription?.cancelled_at && (
                      <>
                        Cancelled — access ends{" "}
                        {internalSubscription?.current_period_end
                          ? formatFutureDate(internalSubscription.current_period_end)
                          : "at period end"}
                      </>
                    )}
                    {!internalActive && <span data-app-hide>Pay again from /internal-openings to unlock access</span>}
                  </p>
                </div>
                {internalActive && !isManualInternal && !internalSubscription?.cancelled_at && (
                  <CancelSubscriptionButton product="internal_hr" />
                )}
                {!internalActive && (
                  <Link prefetch={false} className="btn btn-secondary btn-sm" href="/internal-openings" data-app-hide>
                    Pay again
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <h3>Internal HR Openings not unlocked yet</h3>
              <p data-app-hide>
                A ₹{getInternalPriceInr()} one-time payment unlocks internal, HR-shared roles with significantly lower competition —
                openings that may never be widely posted elsewhere — for 3 months. No auto-renewal; pay again
                whenever you want to keep it going.
              </p>
              <Link prefetch={false} className="btn btn-secondary btn-sm" href="/internal-openings">
                View Internal Openings
              </Link>
            </div>
          )}
        </div>

        <div className="dashboard-section">
          <div className="dashboard-section-header">
            <h2>Email alerts</h2>
          </div>
          <div className="unlock-list">
            <div className="unlock-item" style={{ cursor: "default" }}>
              <div className="unlock-item-body">
                <p className="unlock-item-role">{emailOptedOut ? "Email alerts are off" : "Email alerts are on"}</p>
                <p className="unlock-item-meta">
                  {emailOptedOut
                    ? "You won't get emailed when new opportunities go live."
                    : `We'll email you at ${user.email} whenever new opportunities are posted — go fast and apply.`}
                </p>
              </div>
              <form action="/api/email/preference" method="post">
                <button
                  className="btn btn-secondary btn-sm"
                  name="intent"
                  value={emailOptedOut ? "on" : "off"}
                  type="submit"
                >
                  {emailOptedOut ? "Turn On" : "Turn Off"}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
