// Real result emails (names, emails, company names and links blacked out),
// shown as a small "inbox" stack above the hero's "Today's openings" card.
// The cards take turns at the front (CSS-only, .dh-res-* in
// globals.css); hover pauses it, a click opens the full redacted email.
// These are the founder's own emails — the header says so on purpose.
const RESULTS = [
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
            rel="noopener"
            style={{ animationDelay: `${-i * 4}s` }}
            target="_blank"
            title="Open the full email (personal details hidden)"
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
    </div>
  );
}
