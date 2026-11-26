import { unstable_cache } from "next/cache";

import { prisma } from "@/lib/db";
import { CACHE_REVALIDATE, CACHE_TAGS } from "@/lib/cache";
import { prismaSafe } from "@/lib/prisma-safe";

/**
 * The brands (and their models) of one dealership, for the catalog's filter bar.
 *
 * `Brand` carries a `tenantId` since T1 and `Brand.name` is unique per tenant, so
 * this is a read of one dealership's rows like any other public query. Unscoped,
 * `/{slug}/catalogo` offered the neighbour's brands in its facets — inventory one
 * dealership never published on the other's site, and a filter that always came
 * back empty.
 *
 * The tenant is in the cache key for the same reason it is in the `where`.
 */
export async function getBrandsWithModels(tenantSlug: string) {
  return unstable_cache(
    async (tenant: string) =>
      prismaSafe(() =>
        prisma.brand.findMany({
          where: { tenant: { slug: tenant } },
          orderBy: { name: "asc" },
          include: {
            models: {
              orderBy: { name: "asc" },
            },
          },
        }),
      ),
    [CACHE_TAGS.BRANDS, "brands-with-models", tenantSlug],
    { tags: [CACHE_TAGS.BRANDS], revalidate: CACHE_REVALIDATE.STATIC_DATA },
  )(tenantSlug);
}
