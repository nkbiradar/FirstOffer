import { unstable_cache } from "next/cache";
// Backs the admin-only "how many strangers visited the site" number on
// /admin (Visitors Today / Total Visitors). Deliberately NOT a full
// analytics system — no page-level breakdown, no referrers, no bot
// filtering beyond "had to run the browser's JS to get here" (see
// components/VisitTracker.tsx, the only thing that calls recordVisit()).
// Always uses the service-role client — same convention as the rest of
// this file's siblings (admin-opportunities.ts, etc.) — since RLS on
// site_visits has no policies at all (see supabase/schema.sql).
import { createAdminClient } from "@/lib/supabase/admin";

/** yyyy-mm-dd in IST — matches istDateKey() in admin-opportunities.ts, so "today" means the same thing across every admin stat. */
function istDateKey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/**
 * Records one visit from `visitorId` (the long-lived cookie value minted by
 * app/api/site-visit/route.ts) for today. Upserted with `ignoreDuplicates`
 * on the (visitor_id, day) primary key, so a visitor loading ten pages in
 * one day still only ever produces one row — this is what makes "Visitors
 * Today" and "Total Visitors" both mean unique people, not raw page loads.
 * Fails soft: a logging hiccup should never break the page that triggered it.
 */
export async function recordVisit(visitorId: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("site_visits")
    .upsert({ visitor_id: visitorId, day: istDateKey() }, { onConflict: "visitor_id,day", ignoreDuplicates: true });

  if (error) {
    console.error("recordVisit failed:", error.message);
  }
}

export type SiteVisitStats = {
  today: number;
  allTime: number;
};

/**
 * Today = count of rows for today's date key (one per unique visitor,
 * thanks to the upsert above). All-time = count of DISTINCT visitor_id
 * across every row ever — a visitor who's come back on five different days
 * still only counts once.
 *
 * There's no `count(distinct ...)` in the supabase-js query builder, and a
 * single unbounded `.select("visitor_id")` silently caps at PostgREST's
 * default 1000-row limit — the exact same class of bug fixed in
 * getAdminDashboardStats() (see that file's history). site_visits has one
 * row per (visitor_id, day), not per distinct visitor, so that cap is hit
 * quickly once the site's been live for a while — this paginates through
 * every row in fixed-size pages and de-dupes in memory instead of relying
 * on a single fetch, so "Total Visitors" keeps growing correctly no matter
 * how many rows the table has.
 */
// All-time DISTINCT visitors.
//
// Preferred path: the site_visits_unique_count() SQL function (see the
// "site_visits_unique_count" block at the end of supabase/schema.sql), which
// counts inside Postgres and sends back ONE number. The old way downloaded
// every visitor_id row (hundreds of thousands, megabytes each time) just to
// count them, which was a real chunk of the free plan's 5 GB/month egress.
//
// If that function hasn't been created yet, it falls back to the old paged
// scan — but cached for 6 hours instead of 10 minutes, since this is only an
// admin dashboard number.
const getAllTimeVisitors = unstable_cache(
  async (): Promise<number> => {
    const admin = createAdminClient();

    const rpc = await admin.rpc("site_visits_unique_count");
    if (!rpc.error && rpc.data !== null && rpc.data !== undefined) {
      return Number(rpc.data);
    }
    console.error(
      "site_visits_unique_count() not available, falling back to a full scan:",
      rpc.error?.message,
    );

    const { count } = await admin.from("site_visits").select("visitor_id", { count: "exact", head: true });
    const PAGE_SIZE = 1000;
    const pages = Math.ceil((count ?? 0) / PAGE_SIZE);
    const results = await Promise.all(
      Array.from({ length: pages }, (_, i) =>
        admin
          .from("site_visits")
          .select("visitor_id")
          .order("visitor_id")
          .range(i * PAGE_SIZE, i * PAGE_SIZE + PAGE_SIZE - 1),
      ),
    );
    const ids = new Set<string>();
    for (const { data, error } of results) {
      if (error) {
        console.error("getSiteVisitStats (all-time) failed:", error.message);
        continue;
      }
      for (const row of data ?? []) ids.add(row.visitor_id);
    }
    return ids.size;
  },
  ["site-visits-all-time-v3"],
  { revalidate: 6 * 60 * 60 },
);

export async function getSiteVisitStats(): Promise<SiteVisitStats> {
  const admin = createAdminClient();
  // "Today" stays live (one head-only count); all-time comes from the cache.
  const [todayResult, allTime] = await Promise.all([
    admin.from("site_visits").select("visitor_id", { count: "exact", head: true }).eq("day", istDateKey()),
    getAllTimeVisitors(),
  ]);
  if (todayResult.error) {
    console.error("getSiteVisitStats (today) failed:", todayResult.error.message);
  }
  return { today: todayResult.count ?? 0, allTime };
}
