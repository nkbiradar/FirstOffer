"use client";

// "January = peak hiring season" band shown between the hero and pricing.
// Before 1 Jan it counts down to the season; in January it says the season
// is live. It hides itself after HIDE_AFTER so it never goes stale.
import Link from "next/link";
import { useEffect, useState } from "react";

const SEASON_START = new Date("2027-01-01T00:00:00+05:30").getTime();
const HIDE_AFTER = new Date("2027-02-01T00:00:00+05:30").getTime();

const POINTS = [
  { icon: "📈", title: "More openings, every day", text: "A big jump in daily posts from 1 Jan, all from companies hiring right now." },
  { icon: "📞", title: "Calls from HR agencies", text: "Members' profiles go to our hiring-agency partners. Calls start from the 2nd week of Jan." },
  { icon: "🎯", title: "Hiring-first feed", text: "Fewer \"maybe\" listings, more active roles you can apply to today." },
];

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
const pad = (n: number) => String(n).padStart(2, "0");

export default function HiringSeasonBanner({ hasFullAccess = false }: { hasFullAccess?: boolean }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (now !== null && now >= HIDE_AFTER) return null;
  const live = now !== null && now >= SEASON_START;
  const left = parts(now === null ? 0 : SEASON_START - now);

  return (
    <section aria-label="January hiring season" className="hs-band">
      <div className="container">
        <div className="hs-card">
          <div aria-hidden="true" className="hs-glow" />
          <div className="hs-head">
            <span className="hs-pill">
              <span className="hs-dot" />
              {live ? "Hiring season is LIVE" : "Coming in January"}
            </span>
            <h2 className="hs-title">
              January is <span className="hs-grad">peak hiring season</span> 🚀
            </h2>
            <p className="hs-sub">
              Companies open fresh budgets in the new year and the fresher hiring wave begins. The ones who apply
              first get the calls first, so be ready before it starts.
            </p>
          </div>

          {!live && (
            <div aria-live="polite" className="hs-count">
              {[
                ["Days", left.d],
                ["Hours", left.h],
                ["Mins", left.m],
                ["Secs", left.s],
              ].map(([label, v]) => (
                <div className="hs-cell" key={label as string}>
                  <span className="hs-num">{now === null ? "--" : pad(v as number)}</span>
                  <span className="hs-lbl">{label}</span>
                </div>
              ))}
            </div>
          )}

          <ul className="hs-points">
            {POINTS.map((p, i) => (
              <li className="hs-point" key={p.title} style={{ animationDelay: `${0.1 + i * 0.12}s` }}>
                <span aria-hidden="true" className="hs-icon">{p.icon}</span>
                <span>
                  <strong>{p.title}</strong>
                  <span className="hs-ptext">{p.text}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="hs-cta">
            {hasFullAccess ? (
              <p className="hs-ready">✅ You&apos;re all set. Keep the email you paid with handy, and apply early.</p>
            ) : (
              <>
                <Link className="hs-btn" href="/unlock" prefetch={false}>
                  Get ready for January →
                </Link>
                <span className="hs-small">Full Access from ₹149 · get in before the rush</span>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
