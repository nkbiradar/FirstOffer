import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAdminDashboardStats } from "@/lib/data/admin-opportunities";
import { getAnnouncementForAdmin } from "@/lib/data/site-announcement";
import { getSiteVisitStats } from "@/lib/data/site-visits";
import CountUp from "@/components/CountUp";

type SearchParams = { [key: string]: string | string[] | undefined };

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const announcementError = firstValue(params.announcement_error);
  const announcementStatus = firstValue(params.announcement_status);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [stats, announcement, visitStats] = await Promise.all([
    getAdminDashboardStats(),
    getAnnouncementForAdmin(),
    getSiteVisitStats(),
  ]);

  return (
    <div className="admin-shell">
      <main className="admin-page">
        <span className="eyebrow">
          <span className="eyebrow-dot" />
          Admin
        </span>
        <h1 style={{ marginTop: 12 }}>Dashboard</h1>
        <p className="admin-eyebrow">Signed in as {user?.email ?? "unknown"}</p>

        <div className="admin-stats">
          <div className="card admin-stat">
            <span className="admin-stat-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <rect x="3" y="7" width="18" height="12" rx="2" />
                <path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="admin-stat-value">
              <CountUp value={stats.total} />
            </span>
            <span className="admin-stat-label">Total Opportunities</span>
          </div>
          <div className="card admin-stat">
            <span className="admin-stat-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="admin-stat-value">
              <CountUp value={stats.todayPublished} />
            </span>
            <span className="admin-stat-label">Published Today</span>
          </div>
          <div className="card admin-stat">
            <span className="admin-stat-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="admin-stat-value">
              <CountUp value={stats.drafts} />
            </span>
            <span className="admin-stat-label">Drafts</span>
          </div>
          <div className="card admin-stat">
            <span className="admin-stat-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="admin-stat-value">
              <CountUp value={stats.expired} />
            </span>
            <span className="admin-stat-label">Expired</span>
          </div>
          <div className="card admin-stat">
            <span className="admin-stat-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </span>
            <span className="admin-stat-value">
              <CountUp value={visitStats.today} />
            </span>
            <span className="admin-stat-label">Visitors Today</span>
          </div>
          <div className="card admin-stat">
            <span className="admin-stat-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <circle cx="9" cy="8" r="3" />
                <circle cx="16.5" cy="9.5" r="2.5" />
                <path d="M3 20c0-3 3-5 6-5s6 2 6 5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M15 15c2.5.3 4 2 4 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="admin-stat-value">
              <CountUp value={visitStats.allTime} />
            </span>
            <span className="admin-stat-label">Total Visitors</span>
          </div>
        </div>
        <p className="hint" style={{ marginTop: -8, marginBottom: 24 }}>
          Visitors are counted per unique browser (via a cookie), admin visits excluded — not a full analytics
          suite, just the headline number.
        </p>

        <div className="admin-dashboard-actions">
          <Link prefetch={false} className="btn btn-primary" href="/admin/opportunities/new">
            + Add Opportunity
          </Link>
          <Link prefetch={false} className="btn btn-secondary" href="/admin/opportunities/import">
            Bulk Import
          </Link>
          <Link prefetch={false} className="btn btn-secondary" href="/admin/opportunities">
            Manage Opportunities
          </Link>
          <Link prefetch={false} className="btn btn-secondary" href="/admin/companies">
            Manage Companies
          </Link>
          <Link prefetch={false} className="btn btn-secondary" href="/admin/testimonials">
            Manage Testimonials
          </Link>
          <Link prefetch={false} className="btn btn-secondary" href="/admin/subscriptions">
            View Subscriptions
          </Link>
          <Link prefetch={false} className="btn btn-secondary" href="/admin/broadcast">
            Email All Users
          </Link>
          <Link prefetch={false} className="btn btn-secondary" href="/admin/referrals">
            Referral Rewards
          </Link>
          <Link prefetch={false} className="btn btn-secondary" href="/admin/referral-openings">
            Referral Openings
          </Link>
        </div>

        <section className="card announcement-card">
          <h2>Homepage Announcement</h2>
          <p className="hint">
            Post a message here and it shows as a banner above Today&apos;s Opportunities on the homepage —
            whether or not anything&apos;s been published today. Use it for &ldquo;nothing&apos;s up
            yet, check back soon&rdquo; on a slow day, or &ldquo;15 posted today, more coming shortly&rdquo; on
            a busy one. It stays live until you remove it below, so take it down once it&apos;s no longer
            relevant.
          </p>

          {announcementError && <p className="form-error">{announcementError}</p>}
          {announcementStatus === "posted" && (
            <p className="bulk-summary">Announcement posted — it&apos;s now live on the homepage.</p>
          )}
          {announcementStatus === "removed" && <p className="bulk-summary">Announcement removed.</p>}

          {announcement?.is_active && (
            <p className="announcement-live-badge">
              <span className="dot" /> Currently live on the homepage
            </p>
          )}

          <form action="/api/admin/announcement" method="post" className="announcement-form">
            <label className="bulk-field bulk-field-wide">
              Message
              <textarea
                name="message"
                rows={2}
                maxLength={280}
                defaultValue={announcement?.message ?? ""}
                placeholder="e.g. Today's opportunities are delayed — new roles will be added shortly. Check back soon!"
              />
            </label>
            <div className="form-actions">
              <button className="btn btn-primary" name="intent" value="post" type="submit">
                {announcement?.is_active ? "Update Announcement" : "Post Announcement"}
              </button>
              {announcement?.is_active && (
                <button className="btn btn-secondary" name="intent" value="remove" type="submit">
                  Remove Announcement
                </button>
              )}
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
