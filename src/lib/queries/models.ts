import { unstable_cache } from "next/cache";

import { prisma } from "@/lib/db";
import { prismaSafe } from "@/lib/prisma-safe";
import { CACHE_REVALIDATE, CACHE_TAGS } from "@/lib/cache";

/**
 * The models of one dealership's brand, for a cascading filter.
 *
 * `Model` carries a `tenantId` since T1 (and is unique per tenant + brand), so it
 * is read inside the dealership whose site is being served, exactly like the
 * brands beside it: the tenant is in the `where` and in the cache key.
 *
 * Nothing calls it today; it stays scoped so the first caller cannot inherit a
 * cross-tenant read.
 */
export async function getModels(tenantSlug: string, brandId?: string | null) {
  return unstable_cache(
    async (tenant: string, id: string | undefined) =>
      prismaSafe(() =>
        prisma.model.findMany({
          where: {
            tenant: { slug: tenant },
            ...(id ? { brandId: id } : {}),
          },
          orderBy: { name: "asc" },
          include: { brand: true },
        }),
      ),
    [CACHE_TAGS.MODELS, "models", tenantSlug, brandId ?? "all"],
    { tags: [CACHE_TAGS.MODELS], revalidate: CACHE_REVALIDATE.STATIC_DATA },
  )(tenantSlug, brandId ?? undefined);
}
