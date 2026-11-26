import type { MetadataRoute } from "next";

import { getPublicCarSlugs } from "@/lib/queries/cars";
import { getPublicTenantSlugs } from "@/lib/tenants/public-tenant";
import { resolveSiteUrl } from "@/site/deployment";

/**
 * The product's sitemap, and every dealership's pages inside it.
 *
 * Since S7 the domain root is the platform's landing and each dealership lives
 * under `/{slug}`, so the product owns one URL and adds two per active tenant
 * plus one per published car. The prefix is the tenant's slug — the same value
 * the router resolves — and a car's URL is built from its own tenant, which is
 * why the slug query carries it.
 *
 * A deployment with no database returns the product's own entry instead of
 * failing the build.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = resolveSiteUrl();
  const lastModified = new Date();

  const [tenants, cars] = await Promise.all([
    getPublicTenantSlugs(),
    getPublicCarSlugs(),
  ]);

  const productRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified, changeFrequency: "daily", priority: 1 },
  ];

  const tenantRoutes: MetadataRoute.Sitemap = tenants.flatMap((slug) => [
    {
      url: `${base}/${slug}`,
      lastModified,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${base}/${slug}/catalogo`,
      lastModified,
      changeFrequency: "daily",
      priority: 0.9,
    },
  ]);

  const carRoutes: MetadataRoute.Sitemap = cars.map((car) => ({
    url: `${base}/${car.tenant.slug}/autos/${car.slug}`,
    // Each car's own timestamp: one shared `new Date()` for every URL tells
    // Google "everything changed now" on every build, which is how a sitemap
    // teaches a crawler to ignore its lastModified.
    lastModified: car.updatedAt,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...productRoutes, ...tenantRoutes, ...carRoutes];
}
