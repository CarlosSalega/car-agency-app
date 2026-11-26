import { beforeEach, describe, expect, it, vi } from "vitest";

const { carMocks, logMocks, visitMocks, cacheKeys } = vi.hoisted(() => ({
  carMocks: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
  },
  logMocks: {
    findMany: vi.fn(),
  },
  visitMocks: {
    count: vi.fn(),
  },
  /**
   * The key of every `unstable_cache` call, captured as it is built.
   *
   * The tenant belongs in the key, not only in the `where`: without it the
   * second dealership's request reads the first one's cached rows, and the
   * `where` assertion below would still pass because the query never runs.
   */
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
  prisma: {
    car: carMocks,
    log: logMocks,
    visit: visitMocks,
  },
}));

import {
  buildWhere,
  getAdminCarForEdit,
  getAdminCarStats,
  getAdminCarsCount,
  getAdminCarsList,
  getPublicCarBySlug,
  getPublicCarSlugs,
  getPublicCarsCount,
  getPublicCarsList,
  getPublicLatestCars,
} from "@/lib/queries/cars";

const publicWhere = {
  status: { in: ["AVAILABLE", "BY_APPOINTMENT"] },
  deletedAt: null,
};

/**
 * The dealership whose site is being served. Every public read carries it since
 * the public URLs became `/{tenant}/…` (S3): `Car.slug` and `Brand.name` are
 * unique per tenant, so an unfiltered read mixes two dealerships' inventory.
 */
const TENANT = "autos-a";

function lastCacheKey(): string[] {
  const key = cacheKeys.at(-1);
  if (!key) throw new Error("unstable_cache was not called");
  return key;
}

/**
 * A relation request as Prisma receives it: `true` means "every column",
 * `{ select: { ... } }` is an explicit field selection.
 */
type RelationRequest = true | { select: Record<string, boolean> };

/** A stored `User` row, password hash included, as it exists in the database. */
const storedUserRow: Record<string, unknown> = {
  id: "user-1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  emailVerified: null,
  image: null,
  role: "ADMIN",
  isActive: true,
  hashedPassword: "$2b$10$fictionalhashfictionalhashfictionalhas",
  createdAt: new Date("2024-01-01T00:00:00.000Z"),
  updatedAt: new Date("2024-01-02T00:00:00.000Z"),
};

/**
 * Simulates Prisma's projection: the stored row filtered by the requested
 * `select`, where `true` yields every column. Asserting on the resulting
 * payload is the only way to catch a blanket `user: true`, because a
 * blanket request never mentions `hashedPassword` in the query arguments.
 */
function projectRelation(
  row: Record<string, unknown>,
  request: RelationRequest,
): Record<string, unknown> {
  if (request === true) return { ...row };
  return Object.fromEntries(
    Object.entries(row).filter(([field]) => request.select[field] === true),
  );
}

function lastCarFindManyArgs(): { include?: { user?: RelationRequest } } {
  const call = carMocks.findMany.mock.calls.at(-1)?.[0] as
    | { include?: { user?: RelationRequest } }
    | undefined;
  if (!call) {
    throw new Error("prisma.car.findMany was not called");
  }
  return call;
}

describe("buildWhere", () => {
  it("always includes the public visibility predicate", () => {
    expect(buildWhere({})).toEqual(publicWhere);
  });

  it("combines filters with the public visibility predicate", () => {
    expect(
      buildWhere({
        brandId: "brand-1",
        modelId: "model-1",
        type: "SEDAN",
        fuelType: "GASOLINE",
        transmission: "AUTOMATIC",
        minYear: 2020,
        maxYear: 2024,
        minPrice: 10_000,
        maxPrice: 20_000,
        search: "sport",
      }),
    ).toEqual({
      ...publicWhere,
      brandId: "brand-1",
      modelId: "model-1",
      type: "SEDAN",
      fuelType: "GASOLINE",
      transmission: "AUTOMATIC",
      year: { gte: 2020, lte: 2024 },
      price: { gte: 10_000, lte: 20_000 },
      OR: [
        { title: { contains: "sport", mode: "insensitive" } },
        { description: { contains: "sport", mode: "insensitive" } },
        { brand: { name: { contains: "sport", mode: "insensitive" } } },
        { model: { name: { contains: "sport", mode: "insensitive" } } },
      ],
    });
  });
});

describe("public car queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cacheKeys.length = 0;
  });

  it("queries a public car by slug inside the dealership its URL names", async () => {
    carMocks.findFirst.mockResolvedValue({ slug: "car-1" });

    await getPublicCarBySlug("car-1", TENANT);

    // `Car.slug` is unique per tenant, so the public URL `/{tenant}/autos/{car}`
    // has to resolve both halves in one query.
    expect(carMocks.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: "car-1", ...publicWhere, tenant: { slug: TENANT } },
      }),
    );
  });

  it("keys the car-detail cache per dealership", async () => {
    carMocks.findFirst.mockResolvedValue({ slug: "car-1" });

    await getPublicCarBySlug("car-1", "autos-a");
    const first = lastCacheKey();

    await getPublicCarBySlug("car-1", "autos-b");

    expect(first).toContain("autos-a");
    expect(lastCacheKey()).not.toEqual(first);
  });

  it("scopes the public car list to the dealership whose site is served", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getPublicCarsList(TENANT, { brandId: "brand-1" }, 0, 12);

    expect(carMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ...publicWhere, brandId: "brand-1", tenant: { slug: TENANT } },
        skip: 0,
        take: 12,
      }),
    );
  });

  it("keys the car list cache per dealership", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getPublicCarsList("autos-a", {}, 0, 12);
    const first = lastCacheKey();

    await getPublicCarsList("autos-b", {}, 0, 12);

    expect(first).toEqual(expect.arrayContaining(["autos-a", "cars-list"]));
    expect(lastCacheKey()).not.toEqual(first);
    expect(lastCacheKey()).toContain("autos-b");
  });

  it("scopes the public car count to the dealership", async () => {
    carMocks.count.mockResolvedValue(7);

    await getPublicCarsCount(TENANT, {});

    expect(carMocks.count).toHaveBeenCalledWith({
      where: { ...publicWhere, tenant: { slug: TENANT } },
    });
  });

  it("keys the car count cache per dealership", async () => {
    carMocks.count.mockResolvedValue(0);

    await getPublicCarsCount("autos-a", {});
    const first = lastCacheKey();

    await getPublicCarsCount("autos-b", {});

    expect(first).toEqual(expect.arrayContaining(["autos-a", "cars-count"]));
    expect(lastCacheKey()).not.toEqual(first);
  });

  it("scopes the latest cars to the dealership", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getPublicLatestCars(TENANT, 4);

    expect(carMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ...publicWhere, tenant: { slug: TENANT } },
        take: 4,
      }),
    );
  });

  it("keys the latest-cars cache per dealership", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getPublicLatestCars("autos-a", 9);
    const first = lastCacheKey();

    await getPublicLatestCars("autos-b", 9);

    expect(first).toEqual(expect.arrayContaining(["autos-a", "latest-cars"]));
    expect(lastCacheKey()).not.toEqual(first);
  });

  it("queries public car slugs across dealerships, for the sitemap", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getPublicCarSlugs();

    expect(carMocks.findMany).toHaveBeenCalledWith({
      // The one public read that is deliberately not scoped: the sitemap lists
      // every dealership's cars, and carries each car's tenant so the URL can be
      // built as `/{tenant}/autos/{slug}`.
      where: publicWhere,
      // `updatedAt` is each car's sitemap `lastModified`. A single shared
      // timestamp for every URL is what teaches a crawler to ignore the field.
      //
      // `tenant.slug` travels with the car because its public URL is
      // `/{tenant}/autos/{slug}` (S3) and the slug alone is not unique.
      select: {
        slug: true,
        updatedAt: true,
        tenant: { select: { slug: true } },
      },
    });
  });
});

describe("admin car queries", () => {
  /**
   * Two scopes, because the panel has two (T6): a dealership's staff see their
   * own rows, platform staff see every dealership's. The filter is asserted, not
   * assumed — an unscoped admin query is the defect this slice exists to close.
   */
  const dealership = { kind: "tenant", tenantId: "tenant-1" } as const;
  const platform = { kind: "platform" } as const;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("queries the admin car list with pagination and relations", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getAdminCarsList(dealership, 12, 12);

    expect(carMocks.findMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1", deletedAt: null },
      include: {
        brand: true,
        model: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: 12,
      take: 12,
    });
  });

  it("applies no tenant filter for platform staff", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getAdminCarsList(platform, 0, 12);

    expect(carMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null } }),
    );
  });

  it("does not request the full user record in the admin car list", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getAdminCarsList(dealership, 0, 12);

    const request = lastCarFindManyArgs().include?.user;
    expect(request).toBeDefined();
    expect(request).not.toBe(true);
    expect(request).toHaveProperty("select");

    const selected = (request as { select: object }).select;
    expect(Object.keys(selected)).not.toHaveLength(0);
  });

  it("projects no hashedPassword into the admin car list payload", async () => {
    carMocks.findMany.mockResolvedValue([]);

    await getAdminCarsList(dealership, 0, 12);

    const request = lastCarFindManyArgs().include?.user as RelationRequest;
    const payload = projectRelation(storedUserRow, request);

    expect(payload).toEqual({
      id: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      role: "ADMIN",
    });
    expect(Object.keys(payload)).not.toContain("hashedPassword");
  });

  it("counts non-deleted admin cars inside the caller's dealership", async () => {
    carMocks.count.mockResolvedValue(7);

    await expect(getAdminCarsCount(dealership)).resolves.toBe(7);

    expect(carMocks.count).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1", deletedAt: null },
    });
  });

  it("scopes the admin edit query to the caller's dealership", async () => {
    const car = { id: "car-1" };
    carMocks.findFirst.mockResolvedValue(car);

    await expect(getAdminCarForEdit(dealership, "car-1")).resolves.toBe(car);

    expect(carMocks.findFirst).toHaveBeenCalledWith({
      where: { id: "car-1", tenantId: "tenant-1" },
      include: {
        brand: true,
        model: true,
      },
    });
  });

  it("lets platform staff open any dealership's car", async () => {
    carMocks.findFirst.mockResolvedValue({ id: "car-1" });

    await getAdminCarForEdit(platform, "car-1");

    expect(carMocks.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "car-1" } }),
    );
  });

  it("does not include the seller relation in the admin edit query", async () => {
    carMocks.findFirst.mockResolvedValue({ id: "car-1" });

    await getAdminCarForEdit(dealership, "car-1");

    const call = carMocks.findFirst.mock.calls.at(-1)?.[0] as
      | { include?: Record<string, unknown> }
      | undefined;
    if (!call) {
      throw new Error("prisma.car.findFirst was not called");
    }

    expect(call.include).toBeDefined();
    expect(Object.keys(call.include as object)).not.toContain("seller");
    expect(Object.keys(call.include as object).sort()).toEqual([
      "brand",
      "model",
    ]);
  });

  it("returns the existing admin dashboard counts", async () => {
    carMocks.count
      .mockResolvedValueOnce(30)
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(7)
      .mockResolvedValueOnce(8);
    visitMocks.count.mockResolvedValue(100);

    await expect(getAdminCarStats(dealership)).resolves.toEqual({
      totalCars: 30,
      availableCars: 10,
      byAppointmentCars: 5,
      reservedCars: 7,
      soldCars: 8,
      totalVisits: 100,
    });

    const inScope = { tenantId: "tenant-1" };

    expect(carMocks.count).toHaveBeenNthCalledWith(1, {
      where: { ...inScope, deletedAt: null },
    });
    expect(carMocks.count).toHaveBeenNthCalledWith(2, {
      where: { ...inScope, status: "AVAILABLE", deletedAt: null },
    });
    expect(carMocks.count).toHaveBeenNthCalledWith(3, {
      where: { ...inScope, status: "BY_APPOINTMENT", deletedAt: null },
    });
    expect(carMocks.count).toHaveBeenNthCalledWith(4, {
      where: { ...inScope, status: "RESERVED", deletedAt: null },
    });
    expect(carMocks.count).toHaveBeenNthCalledWith(5, {
      where: { ...inScope, status: "SOLD", deletedAt: null },
    });
    // `Visit` carries its own `tenantId` (T1), so traffic never has to be counted
    // through the car.
    expect(visitMocks.count).toHaveBeenCalledWith({ where: inScope });
  });

  it("counts every dealership's visits for platform staff", async () => {
    carMocks.count.mockResolvedValue(0);
    visitMocks.count.mockResolvedValue(0);

    await getAdminCarStats(platform);

    expect(visitMocks.count).toHaveBeenCalledWith({ where: {} });
  });

  it("performs no log query in the admin dashboard stats", async () => {
    carMocks.count.mockResolvedValue(0);
    visitMocks.count.mockResolvedValue(0);

    await getAdminCarStats(dealership);

    expect(logMocks.findMany).not.toHaveBeenCalled();
  });

  it("returns no recentLogs key in the admin dashboard stats", async () => {
    carMocks.count.mockResolvedValue(0);
    visitMocks.count.mockResolvedValue(0);

    const stats = await getAdminCarStats(dealership);

    expect(Object.keys(stats)).not.toContain("recentLogs");
  });
});
