import type { Tenant } from "@generated/prisma/client";

import { prisma } from "@/lib/db";
import { prismaSafe } from "@/lib/prisma-safe";
import type { SiteDefinition } from "@/site/contract";

import { tenantSite } from "./tenant-site";

/**
 * Resolves a dealership from the public URL segment it is served under (S3).
 *
 * This is the runtime replacement for the seam's build-time identity: the first
 * path segment of a dealership's URL is its slug, and the row it names is the
 * only source of the name, the phone and the address the page shows.
 *
 * Two rules that are not negotiable:
 *
 * 1. **It returns `null`, it never falls back.** Falling back to the only
 *    tenant, or to the demo package, is how dealership B's page ends up showing
 *    dealership A's phone number — the defect the white-label seam existed to
 *    prevent. The caller renders the 404 (`notFound()`).
 * 2. **Only `ACTIVE` tenants are public.** A suspended dealership keeps its rows
 *    and its admin, and its site stops answering.
 */
export async function getPublicTenantBySlug(
  slug: string,
): Promise<Tenant | null> {
  const trimmed = slug.trim();
  if (!trimmed) return null;

  return prismaSafe(() =>
    prisma.tenant.findFirst({ where: { slug: trimmed, status: "ACTIVE" } }),
  );
}

/**
 * The slugs of every dealership with a public site, for the sitemap.
 *
 * Ordered by creation so a sitemap is stable between builds: a sitemap whose
 * entry order changes tells a crawler that something changed when nothing did.
 */
export async function getPublicTenantSlugs(): Promise<string[]> {
  const tenants = await prismaSafe(() =>
    prisma.tenant.findMany({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { slug: true },
    }),
  );

  return tenants.map((tenant) => tenant.slug);
}

/**
 * The composed site of the dealership a public URL segment names, or `null` when
 * no `ACTIVE` tenant has that slug. The caller decides the 404 (`notFound()`);
 * there is no fallback site, on purpose.
 */
export async function getTenantSite(
  slug: string,
): Promise<SiteDefinition | null> {
  const tenant = await getPublicTenantBySlug(slug);
  return tenant ? tenantSite(tenant) : null;
}
