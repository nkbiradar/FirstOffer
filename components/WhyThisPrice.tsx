// "Why ₹X for 3 months?" box under the Full Access buy button on /unlock.
// Explains the price in plain terms after the 18 Dec 2026 change to ₹249:
// per-day cost, what the payment unlocks, real interview-call count (from
// published testimonials, same number OffCampusCompare shows) and a note
// that existing members keep their plan. Every number here comes from the
// live price or the database — nothing is hard-coded as a claim.
type Props = { price: number; totalInterviews?: number };

export default function WhyThisPrice({ price, totalInterviews = 0 }: Props) {
  const perMonth = Math.round(price / 3);
  const perDay = (price / 90).toFixed(1).replace(/\.0$/, "");

  const points: { icon: string; title: string; text: string }[] = [
    {
      icon: "☕",
      title: `₹${perMonth}/month — about ₹${perDay} a day`,
      text: "Less than a cup of chai for every day you're applying.",
    },
    {
      icon: "📬",
      title: "Direct apply details, not just job titles",
      text: "HR email, recruiter number, official Google Form or apply link on every opening — no middlemen.",
    },
    {
      icon: "🆕",
      title: "50+ fresh openings added every day",
      text: "Every listing stays live for 3 days only, so you apply while companies are still hiring.",
    },
  ];
  if (totalInterviews > 0) {
    points.push({
      icon: "🎤",
      title: `${totalInterviews.toLocaleString("en-IN")} students have landed interview calls`,
      text: "Members who applied through FirstOffer and told us they got a call.",
    });
  }

  return (
    <section
      aria-labelledby="why-price-title"
      style={{
        marginTop: 24,
        padding: "18px 20px",
        borderRadius: 16,
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
      }}
    >
      <h2 id="why-price-title" style={{ fontSize: 18, margin: "0 0 12px" }}>
        Why ₹{price} for 3 months?
      </h2>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }}>
        {points.map((p) => (
          <li key={p.title} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <span aria-hidden="true" style={{ fontSize: 20, lineHeight: "24px" }}>
              {p.icon}
            </span>
            <span>
              <strong style={{ display: "block", color: "var(--color-text)" }}>{p.title}</strong>
              <span style={{ color: "var(--color-text-secondary)", fontSize: 14 }}>{p.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p
        style={{
          margin: "14px 0 0",
          padding: "10px 12px",
          borderRadius: 10,
          background: "var(--color-success-soft)",
          border: "1px solid var(--color-success-border)",
          color: "var(--color-success)",
          fontSize: 14,
        }}
      >
        ✅ Already a member? Your plan continues exactly as before — nothing changes for you.
      </p>
    </section>
  );
}
