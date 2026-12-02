import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      // Heavy SEO-tool and bulk-scraper crawlers: they bring no visitors but
      // hit hundreds of dynamic pages, each a billed Vercel function run.
      // Search engines (Google, Bing) and AI search bots stay allowed.
      {
        userAgent: [
          "AhrefsBot",
          "SemrushBot",
          "MJ12bot",
          "DotBot",
          "DataForSeoBot",
          "BLEXBot",
          "PetalBot",
          "Bytespider",
          "CCBot",
          "meta-externalagent",
          "ImagesiftBot",
          "SeekportBot",
        ],
        disallow: "/",
      },
      {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/admin/*",
        "/api",
        "/api/*",
        "/dashboard",
        "/dashboard/*",
        "/login",
        "/auth",
        "/auth/*",
        // Endless search/filter combinations of the listing pages: their
        // canonical is the clean URL, so crawling every variant only wastes
        // Google's crawl budget (and our database quota). Clean landing pages
        // like /jobs/* and /fresher-jobs/* stay fully crawlable.
        "/opportunities?*",
        "/companies?*",
        "/*?q=*",
        "/*&q=*",
      ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
