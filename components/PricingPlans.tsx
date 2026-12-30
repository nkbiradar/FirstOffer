import Link from "next/link";
import OfferCountdown from "@/components/OfferCountdown";
import SafePay from "@/components/SafePay";
import { STUDENT_COUNT_FALLBACK_LABEL } from "@/lib/student-count";
import {
  FULL_ACCESS_SALE_END_LABEL,
  FULL_ACCESS_SALE_MRP_INR,
  FULL_ACCESS_SALE_ENDS_AT,
  INTERNAL_PRICE_INR,
  getFullAccessPriceInr,
  getInternalPriceInr,
  isDasaraSaleActive,
  isDiwaliOfferActive,
  INTERNAL_SALE_MRP_INR,
  isFullAccessSaleActive, OFFER_BADGE,
  getActiveBonus,
} from "@/lib/payments/razorpay";

// Dark, three-plan pricing section on the homepage: Full Access (featured),
// Internal HR Openings (Career Kit 2027 and Resume Makeover included). All prices come from
// lib/payments/razorpay.ts, so a sale switching on/off updates this too.
// Strike-through prices are only shown when the plan's REAL regular price
// is higher than what's charged today.

type Feature = { text: string; included?: boolean; /** Gold highlighted top line. */ highlight?: boolean };

type Plan = {
  key: string;
  name: string;
  period: string;
  price: number;
  was?: number;
  featured?: boolean;
  /** Gold top ribbon (like the blue "Most popular" one), e.g. on Internal HR. */
  ribbon?: string;
  /** Green top ribbon — the one-time Career Kit card. */
  kitRibbon?: string;
  countdownEndsAt?: string;
  cta: string;
  href: string;
  note?: string;
  /** Small gold tag under the name, e.g. "Best for interviews". */
  tag?: string;
  rating?: { avg: number; count: number };
  features: Feature[];
  /** Small line under the button (social proof / payback). */
  proof?: string;
};

// TUF-style long feature list: each card lists only what it includes (✓).
// Only list things that actually exist on the site (lib/career-kit.ts,
// app/api/internal/interview-kit/route.ts).
const FULL_FEATURES: Feature[] = [
  { text: "🚀 50–100 fresh jobs, live every day — new fresher roles & internships, ready to apply", highlight: true },
  { text: "📬 Direct HR access — HR emails & recruiter numbers, straight from the source" },
  { text: "📝 Official apply links — Google Forms & career-page links, no middlemen" },
  { text: "⏳ Only live openings — every role stays live for just 3 days, so you apply while they're hiring" },
  { text: "📄 Resume Makeover — reviewed by top MNC HRs, 90% ATS-friendly resume built by our team", highlight: true },
  { text: "🎯 Resume Keyword Matcher — tailor your resume to every job and get shortlisted faster" },
  { text: "💬 WhatsApp support — real humans, fast replies" },
];

const INTERNAL_FEATURES: Feature[] = [
  { text: "🤝 Get referred at Accenture, IBM, Deloitte, Capgemini, Cognizant & more", highlight: true },
  { text: "📄 Resume review by top MNC HRs + 90% ATS-friendly resume built by our team", highlight: true },
  { text: "Openings shared directly by HRs" },
  { text: "Low-competition internal roles" },
  { text: "Early access to fresh roles" },
  { text: "Career Kit: 3,100+ HR contacts, company-wise" },
  { text: "Career Kit: HR email directory — 12 countries" },
  { text: "Career Kit: 500+ companies hiring — career links" },
  { text: "Career Kit: How to get a job referral — 6-step guide" },
  { text: "Career Kit: How to get replies from companies" },
  { text: "Career Kit: Referral mail template + real example" },
  { text: "Career Kit: ATS resume template + editable Overleaf version" },
  { text: "🆕 NEW Interview Kit: Most-asked Technical questions (role-wise)", highlight: true },
  { text: "🆕 NEW Interview Kit: HR & Managerial round questions", highlight: true },
  { text: "Interview Kit: Coding & DSA questions" },
  { text: "Interview Kit: SQL for Data Analysts" },
  { text: "Interview Kit: Python & Pandas" },
  { text: "Interview Kit: Excel, Statistics & Power BI" },
  { text: "Interview Kit: Machine Learning basics" },
  { text: "Interview Kit: Generative AI & LLMs" },
  { text: "Internal HR support" },
];


function pctOff(price: number, was?: number) {
  return was && was > price ? Math.round((1 - price / was) * 100) : 0;
}

function Check({ included }: { included: boolean }) {
  return included ? (
    <svg aria-hidden="true" className="fp-ico fp-ico-yes" fill="none" height="16" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 24 24" width="16">
      <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg aria-hidden="true" className="fp-ico fp-ico-no" fill="none" height="16" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" width="16">
      <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
    </svg>
  );
}

export default function PricingPlans({
  hasFullAccess = false,
  rating,
  studentLabel = STUDENT_COUNT_FALLBACK_LABEL,
  interviewCount,
}: {
  /** Live interview-call count, shown in the headline when > 0. */
  interviewCount?: number;
  /** Live "2100+"-style sign-up count (lib/student-count.ts). */
  studentLabel?: string;
  hasFullAccess?: boolean;
  /** Star rating shown on the Internal HR plan (from the homepage). */
  rating?: { avg: number; count: number };
}) {
  const fullSale = isFullAccessSaleActive();
  const internalSale = isDasaraSaleActive();
  const internalDiwali = isDiwaliOfferActive();
  const bonus = getActiveBonus();
  const xmas = Boolean(bonus);

  const plans: Plan[] = [
    {
      key: "internal",
      name: "Internal HR + Interview Questions + Referrals",
      period: "3 months",
      price: getInternalPriceInr(),
      was: internalDiwali ? INTERNAL_SALE_MRP_INR : internalSale ? INTERNAL_PRICE_INR : undefined,
      note: internalDiwali ? `${OFFER_BADGE} · ends ${FULL_ACCESS_SALE_END_LABEL}` : undefined,
      countdownEndsAt: internalDiwali ? FULL_ACCESS_SALE_ENDS_AT : xmas ? bonus?.endsAt : undefined,
      cta: "Get Internal HR →",
      proof: "🤝 Referrals + Interview Kit + Resume Makeover, all in one",
      href: "/internal-openings",
      ribbon: "⭐ Best for interviews",
      tag: "Everything in one plan",
      rating,
      features: INTERNAL_FEATURES,
    },
    {
      key: "full",
      name: "Full Access",
      period: "3 months",
      price: getFullAccessPriceInr(),
      was: fullSale ? FULL_ACCESS_SALE_MRP_INR : undefined,
      featured: true,
      countdownEndsAt: fullSale ? FULL_ACCESS_SALE_ENDS_AT : xmas ? bonus?.endsAt : undefined,
      cta: hasFullAccess ? "Your access is active ✓" : "Get Full Access →",
      proof: interviewCount && interviewCount > 0
        ? `📞 ${interviewCount.toLocaleString("en-IN")} interview calls landed by members so far`
        : "📞 One interview call is worth far more than ₹149",
      href: hasFullAccess ? "/dashboard" : "/unlock",
      note: fullSale ? `${OFFER_BADGE} · ends ${FULL_ACCESS_SALE_END_LABEL}` : undefined,
      features: FULL_FEATURES,
    },
  ];

  return (
    <section className="fp-pricing" data-app-hide id="pricing">
      <div className="fp-pricing-head">
        <span className="fp-eyebrow">Membership Pricing</span>
        {interviewCount && interviewCount > 0 ? (
          <h2>
            {interviewCount.toLocaleString("en-IN")} students tried it and got <span>interview calls</span>.
            <br />
            Your luck could be next.
          </h2>
        ) : (
          <h2>
            Plans that get you <span>interview calls</span>
          </h2>
        )}
        <p>Join {studentLabel} students applying directly to HRs — one payment, no auto-debit.</p>
        <div className="fp-tags">
          <span className="fp-tag">
            <span aria-hidden="true" className="fp-tag-dot" />
            Peak hiring season
            <span className="fp-tag-sep" aria-hidden="true" />
            <span className="fp-tag-muted">
              {fullSale ? `${OFFER_BADGE} until ${FULL_ACCESS_SALE_END_LABEL}` : "New roles added daily"}
            </span>
          </span>
        </div>
      </div>

      <div className="fp-serious">
        <span aria-hidden="true" className="fp-serious-ico">🎯</span>
        <div>
          <strong>Built for freshers who are serious about getting hired.</strong>
          <span>
            Not for casual scrolling — for students ready to apply every day, write to real HRs and treat their job
            search like a job.
          </span>
        </div>
      </div>

      <div className="fp-grid fp-grid-2">
        {plans.map((p) => {
          const off = pctOff(p.price, p.was);
          const card = (
            <article
              className={`fp-card${p.featured ? " fp-card-featured" : ""}${p.ribbon ? " fp-card-gold" : ""}${p.kitRibbon ? " fp-card-kit" : ""}`}
              key={p.key}
            >
              {p.featured && <div className="fp-ribbon">Most popular</div>}
              {p.ribbon && <div className="fp-ribbon fp-ribbon-gold">{p.ribbon}</div>}
              {p.kitRibbon && <div className="fp-ribbon fp-ribbon-kit">{p.kitRibbon}</div>}
              <div className="fp-card-body">
                <h3 className="fp-name">
                  <span aria-hidden="true" className="fp-spark">
                    ✦
                  </span>
                  {p.name}
                </h3>
                {(p.tag || p.rating) && (
                  <div className="fp-meta">
                    {p.tag && <span className="fp-tag-gold">{p.tag}</span>}
                    {p.rating && (
                      <span
                        aria-label={`Rated ${p.rating.avg.toFixed(1)} out of 5`}
                        className="fp-rating"
                      >
                        <span aria-hidden="true" className="fp-stars">
                          ★★★★★
                        </span>
                        <b>{p.rating.avg.toFixed(1)}</b>/5
                      </span>
                    )}
                  </div>
                )}
                <div className="fp-period-row">
                  <span className="fp-period">{p.period}</span>
                  {xmas && <span className="fp-bonus">🎁 +1 month FREE today</span>}
                </div>

                <div className="fp-price">₹{p.price.toLocaleString("en-IN")}</div>
                <div className="fp-was-row">
                  {off > 0 ? (
                    <>
                      <s>₹{p.was?.toLocaleString("en-IN")}</s>
                      <span className="fp-off">{off}% OFF</span>
                    </>
                  ) : (
                    <span className="fp-dayprice">
                      = just <b>₹{(p.price / 90).toFixed(2)}/day</b> · less than a cup of chai ☕
                    </span>
                  )}
                </div>
                {p.note && <p className="fp-note">{p.note}</p>}

                {p.countdownEndsAt ? (
                  <OfferCountdown
                    endsAt={p.countdownEndsAt}
                    label={!fullSale && !internalDiwali && xmas ? "Bonus ends in" : "Offer ends in"}
                  />
                ) : (
                  <div className="fp-countdown-gap" />
                )}

                <Link prefetch={false} className={`fp-cta${p.featured ? " fp-cta-primary" : ""}`} href={p.href}>
                  {p.cta}
                </Link>
                {p.proof && <p className="fp-proof">{p.proof}</p>}

                <ul className="fp-features">
                  {p.features.map((f) => (
                    <li className={f.highlight ? "is-key" : f.included === false ? "is-off" : undefined} key={f.text}>
                      <Check included={f.included !== false} />
                      {f.text}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          );
          // ₹49 / 7-day trial card, in the space under the (shorter) Full
          // Access card. Hidden for people who already have access.
          if (!p.featured || hasFullAccess) return card;
          return (
            <div className="fp-col" key={p.key}>
              {card}
              <aside className="fp-trialcard" aria-label="7-day trial">
                <span className="fp-trialcard-tag">🧪 Not sure yet? Try it first</span>
                <div className="fp-trialcard-row">
                  <div>
                    <h3>7-Day Trial</h3>
                    <p>Full Access for a week. Like it? Upgrade anytime.</p>
                  </div>
                  <div className="fp-trialcard-price">
                    ₹49<small>/ 7 days</small>
                  </div>
                </div>
                <ul>
                  <li>✓ All fresh jobs &amp; internships</li>
                  <li>✓ Direct HR emails &amp; apply links</li>
                  <li>✓ One-time payment, no auto-debit</li>
                </ul>
                <Link prefetch={false} className="fp-trialcard-cta" href="/unlock?plan=trial">
                  Start 7-day trial for ₹49 →
                </Link>
                <span className="fp-trialcard-note">One trial per account</span>
              </aside>
            </div>
          );
        })}
      </div>

      <div className="fp-foot">
        <SafePay />
      </div>
    </section>
  );
}
