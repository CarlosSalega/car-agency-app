import { beforeEach, describe, expect, it, vi } from "vitest";

const { brandMocks, cacheKeys } = vi.hoisted(() => ({
  brandMocks: {
    findMany: vi.fn(),
  },
  cacheKeys: [] as string[][],
}));

vi.mock("next/cache", () => ({
  unstable_cache: (
    callback: (...args: unknown[]) => unknown,
    key: string[],
  ) => {
    cacheKeys.push(key);
    return callback;
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: { brand: brandMocks },
}));

import { getBrandsWithModels } from "@/lib/queries/brands";

/**
 * The catalog's facet list (`/{tenant}/catalogo`).
 *
 * `Brand` carries a `tenantId` since T1 and `Brand.name` is unique per tenant,
 * so this is a public read of one dealership's rows. Unscoped, dealership A's
 * filter bar offered dealership B's brands — data one dealership never published
 * on the other's site, and a filter that always came back empty.
 */
const TENANT = "autos-a";

function lastCacheKey(): string[] {
  const key = cacheKeys.at(-1);
  if (!key) throw new Error("unstable_cache was not called");
  return key;
}

describe("getBrandsWithModels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cacheKeys.length = 0;
    brandMocks.findMany.mockResolvedValue([]);
  });

  it("reads only the brands of the dealership whose site is served", async () => {
    await getBrandsWithModels(TENANT);

    expect(brandMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenant: { slug: TENANT } },
      }),
    );
  });

  it("keys the brands cache per dealership", async () => {
    await getBrandsWithModels("autos-a");
    const first = lastCacheKey();

    await getBrandsWithModels("autos-b");

    expect(first).toContain("autos-a");
    expect(lastCacheKey()).toContain("autos-b");
    expect(lastCacheKey()).not.toEqual(first);
  });

  it("keeps the alphabetical order of brands and their models", async () => {
    await getBrandsWithModels(TENANT);

    expect(brandMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { name: "asc" },
        include: { models: { orderBy: { name: "asc" } } },
      }),
    );
  });
});
