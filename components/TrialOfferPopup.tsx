"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Homepage popup for the ₹49 / 7-day Full Access trial (replaces the
// two-plan New Year popup, Jan 2027). Shown once per browser session to
// visitors without Full Access. Reuses the .dw-* popup layout; .tp-* is new.
const SEEN_KEY = "fo-trial-popup-seen";
const OPEN_DELAY_MS = 700;

type Props = { fullPrice: number; bonusLabel?: string | null };

export default function TrialOfferPopup({ fullPrice, bonusLabel }: Props) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      /* storage blocked: still show once */
    }
    if (seen) return;
    const t = setTimeout(() => {
      setOpen(true);
      try {
        window.sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        /* ignore */
      }
    }, OPEN_DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;
  const close = () => setOpen(false);

  return createPortal(
    <div className="dw-overlay" onClick={close} role="presentation">
      <div
        aria-labelledby="tp-title"
        aria-modal="true"
        className="dw-card tp-card"
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <button aria-label="Close offer" className="dw-close" onClick={close} type="button">
          ×
        </button>
        <div aria-hidden="true" className="tp-hero">
          <span className="tp-ring" />
          <span className="tp-price">
            ₹49
            <small>7 DAYS</small>
          </span>
        </div>
        <div className="dw-body">
          <span className="dw-eyebrow tp-eyebrow">🧪 NEW · 7-Day Trial</span>
          <h2 id="tp-title">
            Try FirstOffer for just <span className="tp-hl">₹49</span>
          </h2>
          <p className="dw-sub">
            Not sure yet? Get <b>full access for 7 days</b>: every fresh job, direct HR emails and apply links. Like it?
            Upgrade anytime.
          </p>
          <ul className="tp-points">
            <li>🚀 50–100 fresh jobs daily</li>
            <li>📬 Direct HR emails</li>
            <li>🔒 One-time, no auto-debit</li>
          </ul>
          <Link prefetch={false} className="tp-cta" href="/unlock?plan=trial" onClick={close}>
            Start my 7-day trial for ₹49 →
          </Link>
          <Link prefetch={false} className="tp-alt" href="/unlock" onClick={close}>
            Or get 3 months for ₹{fullPrice}
            {bonusLabel ? ` (${bonusLabel})` : ""} →
          </Link>
          <button className="dw-later" onClick={close} type="button">
            Maybe later
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
