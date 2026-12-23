"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Homepage Christmas popup (23–25 Dec 2026). Prices do NOT change: the
// offer is a real bonus month — anything bought before CHRISTMAS_BONUS_ENDS_AT
// gets 4 months of access instead of 3 (lib/payments/razorpay.ts
// getAccessPeriodMs). Reuses the .dw-* popup layout from DiwaliOfferPopup;
// only the art and copy are new (.xm-* in globals.css).
// Once per browser session, shortly after the page loads.

const SEEN_KEY = "fo-xmas-popup-seen";
const OPEN_DELAY_MS = 700;

type Plan = {
  name: string;
  tagline: string;
  price: number;
  href: string;
  cta: string;
  featured?: boolean;
  badge?: string;
};

type Props = { endsAt: string; endLabel: string; plans: Plan[] };

function timeLeft(endsAt: string) {
  const ms = Date.parse(endsAt) - Date.now();
  if (ms <= 0) return null;
  return {
    d: Math.floor(ms / 86_400_000),
    h: Math.floor((ms % 86_400_000) / 3_600_000),
    m: Math.floor((ms % 3_600_000) / 60_000),
    s: Math.floor((ms % 60_000) / 1000),
  };
}
const pad = (n: number) => String(n).padStart(2, "0");

function Art() {
  const flakes = Array.from({ length: 26 }, (_, i) => ({
    x: (i * 37) % 520,
    d: (i % 7) * 0.6,
    r: 1 + (i % 3) * 0.6,
    s: 5 + (i % 4) * 1.5,
  }));
  return (
    <svg aria-hidden="true" className="dw-art" preserveAspectRatio="xMidYMid slice" viewBox="0 0 520 150">
      <defs>
        <linearGradient id="xmSky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0b2a24" />
          <stop offset="1" stopColor="#0a1512" />
        </linearGradient>
        <linearGradient id="xmGold" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect fill="url(#xmSky)" height="150" width="520" />
      {flakes.map((f, i) => (
        <circle className="xm-snow" cx={f.x} cy={-6} fill="#fff" key={i} r={f.r} style={{ animationDelay: `${f.d}s`, animationDuration: `${f.s}s` }} />
      ))}
      {/* tree */}
      <g transform="translate(260 18)">
        <polygon fill="#16a34a" points="0,0 -34,44 34,44" />
        <polygon fill="#15803d" points="0,22 -46,72 46,72" />
        <polygon fill="#166534" points="0,48 -58,102 58,102" />
        <rect fill="#78350f" height="14" width="14" x="-7" y="102" />
        <polygon className="xm-star" fill="url(#xmGold)" points="0,-12 4,-3 13,-3 6,3 8,12 0,7 -8,12 -6,3 -13,-3 -4,-3" />
        {[[-14, 34, "#f87171"], [16, 40, "#60a5fa"], [-24, 64, "#fbbf24"], [22, 70, "#f472b6"], [-34, 94, "#60a5fa"], [6, 88, "#f87171"], [36, 96, "#fbbf24"]].map(([x, y, c], i) => (
          <circle className="xm-bulb" cx={x as number} cy={y as number} fill={c as string} key={i} r={3.4} style={{ animationDelay: `${i * 0.25}s` }} />
        ))}
      </g>
      {/* gifts */}
      <g transform="translate(150 104)">
        <rect fill="#dc2626" height="26" rx="3" width="34" />
        <rect fill="#fde68a" height="26" width="6" x="14" />
        <rect fill="#fde68a" height="5" width="34" y="9" />
      </g>
      <g transform="translate(336 110)">
        <rect fill="#2563eb" height="20" rx="3" width="28" />
        <rect fill="#fde68a" height="20" width="5" x="11.5" />
      </g>
      <text fill="url(#xmGold)" fontFamily="Georgia, 'Times New Roman', serif" fontSize="22" fontStyle="italic" fontWeight="700" x="18" y="132">
        Merry
      </text>
      <text fill="url(#xmGold)" fontFamily="Georgia, 'Times New Roman', serif" fontSize="22" fontStyle="italic" fontWeight="700" textAnchor="end" x="502" y="132">
        Christmas
      </text>
    </svg>
  );
}

export default function ChristmasOfferPopup({ endsAt, endLabel, plans }: Props) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(() => timeLeft(endsAt));
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      /* storage blocked — still show once */
    }
    if (seen || !timeLeft(endsAt)) return;
    const t = setTimeout(() => {
      setOpen(true);
      try {
        window.sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        /* ignore */
      }
    }, OPEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [endsAt]);

  useEffect(() => {
    if (!open) return;
    const tick = setInterval(() => setLeft(timeLeft(endsAt)), 1000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      clearInterval(tick);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, endsAt]);

  if (!open || !left) return null;
  const close = () => setOpen(false);

  return createPortal(
    <div className="dw-overlay" onClick={close} role="presentation">
      <div
        aria-labelledby="xm-title"
        aria-modal="true"
        className="dw-card xm-card"
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <button aria-label="Close offer" className="dw-close" onClick={close} type="button">
          ×
        </button>
        <Art />
        <div className="dw-body">
          <span className="dw-eyebrow xm-eyebrow">🎄 Christmas Offer · ends {endLabel}, 11:59 PM</span>
          <h2 id="xm-title">
            Get <span className="xm-hl">1 month FREE</span> this Christmas
          </h2>
          <p className="dw-sub">
            Join before {endLabel} and your plan runs <b>4 months instead of 3</b> — same price, no auto-debit.
          </p>

          <div aria-label="Time left in the offer" className="dw-timer">
            {[
              [left.d, "days"],
              [left.h, "hrs"],
              [left.m, "mins"],
              [left.s, "secs"],
            ].map(([v, l]) => (
              <span key={l as string}>
                <b>{pad(v as number)}</b>
                <small>{l}</small>
              </span>
            ))}
          </div>

          <div className="dw-plans">
            {plans.map((p) => (
              <Link prefetch={false} className={`dw-plan${p.featured ? " dw-plan-featured" : ""}`} href={p.href} key={p.name} onClick={close}>
                {p.badge && <span className={`dw-badge${p.featured ? "" : " dw-badge-gold"}`}>{p.badge}</span>}
                <span className="dw-plan-name">{p.name}</span>
                <span className="dw-plan-tag">{p.tagline}</span>
                <span className="dw-price">
                  <b>₹{p.price}</b>
                  <span className="xm-months">
                    <s>3 months</s> 4 months
                  </span>
                </span>
                <span className="xm-gift">🎁 +1 month FREE</span>
                <span className="dw-plan-cta">{p.cta} →</span>
              </Link>
            ))}
          </div>

          <button className="dw-later" onClick={close} type="button">
            Maybe later
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
