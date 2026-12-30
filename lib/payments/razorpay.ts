// Server-only Razorpay wrapper for the "platform access" payment flow
// (one-time fee, unlocks everything). Never import this from a Client
// Component — it needs RAZORPAY_KEY_SECRET, which must never reach the
// browser.
import Razorpay from "razorpay";

let cachedClient: Razorpay | null = null;

export function getRazorpayClient(): Razorpay {
  if (cachedClient) return cachedClient;

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error("Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET.");
  }

  cachedClient = new Razorpay({ key_id: keyId, key_secret: keySecret });
  return cachedClient;
}

// Legacy one-time price for full platform access — no longer sold to new
// customers (see MONTHLY_PRICE_INR below), but kept so existing lifetime
// buyers' historical opportunity_unlocks rows (and hasFullAccess's
// grandfathering check) keep meaning something. UPI-only at checkout.
export const CONTACT_UNLOCK_PRICE_INR = 49;
export const CONTACT_UNLOCK_PRICE_PAISE = CONTACT_UNLOCK_PRICE_INR * 100;

// Regular price for a brand-new full_access subscriber, from the ₹49→₹99
// price update. Originally billed on Razorpay's Subscriptions API
// (recurring UPI Autopay/card e-mandate); new purchases are now a one-time
// Order instead (see app/api/subscriptions/create/route.ts) — this constant
// is the display/checkout price for anyone with no prior full_access
// payment on record. Existing early subscribers do NOT pay this — see
// LEGACY_MONTHLY_PRICE_INR and getFullAccessPricing() below.
// Since Oct 2026 this ₹99 buys 3 months (FULL_ACCESS_PERIOD_MS), not one.
// 16 Oct 2026: raised to ₹199 for 3 months.
// 13 Nov 2026 (after the Diwali offer): ₹149 for 3 months.
// 16 Nov 2026: lowered to ₹99 for 3 months.
// 17 Nov 2026: regular price ₹149; ₹99 is the November Hiring Offer price
// (FULL_ACCESS_SALE_* below) until 25 Nov, then ₹149 automatically.
// 19 Nov 2026: regular price ₹299; offer price ₹149 (was ₹99) until 25 Nov,
// then ₹299 automatically.
// 23 Nov 2026: offer ₹99 (struck ₹199) until 25 Nov; regular price ₹199 from 26 Nov.
// 2 Dec 2026: regular price ₹99 for 3 months; offer, strike-through and timers removed.
// 6 Dec 2026: regular price ₹149 for 3 months (no offer/timer).
// 18 Dec 2026 (night): regular price ₹249 for 3 months.
// 19 Dec 2026: lowered to ₹199 for 3 months (no buyers at ₹249).
// 21 Dec 2026: lowered to ₹149 for 3 months (students asked for a lower price).
export const MONTHLY_PRICE_INR = 149;
export const MONTHLY_PRICE_PAISE = MONTHLY_PRICE_INR * 100;

// ── Dasara offer (Oct 2026): full access ₹49 instead of ₹99, same 3 months.
// Switches itself off at DASARA_SALE_ENDS_AT — no redeploy needed.
export const DASARA_SALE_PRICE_INR = 49;
export const DASARA_SALE_ENDS_AT = "2026-10-20T23:59:59+05:30";
export const DASARA_SALE_END_LABEL = "20 Oct";

export function isDasaraSaleActive(now: number = Date.now()): boolean {
  return now < Date.parse(DASARA_SALE_ENDS_AT);
}

// ── (History) Diwali offer 30 Oct – 12 Nov 2026 used this same slot. Mechanics:
// same 3 months. ₹99 is what is actually charged (getFullAccessPriceInr →
// getProductPricing → Razorpay order); ₹299 is the display-only struck-through
// price. Switches itself off at FULL_ACCESS_SALE_ENDS_AT, after which the
// price goes to the regular MONTHLY_PRICE_INR — no redeploy needed.
// (Previous use of this slot: "800+ students" offer, ₹149, 22–29 Oct.)
// 25 Nov 2026: offer extended 3 days, to 28 Nov.
// 28 Nov 2026: extended again, now ends 3 Dec (regular prices from 4 Dec).
// ── November Hiring Offer (17–28 Nov 2026): Full Access ₹149 (regular ₹299; was ₹99/₹149 until 19 Nov),
// Internal HR ₹299 (regular ₹399). Real deadline: at FULL_ACCESS_SALE_ENDS_AT
// both prices go back to the regular price automatically — do NOT extend.
// 28 Nov 2026: offer price raised from ₹99 to ₹149 (still struck against ₹199), till 3 Dec.
// ── Christmas Offer (16–25 Dec 2026): Full Access ₹99 (regular ₹149),
// Internal HR ₹249 (regular ₹349). Ends by itself at FULL_ACCESS_SALE_ENDS_AT.
export const FULL_ACCESS_SALE_PRICE_INR = 99;
/** Struck-through price shown beside the offer price = the real price after the offer. */
export const FULL_ACCESS_SALE_MRP_INR = MONTHLY_PRICE_INR;
// 2 Dec 2026: offer ended early on purpose (date in the past) so every
// strike-through, offer badge and countdown timer switches off.
// 18 Dec 2026: Christmas Offer ended early on purpose (date in the past) —
// back to regular ₹149 / ₹349, all offer badges and timers off.
export const FULL_ACCESS_SALE_ENDS_AT = "2026-12-18T00:00:00+05:30";
/** Last day of the offer ("till 3 Dec"). */
export const FULL_ACCESS_SALE_END_LABEL = "25 Dec";
/** First day after the offer. */
export const FULL_ACCESS_SALE_BACK_LABEL = "26 Dec";
export const FULL_ACCESS_SALE_TITLE = "Christmas Offer";
/** Short badge used across the site while the offer runs. */
export const OFFER_BADGE = "🎄 Christmas Offer";

export function isFullAccessSaleActive(now: number = Date.now()): boolean {
  return now < Date.parse(FULL_ACCESS_SALE_ENDS_AT);
}

// ── 2-day offer: full access ₹199 (regular ₹399) until 20 Oct 2026, 23:59 IST.
// After FULL_ACCESS_PRICE_RISE_AT the strike-through and countdown are hidden
// and the price stays ₹199.
export const FULL_ACCESS_NEXT_PRICE_INR = 399;
export const FULL_ACCESS_PRICE_RISE_AT = "2026-10-21T00:00:00+05:30";
/** Last day of the offer (shown as "ends 20 Oct"). */
export const FULL_ACCESS_PRICE_RISE_LABEL = "20 Oct";

/** True until the announced ₹199 → ₹299 rise takes effect. */
export function isFullAccessPriceRisePending(now: number = Date.now()): boolean {
  return now < Date.parse(FULL_ACCESS_PRICE_RISE_AT);
}

/** The full-access price to show and charge right now. */
export function getFullAccessPriceInr(now: number = Date.now()): number {
  if (isFullAccessSaleActive(now)) return FULL_ACCESS_SALE_PRICE_INR;
  // After the Diwali offer ends (12 Nov 2026, 23:59 IST) the price is the
  // regular MONTHLY_PRICE_INR; the strike-through and offer badges disappear by themselves.
  return MONTHLY_PRICE_INR;
}

// The founding-member rate: anyone who completed at least one full_access
// payment at this price before the ₹49→₹99 update keeps paying this price
// on every future renewal, for as long as they keep resubscribing — see
// hasLegacyFullAccessPricing() in lib/data/subscriptions.ts, which is what
// actually decides who qualifies. This constant is also what that check
// compares historical `amount_paise` rows against, so it must never change
// even after MONTHLY_PRICE_INR moves again in the future.
export const LEGACY_MONTHLY_PRICE_INR = 49;
export const LEGACY_MONTHLY_PRICE_PAISE = LEGACY_MONTHLY_PRICE_INR * 100;

// Razorpay subscriptions have no literal "until cancelled" option — every
// subscription needs a total_count of billing cycles. 120 monthly cycles
// (10 years) is the practical stand-in for "indefinite, until the user
// cancels" without the site inventing its own expiry logic.
export const MONTHLY_SUBSCRIPTION_TOTAL_COUNT = 120;

/**
 * The Razorpay Plan (`plan_...`) that every new monthly subscription is
 * created against. Plans aren't created per-checkout — this one is made
 * once (Razorpay Dashboard > Settings > Subscriptions > Plans, or via
 * razorpay.plans.create()) and its id is pasted into this env var. Kept as
 * a getter (not a top-level constant) so a missing env var throws a clear
 * error at the moment a subscription is actually attempted, not at import
 * time / build time.
 */
export function getMonthlyPlanId(): string {
  const planId = process.env.RAZORPAY_MONTHLY_PLAN_ID;
  if (!planId) {
    throw new Error("Missing RAZORPAY_MONTHLY_PLAN_ID.");
  }
  return planId;
}

// ── Internal HR Openings (a second, independent ₹149/month product; was ₹79 until Oct 2026) ─────
// Same Subscriptions-API mechanics as the ₹49/month full-access plan
// above, but its own Plan, its own price, and its own access dimension —
// a user can hold neither, either, or both. See lib/data/subscriptions.ts
// (hasActiveSubscription is parameterized by product) and
// app/internal-openings/page.tsx.
// 25 Oct 2026: raised from ₹149 to ₹299 for 3 months.
// 3 Nov 2026: raised to ₹499 for 3 months.
// 8 Nov 2026: lowered to ₹399 for 3 months.
// 2 Dec 2026: regular price ₹299 for 3 months (no offer/timer).
// 14 Dec 2026: ₹349 for 3 months (Resume Makeover now included).
// 21 Dec 2026: lowered from ₹349 to ₹299 for 3 months.
export const INTERNAL_PRICE_INR = 299;
export const INTERNAL_PRICE_PAISE = INTERNAL_PRICE_INR * 100;

// November Hiring Offer for Internal HR: ₹299 is CHARGED during the offer
// window (getInternalPriceInr below); the struck-through price is the real
// regular price, INTERNAL_PRICE_INR.
export const INTERNAL_SALE_PRICE_INR = 249;
export const INTERNAL_SALE_MRP_INR = INTERNAL_PRICE_INR;

/** True while the current offer window runs (shared by Full Access and Internal HR). */
export function isDiwaliOfferActive(now: number = Date.now()): boolean {
  return isFullAccessSaleActive(now);
}

// Dasara offer for Internal HR: ₹99 instead of ₹149 (same window as full access).
export const DASARA_INTERNAL_SALE_PRICE_INR = 99;

/** The Internal HR price to show and charge right now (₹99 during the old sale, else INTERNAL_PRICE_INR). */
export function getInternalPriceInr(now: number = Date.now()): number {
  if (isDasaraSaleActive(now)) return DASARA_INTERNAL_SALE_PRICE_INR;
  if (isFullAccessSaleActive(now)) return INTERNAL_SALE_PRICE_INR;
  return INTERNAL_PRICE_INR;
}

export function getInternalPlanId(): string {
  const planId = process.env.RAZORPAY_INTERNAL_PLAN_ID;
  if (!planId) {
    throw new Error("Missing RAZORPAY_INTERNAL_PLAN_ID.");
  }
  return planId;
}

export type SubscriptionProduct = "full_access" | "internal_hr" | "career_kit";

// ── Career Kit 2027 (Nov 2026): one-time ₹179, lifetime access to the
// downloadable job-search kit (HR contacts, HR email directory, 500+ career
// links, referral guide + mail template, ATS resume template) served by
// app/api/career-kit. ₹949 is the display-only struck-through price.
export const CAREER_KIT_PRICE_INR = 179;
export const CAREER_KIT_MRP_INR = 949;
/** "Lifetime" = a period end far in the future, so every existing access
 * check (isSubscriptionAccessActive) works unchanged. */
export const LIFETIME_PERIOD_MS = 100 * 365 * 24 * 60 * 60 * 1000;

/**
 * Single lookup table for everything that differs between the two
 * subscription products — keeps the create/cancel API routes under
 * app/api/subscriptions and components/UnlockContactCard.tsx from each
 * hand-rolling their own product-to-plan/price mapping (and risking the
 * two falling out of sync).
 *
 * Kept as-is for any grandfathered Autopay row still being cancelled via
 * app/api/subscriptions/cancel/route.ts. New purchases no longer go
 * through Razorpay's Plan/Subscription APIs at all (see
 * getProductPricing() below) — this is why `planId` is still here but
 * nothing creates a new subscription against it anymore.
 */
export function getProductConfig(product: SubscriptionProduct): {
  planId: string;
  priceInr: number;
  pricePaise: number;
  description: string;
} {
  if (product === "career_kit") {
    return {
      planId: MANUAL_PLAN_MARKER,
      priceInr: CAREER_KIT_PRICE_INR,
      pricePaise: CAREER_KIT_PRICE_INR * 100,
      description: "Career Kit 2027 — lifetime access",
    };
  }
  if (product === "internal_hr") {
    return {
      planId: getInternalPlanId(),
      priceInr: INTERNAL_PRICE_INR,
      pricePaise: INTERNAL_PRICE_PAISE,
      description: "Internal HR Openings membership",
    };
  }
  return {
    planId: getMonthlyPlanId(),
    priceInr: MONTHLY_PRICE_INR,
    pricePaise: MONTHLY_PRICE_PAISE,
    description: "Monthly membership — full site access",
  };
}

/**
 * Same price/description lookup as getProductConfig() above, but without
 * requiring a Razorpay Plan id — used by the current one-time-per-month
 * checkout (app/api/subscriptions/create/route.ts), which sells access via
 * a plain Order rather than a Subscription against a Plan. Plans/Autopay
 * are no longer used for new purchases (see that route's comment for why),
 * so this is the version new code should reach for.
 *
 * `isLegacyFullAccess` only matters for the full_access product — pass
 * whatever hasLegacyFullAccessPricing() (lib/data/subscriptions.ts) returns
 * for the paying user, so a founding-member subscriber gets ₹49 on this and
 * every future call, while everyone else gets the current ₹99 rate.
 * internal_hr has no such tiering and ignores the flag entirely.
 */
export function getProductPricing(
  product: SubscriptionProduct,
  isLegacyFullAccess = false,
): {
  priceInr: number;
  pricePaise: number;
  description: string;
} {
  if (product === "career_kit") {
    return {
      priceInr: CAREER_KIT_PRICE_INR,
      pricePaise: CAREER_KIT_PRICE_INR * 100,
      description: "Career Kit 2027 — lifetime access",
    };
  }
  if (product === "internal_hr") {
    const internalPriceInr = getInternalPriceInr();
    return {
      priceInr: internalPriceInr,
      pricePaise: internalPriceInr * 100,
      description: isDasaraSaleActive()
        ? "Internal HR Openings — 3 months access (Dasara offer)"
        : "Internal HR Openings — 3 months access",
    };
  }
  // Founding members (isLegacyFullAccess) used to keep ₹49/month; since
  // the switch to ₹99 for 3 months (₹33/month) everyone pays the same,
  // which is already below their old rate. The flag is kept for callers.
  void isLegacyFullAccess;
  const priceInr = getFullAccessPriceInr();
  return {
    priceInr,
    pricePaise: priceInr * 100,
    description: isFullAccessSaleActive() ? "Full access — 3 months (November Hiring Offer)" : "Full access — 3 months",
  };
}

/** Every manual (non-Autopay) subscription row stores this in place of a
 * real Razorpay Plan id, since there is no plan behind a one-time Order. */
export const MANUAL_PLAN_MARKER = "manual";

/** Old 30-day access period (no longer used for new payments). */
export const MANUAL_ACCESS_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

/** Access period bought by a single full-access payment (3 months). */
export const FULL_ACCESS_PERIOD_MS = 90 * 24 * 60 * 60 * 1000;

/** How long one payment for `product` unlocks access. Since Oct 2026
 * both products (full access ₹99, Internal HR ₹149) buy 3 months. */
// ── Christmas bonus (23–28 Dec 2026): prices unchanged; any Full Access or
// Internal HR payment made before CHRISTMAS_BONUS_ENDS_AT gets
// CHRISTMAS_BONUS_DAYS extra (4 months instead of 3). Switches itself off.
// 25 Dec 2026: extended to 28 Dec (end of day IST).
export const CHRISTMAS_BONUS_ENDS_AT = "2026-12-29T00:00:00+05:30";
export const CHRISTMAS_BONUS_END_LABEL = "28 Dec";
export const CHRISTMAS_BONUS_DAYS = 30;
export function isChristmasBonusActive(now: number = Date.now()): boolean {
  return now < Date.parse(CHRISTMAS_BONUS_ENDS_AT);
}

// ── New Year 2027 bonus (29 Dec 2026 – 5 Jan 2027): same deal as the
// Christmas bonus — prices unchanged, +30 days on any Full Access or
// Internal HR payment made before NEW_YEAR_BONUS_ENDS_AT. Starts the moment
// the Christmas bonus ends and switches itself off.
export const NEW_YEAR_BONUS_ENDS_AT = "2027-01-06T00:00:00+05:30";
export const NEW_YEAR_BONUS_END_LABEL = "5 Jan";
export function isNewYearBonusActive(now: number = Date.now()): boolean {
  return now >= Date.parse(CHRISTMAS_BONUS_ENDS_AT) && now < Date.parse(NEW_YEAR_BONUS_ENDS_AT);
}

/** Whichever +1-month bonus is running right now (or null). */
export function getActiveBonus(now: number = Date.now()): { name: string; endsAt: string; endLabel: string } | null {
  if (isChristmasBonusActive(now)) return { name: "Christmas", endsAt: CHRISTMAS_BONUS_ENDS_AT, endLabel: CHRISTMAS_BONUS_END_LABEL };
  if (isNewYearBonusActive(now)) return { name: "New Year", endsAt: NEW_YEAR_BONUS_ENDS_AT, endLabel: NEW_YEAR_BONUS_END_LABEL };
  return null;
}

// ── 7-day trial (Dec 2026): one-time ₹49, Full Access for 7 days, once per
// user. Stored as a normal full_access subscriptions row (so every access
// check works unchanged) with razorpay_plan_id = TRIAL_PLAN_MARKER, which is
// how the period and the once-per-user rule tell it apart. No bonus days.
export const TRIAL_PRICE_INR = 49;
export const TRIAL_DAYS = 7;
export const TRIAL_PERIOD_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
export const TRIAL_PLAN_MARKER = "trial_7d";

export function getAccessPeriodMs(product: string | null | undefined, planMarker?: string | null): number {
  if (planMarker === TRIAL_PLAN_MARKER) return TRIAL_PERIOD_MS;
  if (product === "career_kit") return LIFETIME_PERIOD_MS;
  const bonus = getActiveBonus() ? CHRISTMAS_BONUS_DAYS * 24 * 60 * 60 * 1000 : 0;
  return FULL_ACCESS_PERIOD_MS + bonus;
}

// ── Resume Makeover — no longer sold separately (included with Full Access
// since 13 Nov 2026; moved to Internal HR on 14 Dec 2026, see app/api/resume-review/member). Kept for old orders.
// A one-off human service, not a subscription: the student pays once,
// uploads their current resume, and the team rewrites it. Lives in its own
// `resume_orders` table (supabase/schema.sql) — never touches
// `subscriptions`, so it can't accidentally grant site access.
export const RESUME_REVIEW_PRICE_INR = 199;
// Shown struck-through next to the price as the "original" price (offer badge).
export const RESUME_REVIEW_MRP_INR = 399;
export const RESUME_REVIEW_PRICE_PAISE = RESUME_REVIEW_PRICE_INR * 100;
