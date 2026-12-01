import type { MetadataRoute } from "next";

import { resolveSiteUrl } from "@/site/deployment";

/**
 * Crawling rules for the whole domain.
 *
 * It reads the deployment origin directly instead of the build-time client
 * identity: since S7 the domain serves the product and every dealership, so the
 * sitemap URL is the deployment's, not a client's. `/admin/` and `/api/` are
 * private everywhere.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/api/"],
      },
    ],
    sitemap: `${resolveSiteUrl()}/sitemap.xml`,
  };
}
