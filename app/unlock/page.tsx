import type { Metadata } from "next";
import Link from "next/link";
import UnlockContactCard from "@/components/UnlockContactCard";
import AppMembersOnlyNote from "@/components/AppMembersOnlyNote";
import OffCampusCompare from "@/components/OffCampusCompare";
import { getSiteStatsCached } from "@/lib/data/cached";
import { formatStudentCount } from "@/lib/student-count";
import SafePay from "@/components/SafePay";
import WhyThisPrice from "@/components/WhyThisPrice";
import { getUser } from "@/lib/supabase/auth";
import { hasFullAccess } from "@/lib/data/opportunity-unlocks";
import { isAppRequest } from "@/lib/nativeAppServer";
import {
  FULL_ACCESS_NEXT_PRICE_INR,
  FULL_ACCESS_PRICE_RISE_LABEL,
  FULL_ACCESS_SALE_END_LABEL,
  FULL_ACCESS_SALE_MRP_INR,
  getFullAccessPriceInr,
  isFullAccessPriceRisePending,
  isFullAccessSaleActive, OFFER_BADGE, FULL_ACCESS_SALE_BACK_LABEL,
} from "@/lib/payments/razorpay";

// Direct checkout page for Full Access — the target of the offer popup and
// the homepage pricing card, so buying doesn't require opening a job first.
export const metadata: Metadata = {
  title: "Unlock Full Access",
  description: "Unlock direct HR emails, recruiter numbers, Google Forms and apply links for every fresher opportunity on FirstOffer.",
  robots: { index: false, follow: true },
};

export default async function UnlockPage() {
  const [user, inApp, stats] = await Promise.all([getUser(), isAppRequest(), getSiteStatsCached()]);
  const unlocked = user ? await hasFullAccess(user.id) : false;
  const price = getFullAccessPriceInr();
  const risePending = isFullAccessPriceRisePending();
  const saleActive = isFullAccessSaleActive();

  return (
    <main className="page">
      <div className="container" style={{ maxWidth: 640, paddingTop: 32, paddingBottom: 64 }}>
        <span className="eyebrow">
          <span className="eyebrow-dot" />
          Full Access · 3 months
        </span>
        <h1 style={{ marginTop: 12 }}>Apply directly to every opening</h1>
        <p className="hint" style={{ fontSize: 16, marginBottom: 24 }}>
          One payment unlocks the HR email, recruiter number, Google Form and official apply link on every
          opportunity — including new ones added daily.
          {risePending && (
            <>
              {" "}
              <strong>
                Offer: ₹{price} instead of ₹{FULL_ACCESS_NEXT_PRICE_INR} — ends {FULL_ACCESS_PRICE_RISE_LABEL}.
              </strong>
            </>
          )}
        </p>

        {/* Target of the "Start applying off-campus" button further down. */}
        <div id="unlock-pay" style={{ scrollMarginTop: 96 }} />
        {unlocked ? (
          <div className="empty-state">
            <h3>Your full access is active ✅</h3>
            <p>Every apply detail on FirstOffer is unlocked for you.</p>
            <Link prefetch={false} className="btn btn-primary btn-sm" href="/opportunities">
              Browse live openings
            </Link>
          </div>
        ) : inApp ? (
          <AppMembersOnlyNote isSignedIn={Boolean(user)} next="/unlock" what="Full access is available to FirstOffer members." />
        ) : (
          <UnlockContactCard
            isSignedIn={Boolean(user)}
            memberLabel={formatStudentCount(stats.totalSubscribers)}
            descriptionOverride="Skip crowded job portals. Get the direct HR email, recruiter number, official Google Form or application link on every opportunity — including new roles added every day."
            loginNext="/unlock"
            titleOverride="Unlock every opportunity on FirstOffer"
            price={price}
            wasPrice={saleActive ? FULL_ACCESS_SALE_MRP_INR : undefined}
            priceNote={
              saleActive
                ? `${OFFER_BADGE}: ₹${FULL_ACCESS_SALE_MRP_INR} → ₹${price} for 3 months, till ${FULL_ACCESS_SALE_END_LABEL}. Back to ₹${FULL_ACCESS_SALE_MRP_INR} from ${FULL_ACCESS_SALE_BACK_LABEL}.`
                : risePending
                ? `🔥 Offer: ₹${FULL_ACCESS_NEXT_PRICE_INR} → ₹${price} for 3 months, ends ${FULL_ACCESS_PRICE_RISE_LABEL}.`
                : `Just ₹${Math.round(price / 3)}/month — one payment covers 3 months.`
            }
            product="full_access"
          />
        )}

        {!unlocked && !inApp && <SafePay light />}
        {!unlocked && !inApp && !saleActive && <WhyThisPrice price={price} totalInterviews={stats.totalInterviews} />}

      </div>
      {!unlocked && !inApp && (
        <div className="container" style={{ maxWidth: 1180, paddingBottom: 64 }}>
          <OffCampusCompare totalInterviews={stats.totalInterviews} totalStartups={stats.totalStartups} ctaHref="#unlock-pay" />
        </div>
      )}
    </main>
  );
}
