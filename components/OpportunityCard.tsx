import Link from "next/link";
import { experienceLabel } from "@/lib/experience";
import type { OpportunityWithCompany } from "@/lib/data/opportunities";
import { avatarGradient, formatDeadlineUrgency, formatRelativeTime, initials, splitSkills } from "@/lib/ui-format";

const TYPE_LABELS: Record<string, string> = {
  internship: "Internship",
  full_time: "Full-time",
};

const WORK_MODE_LABELS: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
};

// Every listing is live for 3 days (expires_at = published_at + 3 days, see
// lib/data/admin-opportunities.ts). This tag shows the real time left.
const LISTING_MS = 3 * 24 * 60 * 60 * 1000;
function liveTag(expiresAt: string | null, publishedAt: string | null): { text: string; last: boolean } | null {
  const end = expiresAt ? Date.parse(expiresAt) : publishedAt ? Date.parse(publishedAt) + LISTING_MS : NaN;
  if (Number.isNaN(end)) return null;
  const ms = end - Date.now();
  if (ms <= 0) return null;
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return { text: "🔥 Closing soon", last: true };
  if (h < 24) return { text: `🔥 Last day · ${h}h left`, last: true };
  return { text: `⏳ Live 3 days only · ${Math.floor(h / 24)}d ${h % 24}h left`, last: false };
}

// Links by id (schema has no opportunity slug, only companies do).
//
// Signed-out visitors get sent to sign in first: the card links to
// /login?next=/opportunities/{id} instead of the opportunity page itself,
// so Google sign-in returns them straight to the listing they clicked. This
// only gates the click — the opportunity URL itself is untouched, so
// Googlebot (and anyone with a direct/shared link) can still reach and
// index it; see app/opportunities/[id]/page.tsx's SEO comments for why that
// matters here.
export default function OpportunityCard({
  opportunity,
  isSignedIn,
}: {
  opportunity: OpportunityWithCompany;
  isSignedIn: boolean;
}) {
  const {
    id,
    role,
    opportunity_type,
    batch,
    experience_min,
    experience_max,
    stipend,
    salary,
    location,
    work_mode,
    skills: rawSkills,
    published_at,
    deadline,
    company,
    is_immediate_hiring,
    expires_at,
  } = opportunity;
  const expLabel = experienceLabel(experience_min ?? null, experience_max ?? null);
  const live = liveTag(expires_at, published_at);
  const skills = splitSkills(rawSkills);

  const compensation = stipend || salary;
  const postedLabel = formatRelativeTime(published_at);
  const isFresh = postedLabel === "Today";
  const urgency = formatDeadlineUrgency(deadline);
  const workModeLabel = work_mode ? WORK_MODE_LABELS[work_mode] : null;
  const companyName = company?.name ?? "";
  const { a, b } = avatarGradient(companyName || role);

  const href = isSignedIn ? `/opportunities/${id}` : `/login?next=/opportunities/${id}`;

  return (
    <Link prefetch={false}
      className="opportunity-card"
      href={href}
      style={{ ["--avatar-a" as string]: a, ["--avatar-b" as string]: b }}
    >
      <div className="opportunity-card-top">
        <div className="opportunity-company-row">
          <span className="company-avatar">
            {company?.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img alt="" src={company.logo_url} />
            ) : (
              initials(companyName || role)
            )}
          </span>
          {companyName && <p className="opportunity-company">{companyName}</p>}
        </div>
        {postedLabel && (
          <span className="opportunity-posted-group">
            <span className={`opportunity-posted ${isFresh ? "opportunity-posted-fresh" : ""}`}>
              {isFresh && <span className="opportunity-fresh-dot" />}
              Posted {postedLabel.toLowerCase()}
            </span>
            <span className="opportunity-apply-fast">Apply fast</span>
          </span>
        )}
      </div>

      <h3 className="opportunity-role">{role}</h3>

      {(is_immediate_hiring || live || opportunity_type || batch.length > 0 || expLabel || urgency) && (
        <div className="badge-row">
          {is_immediate_hiring && <span className="badge badge-immediate">⚡ Immediate Hiring</span>}
          {live && <span className={`badge badge-live${live.last ? " is-last" : ""}`}>{live.text}</span>}
          {opportunity_type && (
            <span className={`badge badge-${opportunity_type}`}>{TYPE_LABELS[opportunity_type]}</span>
          )}
          {batch.length > 0 && <span className="badge badge-neutral">Batch {batch.join(" / ")}</span>}
          {expLabel && <span className="badge badge-neutral">💼 {expLabel}</span>}
          {urgency && <span className={`badge badge-urgency-${urgency.level}`}>{urgency.label}</span>}
        </div>
      )}

      {(location || workModeLabel) && (
        <p className="opportunity-meta">
          {location && <span>{location}</span>}
          {workModeLabel && <span>{workModeLabel}</span>}
        </p>
      )}

      {compensation && <p className="opportunity-comp">{compensation}</p>}

      {skills.length > 0 && (
        <p className="opportunity-skills">
          {skills.slice(0, 4).map((skill) => (
            <span className="skill-chip" key={skill}>
              {skill}
            </span>
          ))}
          {skills.length > 4 && <span className="skill-chip">+{skills.length - 4}</span>}
        </p>
      )}

      <span className="opportunity-card-link">
        View Opportunity
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
          <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </Link>
  );
}
