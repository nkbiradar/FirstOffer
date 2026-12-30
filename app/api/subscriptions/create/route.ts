import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getRazorpayClient,
  getProductPricing,
  MANUAL_PLAN_MARKER,
  TRIAL_PLAN_MARKER,
  TRIAL_PRICE_INR,
  TRIAL_DAYS,
  type SubscriptionProduct,
} from "@/lib/payments/razorpay";
import { checkRateLimit } from "@/lib/rate-limit";
import { hasFullAccess } from "@/lib/data/opportunity-unlocks";
import { hasCareerKitAccess, hasInternalAccess, hasLegacyFullAccessPricing } from "@/lib/data/subscriptions";
import { applyCouponDiscount, validateCouponForCheckout } from "@/lib/payments/coupons";

// Starts a payment for one of the two products this site sells — the
// full-access plan (₹99/month regular, ₹49/month for founding members who
// already have a ₹49 payment on record — see hasLegacyFullAccessPricing())
// or the ₹149/month Internal HR Openings plan, chosen by the `product` field
// in the POST body (defaults to "full_access" for existing callers that
// don't send one).
//
// This used to create a Razorpay Subscription (recurring UPI Autopay/card
// e-mandate, billed automatically every month). Switched to a plain
// one-time Order after real customers kept abandoning checkout at the
// mandate-authorization step specifically — Autopay asks for an extra
// "authorize this recurring mandate" approval that a lot of first-time UPI
// users don't expect, on top of the payment itself, and Razorpay reports
// that step as a `payment_cancelled` failure indistinguishable from the
// customer just changing their mind. A plain Order is one approval, not
// two, so it can't fail at a step that no longer exists. The real
// trade-off: this doesn't auto-renew — see isSubscriptionAccessActive() in
// lib/data/subscriptions.ts for how a paid `subscriptions` row now grants
// access for exactly 30 days and then quietly lapses, and
// components/UnlockContactCard.tsx's copy, which is honest with the
// customer that they need to pay again next month.
//
// Reuses the `subscriptions` table as-is (no schema change): the
// razorpay_subscription_id column — kept NOT NULL + UNIQUE for the old
// Autopay flow — now holds this Order's id instead of a real subscription
// id. The two are easy to tell apart later (a real one starts "sub_", an
// order starts "order_") — see app/api/subscriptions/cancel/route.ts,
// which uses exactly that to keep working for anyone who subscribed before
// this switch. razorpay_plan_id (also NOT NULL) is set to the literal
// MANUAL_PLAN_MARKER since there's no real Plan behind a one-time Order.
export async function POST(request: NextRequest) {
  const user = await getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: { product?: string; couponCode?: string; trial?: boolean } = {};
  try {
    body = await request.json();
  } catch {
    // No body (or invalid JSON) is fine — defaults to full_access below,
    // matching every call site that existed before this product param.
  }
  const product: SubscriptionProduct =
    body.product === "internal_hr" ? "internal_hr" : body.product === "career_kit" ? "career_kit" : "full_access";

  // ₹49 / 7-day trial (Full Access only, once per user, no coupons).
  const isTrial = product === "full_access" && body.trial === true;

  const { allowed } = await checkRateLimit(`create-subscription:${product}:${user.id}`, {
    windowSeconds: 60,
    maxHits: 10,
  });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429 },
    );
  }

  // For full_access: covers BOTH the legacy lifetime unlock and an
  // already-active (still within its 30-day window, or a still-valid
  // grandfathered Autopay row) subscription. For internal_hr: this product
  // has no legacy lifetime equivalent, so it's just the active check.
  const alreadyHasAccess =
    product === "internal_hr"
      ? await hasInternalAccess(user.id)
      : product === "career_kit"
        ? await hasCareerKitAccess(user.id)
        : await hasFullAccess(user.id);
  const admin = createAdminClient();

  // Rows this user has paid for on the trial marker (used for two checks).
  const { data: paidTrials } = await admin
    .from("subscriptions")
    .select("id, current_period_end")
    .eq("user_id", user.id)
    .eq("razorpay_plan_id", TRIAL_PLAN_MARKER)
    .not("razorpay_payment_id", "is", null);

  if (alreadyHasAccess) {
    // Someone on an active trial can still buy the full 3-month plan; only
    // block when their access comes from something other than the trial.
    let onlyTrial = false;
    if (!isTrial && product === "full_access" && (paidTrials?.length ?? 0) > 0) {
      const { count } = await admin
        .from("subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("product", "full_access")
        .eq("status", "active")
        .neq("razorpay_plan_id", TRIAL_PLAN_MARKER)
        .gt("current_period_end", new Date().toISOString());
      onlyTrial = (count ?? 0) === 0;
    }
    if (!onlyTrial) return NextResponse.json({ alreadyUnlocked: true });
  }

  if (isTrial && (paidTrials?.length ?? 0) > 0) {
    return NextResponse.json(
      { error: `You've already used your ${TRIAL_DAYS}-day trial. Get Full Access for 3 months instead.` },
      { status: 400 },
    );
  }

  // Only full_access has two tiers — internal_hr's `false` here is a no-op
  // (getProductPricing ignores the flag for that product).
  const isLegacyFullAccess = product === "full_access" && (await hasLegacyFullAccessPricing(user.id));
  const pricing = getProductPricing(product, isLegacyFullAccess);
  const pricePaise = isTrial ? TRIAL_PRICE_INR * 100 : pricing.pricePaise;
  const description = isTrial ? `Full access — ${TRIAL_DAYS}-day trial` : pricing.description;

  // Optional partner/promo coupon (e.g. "ALGOCRUX") — re-validated here
  // even though app/api/subscriptions/validate-coupon already checked it
  // for the price preview, since a few seconds pass between that preview
  // and this real charge (the coupon could be deactivated, or redeemed by
  // this same user in another tab, in between). See lib/payments/coupons.ts.
  let finalPricePaise = pricePaise;
  let appliedCouponId: string | null = null;
  const rawCouponCode = typeof body.couponCode === "string" ? body.couponCode.trim() : "";
  if (rawCouponCode && !isTrial) {
    const couponResult = await validateCouponForCheckout(rawCouponCode, product, user.id);
    if (!couponResult.valid || !couponResult.coupon) {
      return NextResponse.json({ error: couponResult.error ?? "Invalid coupon." }, { status: 400 });
    }
    finalPricePaise = applyCouponDiscount(pricePaise, couponResult.coupon);
    appliedCouponId = couponResult.coupon.id;
  }

  let order;
  try {
    const razorpay = getRazorpayClient();
    order = await razorpay.orders.create({
      amount: finalPricePaise,
      currency: "INR",
      notes: { user_id: user.id, product, ...(isTrial ? { plan: TRIAL_PLAN_MARKER } : {}), ...(appliedCouponId ? { coupon_id: appliedCouponId } : {}) },
    });
  } catch (err) {
    console.error("Razorpay order creation failed:", err);
    return NextResponse.json({ error: "Could not start payment. Try again." }, { status: 502 });
  }

  const { error: insertError } = await admin.from("subscriptions").insert({
    user_id: user.id,
    product,
    razorpay_subscription_id: order.id,
    razorpay_plan_id: isTrial ? TRIAL_PLAN_MARKER : MANUAL_PLAN_MARKER,
    amount_paise: finalPricePaise,
    status: "created",
    coupon_id: appliedCouponId,
  });

  if (insertError) {
    console.error("Could not save subscription record:", insertError.message);
    return NextResponse.json({ error: "Could not start payment. Try again." }, { status: 500 });
  }

  return NextResponse.json({
    orderId: order.id,
    amount: finalPricePaise,
    keyId: process.env.RAZORPAY_KEY_ID,
    description,
  });
}
