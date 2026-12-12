// Cross-request caches for PUBLIC data that every visitor sees the same way
// (homepage stats, live opportunities, companies, testimonials...). Without
// these, every page view ran ~15 Supabase queries before sending any HTML,
// which made the homepage take 3+ seconds. None of these functions read
// cookies, so they are safe to share between visitors.
// Freshness: admin changes clear these caches immediately (refreshPublicData),
// so the time windows below only matter for things that change on their own
// (listings expiring, new sign-ups). They used to be 60s / 5 min, which meant
// the homepage re-downloaded every live listing once a minute and used up the
// free Supabase plan's 5 GB/month egress. Opportunities / free pick /
// announcement: 10 min. Companies: 10 min. Stats, stories, interns: 1 hour.
import { revalidateTag, unstable_cache } from "next/cache";
import { getFreePickOpportunity, getHomepageOpportunities, getSiteStats } from "@/lib/data/opportunities";
import { getCompaniesWithPublishedCounts } from "@/lib/data/companies";
import { getPublishedTestimonials } from "@/lib/data/testimonials";
import { getActiveAnnouncement } from "@/lib/data/site-announcement";
import { getFeaturedInterns } from "@/lib/data/referral-rewards";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const PUBLIC_TAG = "public-data";

/** Call after any admin change (testimonial, story, listing, announcement…)
 * so the homepage numbers and lists update immediately, not after the cache
 * window. */
export function refreshPublicData() {
  revalidateTag(PUBLIC_TAG, { expire: 0 });
}

export const getHomepageOpportunitiesCached = unstable_cache(
  (limit: number) => getHomepageOpportunities(limit),
  ["home-opportunities-v2"],
  { revalidate: 10 * MINUTE, tags: [PUBLIC_TAG] },
);
export const getFreePickOpportunityCached = unstable_cache(() => getFreePickOpportunity(), ["free-pick-v2"], {
  revalidate: 10 * MINUTE,
  tags: [PUBLIC_TAG],
});
export const getActiveAnnouncementCached = unstable_cache(() => getActiveAnnouncement(), ["announcement-v1"], {
  revalidate: 10 * MINUTE,
  tags: [PUBLIC_TAG],
});
export const getSiteStatsCached = unstable_cache(() => getSiteStats(), ["site-stats-v1"], { revalidate: HOUR, tags: [PUBLIC_TAG] });
export const getCompaniesWithPublishedCountsCached = unstable_cache(
  () => getCompaniesWithPublishedCounts(),
  ["companies-counts-v2"],
  { revalidate: 10 * MINUTE, tags: [PUBLIC_TAG] },
);
export const getPublishedTestimonialsCached = unstable_cache(() => getPublishedTestimonials(), ["testimonials-v1"], {
  revalidate: HOUR,
  tags: [PUBLIC_TAG],
});
export const getFeaturedInternsCached = unstable_cache(() => getFeaturedInterns(), ["featured-interns-v1"], {
  revalidate: HOUR,
  tags: [PUBLIC_TAG],
});
