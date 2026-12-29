"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Homepage New Year 2027 popup (29 Dec 2026 – 5 Jan 2027). Prices do NOT
// change: the offer is a real bonus month — anything bought before NEW_YEAR_BONUS_ENDS_AT
// gets 4 months of access instead of 3 (lib/payments/razorpay.ts
// getAccessPeriodMs). Reuses the .dw-* popup layout from DiwaliOfferPopup;
// only the art and copy are new (.xm-* and .ny-* in globals.css).
// Once per browser session, shortly after the page loads.

const SEEN_KEY = "fo-newyear-popup-seen";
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
  const sparks = Array.from({ length: 22 }, (_, i) => ({
    x: 20 + ((i * 47) % 480),
    y: 28 + ((i * 29) % 60),
    d: (i % 6) * 0.45,
    r: 0.9 + (i % 3) * 0.6,
  }));
  const bursts: [number, number, string, number][] = [
    [80, 56, "#f472b6", 0],
    [440, 52, "#60a5fa", 0.7],
    [175, 44, "#fbbf24", 1.4],
    [345, 60, "#4ade80", 2.1],
  ];
  return (
    <svg aria-hidden="true" className="dw-art" preserveAspectRatio="xMidYMid slice" viewBox="0 0 520 150">
      <defs>
        <linearGradient id="nySky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1e1b4b" />
          <stop offset="1" stopColor="#0b0a1f" />
        </linearGradient>
        <linearGradient id="nyGold" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="0.5" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#fde68a" />
        </linearGradient>
      </defs>
      <rect fill="url(#nySky)" height="150" width="520" />
      {sparks.map((p, i) => (
        <circle className="xm-bulb" cx={p.x} cy={p.y} fill="#fff" key={i} r={p.r} style={{ animationDelay: `${p.d}s` }} />
      ))}
      {bursts.map(([x, y, c, d], i) => (
        <g className="ny-burst" key={i} style={{ animationDelay: `${d}s`, transformOrigin: `${x}px ${y}px` }}>
          {Array.from({ length: 12 }, (_, k) => {
            const ang = (k * Math.PI) / 6;
            return (
              <line
                key={k}
                stroke={c}
                strokeLinecap="round"
                strokeWidth={2.2}
                x1={x + Math.cos(ang) * 6}
                x2={x + Math.cos(ang) * 22}
                y1={y + Math.sin(ang) * 6}
                y2={y + Math.sin(ang) * 22}
              />
            );
          })}
        </g>
      ))}
      <text className="ny-year" fill="url(#nyGold)" fontFamily="Georgia, 'Times New Roman', serif" fontSize="50" fontWeight="800" textAnchor="middle" x="260" y="104">
        2027
      </text>
      <text fill="url(#nyGold)" fontFamily="Georgia, 'Times New Roman', serif" fontSize="20" fontStyle="italic" fontWeight="700" x="24" y="118">
        Happy
      </text>
      <text fill="url(#nyGold)" fontFamily="Georgia, 'Times New Roman', serif" fontSize="20" fontStyle="italic" fontWeight="700" textAnchor="end" x="496" y="118">
        New Year
      </text>
    </svg>
  );
}

export default function NewYearOfferPopup({ endsAt, endLabel, plans }: Props) {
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
        className="dw-card xm-card ny-card"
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
          <span className="dw-eyebrow xm-eyebrow ny-eyebrow">🎆 New Year 2027 Offer · ends {endLabel}, 11:59 PM</span>
          <h2 id="xm-title">
            Start 2027 with <span className="xm-hl ny-hl">1 month FREE</span>
          </h2>
          <p className="dw-sub">
            January is peak hiring season. Join before {endLabel} and your plan runs <b>4 months instead of 3</b>, same price, no auto-debit.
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
