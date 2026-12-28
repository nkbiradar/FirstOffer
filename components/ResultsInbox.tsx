"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Real result emails (names, emails, company names and links blacked out),
// shown as a small "inbox" stack above the hero's "Today's openings" card.
// The cards take turns at the front (CSS-only, .dh-res-* in
// globals.css); hover pauses it, a click opens the full redacted email in a
// lightbox (close button, Esc, prev/next arrows, swipe on mobile).
// These are the founder's own emails — the header says so on purpose.
const RESULTS = [
  {
    src: "/images/results/result-offer-full.webp",
    chip: "Offer · Internship",
    role: "₹30k/mo stipend · Bengaluru · PPO track",
    tone: "green",
  },
  {
    src: "/images/results/result-referral2-full.webp",
    chip: "Referred · MNC",
    role: "Quality Engineer – Automation",
    tone: "blue",
  },
  {
    src: "/images/results/result-referral-full.webp",
    chip: "Referred · Big Tech",
    role: "Product Management Intern",
    tone: "blue",
  },
  {
    src: "/images/results/result-interview-booked-full.webp",
    chip: "Interview booked",
    role: "Product Intern · startup",
    tone: "green",
  },
  {
    src: "/images/results/result-interview-full.webp",
    chip: "Shortlisted · Round 1 interview",
    role: "Forward Deployed Engineer Intern",
    tone: "green",
  },
  {
    src: "/images/results/result-shortlist-full.webp",
    chip: "Shortlisted · next round",
    role: "Product Internship · Bengaluru",
    tone: "blue",
  },
  {
    src: "/images/results/result-assignment-full.webp",
    chip: "Shortlisted · assignment round",
    role: "SDE Intern · ₹25k/mo + ₹6 LPA PPO",
    tone: "amber",
  },
] as const;

export default function ResultsInbox() {
  const [open, setOpen] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  const n = RESULTS.length;

  const close = useCallback(() => setOpen(null), []);
  const go = useCallback(
    (d: number) => setOpen((o) => (o === null ? o : (o + d + n) % n)),
    [n],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close, go]);

  const cur = open === null ? null : RESULTS[open];

  return (
    <div className="dh-res">
      <p className="dh-res-head">
        <span className="dh-live-dot" />
        Real shortlist emails · applied the FirstOffer way
      </p>
      <div className="dh-res-stack">
        {RESULTS.map((r, i) => (
          <a
            className="dh-res-card"
            href={r.src}
            key={r.src}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              setOpen(i);
            }}
            style={{ animationDelay: `${-i * 4}s` }}
            title="View the full email (personal details hidden)"
          >
            <span className="dh-res-bar">
              <span className={`dh-res-chip dh-res-${r.tone}`}>{r.chip}</span>
              <span className="dh-res-role">{r.role}</span>
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={`Real email (personal details hidden): ${r.chip}, ${r.role}`} loading="lazy" src={r.src} />
          </a>
        ))}
      </div>

      {cur && open !== null && createPortal(
        <div
          aria-label="Real result emails"
          aria-modal="true"
          className="dh-lb"
          onClick={close}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1);
          }}
          onTouchStart={(e) => {
            touchX.current = e.touches[0].clientX;
          }}
          role="dialog"
        >
          <div className="dh-lb-top" onClick={(e) => e.stopPropagation()}>
            <span className={`dh-res-chip dh-res-${cur.tone}`}>{cur.chip}</span>
            <span className="dh-lb-role">{cur.role}</span>
            <span className="dh-lb-count">
              {open + 1} / {n}
            </span>
            <button aria-label="Close" className="dh-lb-close" onClick={close} type="button">
              ×
            </button>
          </div>

          <div className="dh-lb-stage">
            <button
              aria-label="Previous email"
              className="dh-lb-nav dh-lb-prev"
              onClick={(e) => {
                e.stopPropagation();
                go(-1);
              }}
              type="button"
            >
              ‹
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt={`Real email (personal details hidden): ${cur.chip}, ${cur.role}`}
              className="dh-lb-img"
              key={cur.src}
              onClick={(e) => e.stopPropagation()}
              src={cur.src}
            />
            <button
              aria-label="Next email"
              className="dh-lb-nav dh-lb-next"
              onClick={(e) => {
                e.stopPropagation();
                go(1);
              }}
              type="button"
            >
              ›
            </button>
          </div>

          <div className="dh-lb-dots" onClick={(e) => e.stopPropagation()}>
            {RESULTS.map((r, i) => (
              <button
                aria-label={`Show email ${i + 1}`}
                className={i === open ? "on" : ""}
                key={r.src}
                onClick={() => setOpen(i)}
                type="button"
              />
            ))}
          </div>
          <p className="dh-lb-hint">Swipe or use ← → · names, companies and links hidden</p>
        </div>,
        document.body,
      )}
    </div>
  );
}
