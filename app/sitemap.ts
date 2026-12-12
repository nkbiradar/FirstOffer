import type { MetadataRoute } from "next";
import { getAllPublishedOpportunityIds } from "@/lib/data/opportunities";
import { getSiteUrl } from "@/lib/site-url";
import { CITY_PAGES } from "@/lib/seo/cities";
import { KEYWORD_PAGES } from "@/lib/seo/keyword-pages";
import { isIndexable, liveCount } from "@/lib/seo/thin-content";
import { GUIDES } from "@/lib/guides";
import { getIndexableCompaniesCached } from "@/lib/data/company-pages";

// Built on request, not at deploy time: the data it reads is already cached
// (lib/data/opportunities.ts), and prerendering it would need the database
// during `next build`.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/fresher-jobs`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/tech-jobs`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/off-campus-jobs`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/opportunities`,
      lastModified: new Date(),
      changeFrequency: "hourly",
      priority: 0.8,
    },
    {
      // The paywall/marketing page itself is fine to index — it's the
      // individual internal opportunity detail pages (noindex'd in
      // app/opportunities/[id]/page.tsx) and getAllPublishedOpportunityIds
      // (which excludes is_internal rows) that keep the actual internal
      // openings out of search results.
      url: `${siteUrl}/internal-openings`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/companies`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/career-kit`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/resume-match`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${siteUrl}/about`,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${siteUrl}/terms`,
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${siteUrl}/privacy`,
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${siteUrl}/refund-policy`,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];

  const opportunities = await getAllPublishedOpportunityIds();
  const opportunityRoutes: MetadataRoute.Sitemap = opportunities.map((opportunity) => ({
    url: `${siteUrl}/opportunities/${opportunity.id}`,
    lastModified: opportunity.updated_at,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  // Only landing pages that are actually indexable (enough live jobs, not a
  // duplicate) go in the sitemap — see lib/seo/thin-content.ts.
  const [cityCounts, keywordCounts] = await Promise.all([
    Promise.all(CITY_PAGES.map((c) => (c.canonicalPath ? 0 : liveCount(c.remote ? { workMode: "remote" } : { locations: c.terms })))),
    Promise.all(KEYWORD_PAGES.map((p) => (p.canonicalPath ? 0 : liveCount(p.filter)))),
  ]);

  const cityRoutes: MetadataRoute.Sitemap = CITY_PAGES.filter((c, i) => isIndexable(cityCounts[i], c.canonicalPath)).map((city) => ({
    url: `${siteUrl}/fresher-jobs/${city.slug}`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 0.8,
  }));

  const keywordRoutes: MetadataRoute.Sitemap = KEYWORD_PAGES.filter((p, i) => isIndexable(keywordCounts[i], p.canonicalPath)).map((page) => ({
    url: `${siteUrl}/jobs/${page.slug}`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 0.85,
  }));

  // Evergreen career guides (lib/guides.ts).
  const guideRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/guides`, changeFrequency: "weekly", priority: 0.8 },
    ...GUIDES.map((g) => ({
      url: `${siteUrl}/guides/${g.slug}`,
      lastModified: new Date(`${g.updated}T00:00:00`),
      changeFrequency: "monthly" as const,
      priority: 0.75,
    })),
  ];

  // Company landing pages with enough posting history (lib/data/company-pages.ts).
  const companies = await getIndexableCompaniesCached();
  const companyRoutes: MetadataRoute.Sitemap = companies.map((c) => ({
    url: `${siteUrl}/companies/${c.slug}`,
    lastModified: c.lastPublished ? new Date(c.lastPublished) : new Date(),
    changeFrequency: "daily",
    priority: 0.75,
  }));

  return [...staticRoutes, ...guideRoutes, ...keywordRoutes, ...cityRoutes, ...companyRoutes, ...opportunityRoutes];
}
