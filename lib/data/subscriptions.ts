// Reads for both recurring subscription products — the ₹49/month full
// access plan and the ₹149/month Internal HR Openings plan (see
// supabase/schema.sql's `subscriptions` table, which holds both, keyed
// apart by `product`). Existing lifetime buyers from the old one-time
// unlock are untouched and keep working through
// lib/data/opportunity-unlocks.ts's `opportunity_unlocks` check; this file
// only ever looks at the new table. Same convention as
// opportunity-unlocks.ts: the normal RLS-scoped client, fails soft so a
// page never crashes if the migration hasn't been applied yet.
import { createClient } from "@/lib/supabase/server";
import { LEGACY_MONTHLY_PRICE_PAISE, TRIAL_PLAN_MARKER, type SubscriptionProduct } from "@/lib/payments/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser, isAdminEmail } from "@/lib/supabase/auth";

export type UserSubscription = {
  status: "created" | "authenticated" | "active" | "pending" | "halted" | "cancelled" | "completed" | "expired";
  amount_paise: number;
  current_period_end: string | null;
  cancelled_at: string | null;
  razorpay_subscription_id: string;
};

/**
 * Whether a subscription row currently earns its holder access — the one
 * place both hasActiveSubscription() below and /dashboard's display logic
 * derive this from, so they can never disagree.
 *
 * As of the switch away from Razorpay Autopay (see
 * app/api/subscriptions/create/route.ts's comment on why: UPI Autopay's
 * extra mandate-authorization step was causing a lot of real customers to
 * cancel mid-checkout), new purchases are a plain one-time payment that
 * buys exactly 30 days of access — there is no recurring mandate to keep
 * renewing it, so this function can't just trust `status === 'active'`
 * forever the way it used to. Instead, both 'active' and 'cancelled' rows
 * are checked the same way: access holds for as long as
 * `current_period_end` is in the future, and lapses on its own the moment
 * it passes — no cron/sweep needed, consistent with the rest of this
 * project (see sweepExpiredOpportunities()'s comment in
 * lib/data/admin-opportunities.ts). A row with no `current_period_end` at
 * all (shouldn't normally happen once a payment is verified) falls back to
 * trusting `status === 'active'` alone, so nothing old breaks.
 *
 * This also still correctly covers every pre-existing Autopay row from
 * before this switch: the webhook keeps bumping `current_period_end`
 * forward on every successful renewal charge, and a cancelled-but-not-yet-
 * lapsed mandate (e.g. the customer revoked the UPI Autopay mandate from
 * their own banking app right after paying) keeps access exactly until the
 * period already paid for actually ends — same behavior as before, just
 * expressed as one rule instead of two.
 *
 * `halted` (a recurring charge that failed after retries) is NOT given
 * this grace period — by definition the customer didn't pay for whatever
 * cycle triggered the halt, so there's no fresh paid time to honor. Falls
 * through to `false` below along with every other non-active/cancelled
 * status.
 */
export function isSubscriptionAccessActive(
  subscription: Pick<UserSubscription, "status" | "current_period_end"> | null | undefined,
): boolean {
  if (!subscription) return false;
  if (subscription.status !== "active" && subscription.status !== "cancelled") return false;
  if (!subscription.current_period_end) return subscription.status === "active";
  return new Date(subscription.current_period_end).getTime() > Date.now();
}

/**
 * Access check for a recurring plan — mirrors hasFullAccess()'s
 * one-time-payment check, but on the subscriptions table, filtered to one
 * product at a time so the two plans never get conflated (a user could
 * hold an active row of each). Fetches every 'active'/'cancelled' row for
 * this user+product (there's normally at most one or two — e.g. an old
 * lapsed cancellation plus a fresh resubscribe) and grants access if any of
 * them currently qualifies per isSubscriptionAccessActive() above.
 */
export async function hasActiveSubscription(
  userId: string,
  product: SubscriptionProduct = "full_access",
): Promise<boolean> {
  // Admins (ADMIN_EMAILS) see every paid feature without paying — for demos
  // and interviews. Only when the signed-in user is the one being checked.
  const me = await getUser();
  if (me?.id === userId && isAdminEmail(me.email)) return true;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("status, current_period_end")
    .eq("user_id", userId)
    .eq("product", product)
    .in("status", ["active", "cancelled"]);

  if (error) {
    console.error("hasActiveSubscription failed:", error.message);
    return false;
  }
  return (data ?? []).some(isSubscriptionAccessActive);
}

/** Thin, explicitly-named wrapper for the Internal HR Openings product — used wherever gating on it reads more clearly than a bare hasActiveSubscription(userId, "internal_hr") call. */
export async function hasInternalAccess(userId: string): Promise<boolean> {
  return hasActiveSubscription(userId, "internal_hr");
}

/** Career Kit 2027 downloads. Since 17 Nov 2026 the kit is included in the
 * Internal HR plan (₹399); anyone who bought the old standalone ₹179 kit
 * (product "career_kit") keeps their lifetime access too. */
export async function hasCareerKitAccess(userId: string): Promise<boolean> {
  const [kit, internal] = await Promise.all([
    hasActiveSubscription(userId, "career_kit"),
    hasActiveSubscription(userId, "internal_hr"),
  ]);
  return kit || internal;
}

/**
 * The ₹49→₹99 grandfathering check: true if this user has ever completed a
 * real full_access payment at the old ₹49 rate — in which case
 * getProductPricing("full_access", true) (lib/payments/razorpay.ts) should
 * be used for every future order of theirs, forever, regardless of gaps or
 * how long ago that payment was. Deliberately data-driven rather than
 * date-based: there's no separate "cutover date" or "founding member" flag
 * to keep in sync — a user either has a completed ₹49 row on record or they
 * don't, which is exactly what determines what they actually paid before.
 *
 * Filtered to `razorpay_payment_id is not null` so an abandoned checkout
 * (a 'created' row that stamped amount_paise but was never actually paid)
 * can't accidentally grandfather someone who never completed a payment.
 * Covers both the old real Autopay rows (sub_-prefixed, pre price-update)
 * and the current one-time Order rows uniformly, since both stamp the same
 * amount_paise/razorpay_payment_id columns on a successful payment.
 *
 * Per-payment, not per-cancellation: this project's manual (non-Autopay)
 * full_access purchases have nothing to "cancel" in the first place (see
 * app/api/subscriptions/cancel/route.ts) — access just lapses on its own
 * after 30 days — so there is no existing cancel-then-resubscribe rule to
 * honor here beyond "did they ever pay ₹49 for this product."
 */
export async function hasLegacyFullAccessPricing(userId: string): Promise<boolean> {
  // Retired Oct 2026: full access is now ₹99 for 3 months for everyone
  // (₹33/month, below the old ₹49 founding rate), so no one gets a
  // separate price any more. Kept as a function so callers stay simple.
  void userId;
  return false;
}

// Previous implementation, kept for reference:
export async function _legacyFoundingMemberCheck(userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("id")
    .eq("user_id", userId)
    .eq("product", "full_access")
    .eq("amount_paise", LEGACY_MONTHLY_PRICE_PAISE)
    .not("razorpay_payment_id", "is", null)
    .limit(1);

  if (error) {
    console.error("hasLegacyFullAccessPricing failed:", error.message);
    // Fail closed on the PRICE check specifically (charge the new ₹99 rate
    // rather than accidentally undercharging on a DB hiccup) — the
    // opposite of this file's usual fail-open convention for access
    // checks, since a wrong answer here has a direct revenue consequence
    // instead of just a wrongly-locked page.
    return false;
  }
  return (data ?? []).length > 0;
}

/**
 * The user's current (most recently updated) subscription row for one
 * product, for /dashboard's "Site access" panels — shows plan status,
 * renewal date, and a cancel action. Returns the latest row regardless of
 * status so a cancelled-but-not-yet-expired subscription still renders
 * correctly ("Cancels on ...") instead of silently disappearing.
 */
export async function getUserSubscription(
  userId: string,
  product: SubscriptionProduct = "full_access",
): Promise<UserSubscription | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("status, amount_paise, current_period_end, cancelled_at, razorpay_subscription_id")
    .eq("user_id", userId)
    .eq("product", product)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("getUserSubscription failed:", error.message);
    return null;
  }
  return data as UserSubscription | null;
}


// ── Admin: every subscription, with email attached ─────────────────────

export interface SubscriptionForAdmin {
  id: string;
  user_id: string;
  email: string | null;
  product: string;
  status: string;
  amount_paise: number;
  razorpay_payment_id: string | null;
  razorpay_order_id: string | null;
  razorpay_subscription_id: string;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
}

/**
 * Every row in `subscriptions`, newest first, with each user's email
 * attached -- for /admin/subscriptions, which answers "did this payment
 * actually grant access?" at a glance instead of needing a manual Supabase
 * query every time someone pays. Service-role only (there's no RLS policy
 * granting admins broader access than "select their own row"), and the
 * `subscriptions` table has no email column of its own (it only stores
 * `user_id`, a foreign key into `auth.users`), so this also goes through
 * the Auth Admin API (`admin.auth.admin.listUsers`) to attach one -- same
 * trick lib/email/resend-client.ts already uses for the same reason (no
 * `profiles` table in this project).
 */
export async function getAllSubscriptionsForAdmin(): Promise<SubscriptionForAdmin[]> {
  const admin = createAdminClient();

  const { data: rows, error } = await admin
    .from("subscriptions")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getAllSubscriptionsForAdmin failed:", error.message);
    return [];
  }

  // listUsers() is paginated (Supabase default perPage is 50) -- this admin
  // page needs every user who's ever subscribed, not just the first page,
  // so this walks all pages once and builds an id -> email map. Fine at
  // this project's current user count; revisit if it ever grows into the
  // tens of thousands.
  const emailById = new Map<string, string>();
  let page = 1;
  const perPage = 1000;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error: usersError } = await admin.auth.admin.listUsers({ page, perPage });
    if (usersError) {
      console.error("getAllSubscriptionsForAdmin: listUsers failed:", usersError.message);
      break;
    }
    for (const u of data.users) {
      if (u.email) emailById.set(u.id, u.email);
    }
    if (data.users.length < perPage) break;
    page += 1;
  }

  return (rows ?? []).map((row) => ({
    ...row,
    email: emailById.get(row.user_id) ?? null,
  })) as SubscriptionForAdmin[];
}

/**
 * True if this user has EVER completed a real payment on FirstOffer — any
 * product (full_access or internal_hr), any time, plus the old one-time
 * opportunity_unlocks. Deliberately not "currently active": someone who
 * paid, landed a job and let their membership lapse is exactly who should
 * still be able to share their story (/share-your-story).
 * `razorpay_payment_id is not null` excludes abandoned checkouts.
 */
export async function hasEverPaid(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const [subs, unlocks] = await Promise.all([
    admin.from("subscriptions").select("id").eq("user_id", userId).not("razorpay_payment_id", "is", null).limit(1),
    admin.from("opportunity_unlocks").select("id").eq("user_id", userId).eq("status", "paid").limit(1),
  ]);
  if (subs.error) console.error("hasEverPaid (subscriptions) failed:", subs.error.message);
  if (unlocks.error) console.error("hasEverPaid (unlocks) failed:", unlocks.error.message);
  return (subs.data ?? []).length > 0 || (unlocks.data ?? []).length > 0;
}

/**
 * Social proof for the ₹99 plan: how many distinct people have ever paid
 * for full access, rounded DOWN to a round number ("40+"). Returns null
 * below 10 so the site never shows a tiny or made-up-looking figure.
 * Real data only — counted from completed payments.
 */
export async function getPaidMemberLabel(): Promise<string | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("subscriptions")
      .select("user_id")
      .eq("product", "full_access")
      .not("razorpay_payment_id", "is", null)
      .limit(10000);
    if (error) return null;
    const count = new Set((data ?? []).map((r) => r.user_id)).size;
    if (count < 10) return null;
    const step = count < 100 ? 10 : count < 1000 ? 50 : 100;
    return `${Math.floor(count / step) * step}+`;
  } catch {
    return null;
  }
}

/**
 * Full-access trial state for /unlock: whether this user's only active full
 * access is the ₹49 / 7-day trial (so they can still buy 3 months), and
 * whether they've ever used a trial (one per account).
 */
export async function getTrialState(userId: string): Promise<{ onTrialOnly: boolean; trialEndsAt: string | null; usedTrial: boolean }> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("subscriptions")
    .select("razorpay_plan_id, current_period_end, status, razorpay_payment_id")
    .eq("user_id", userId)
    .eq("product", "full_access")
    .not("razorpay_payment_id", "is", null);
  if (error || !data) return { onTrialOnly: false, trialEndsAt: null, usedTrial: false };
  const trials = data.filter((r) => r.razorpay_plan_id === TRIAL_PLAN_MARKER);
  const activeTrial = trials.find((r) => r.status === "active" && r.current_period_end && r.current_period_end > now);
  const otherActive = data.some(
    (r) => r.razorpay_plan_id !== TRIAL_PLAN_MARKER && r.status === "active" && r.current_period_end && r.current_period_end > now,
  );
  return {
    onTrialOnly: Boolean(activeTrial) && !otherActive,
    trialEndsAt: activeTrial?.current_period_end ?? null,
    usedTrial: trials.length > 0,
  };
}
