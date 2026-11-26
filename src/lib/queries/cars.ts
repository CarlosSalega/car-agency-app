import { unstable_cache } from "next/cache";
import type {
  CarType,
  FuelType,
  Prisma,
  Transmission,
} from "@generated/prisma/client";
import { prisma } from "@/lib/db";
import { prismaSafe } from "@/lib/prisma-safe";
import { stableStringify, CACHE_REVALIDATE, CACHE_TAGS } from "@/lib/cache";
import { tenantWhere, type TenantScope } from "@/lib/tenants/context";

export type CarListFilters = {
  brandId?: string;
  modelId?: string;
  type?: string;
  fuelType?: string;
  transmission?: string;
  minYear?: number;
  maxYear?: number;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  /** Display order. Absent means newest first, which is the catalog's default. */
  sort?: string;
};

/**
 * The order the visitor picked, mapped to Prisma.
 *
 * An unknown value falls back to newest first instead of throwing: a hand-typed
 * `?sort=loquesea` is a URL, not an error page. Every tie breaks by newest, so the
 * list is stable across requests (and the cache key already includes `sort`).
 */
function buildOrderBy(sort?: string): Prisma.CarOrderByWithRelationInput[] {
  switch (sort) {
    case "precio-asc":
      return [{ price: "asc" }, { createdAt: "desc" }];
    case "precio-desc":
      return [{ price: "desc" }, { createdAt: "desc" }];
    case "km-asc":
      return [{ kilometers: "asc" }, { createdAt: "desc" }];
    default:
      return [{ createdAt: "desc" }];
  }
}

export function buildWhere(filters: CarListFilters): Prisma.CarWhereInput {
  const where: Prisma.CarWhereInput = {
    status: { in: ["AVAILABLE", "BY_APPOINTMENT"] },
    deletedAt: null,
  };

  if (filters.brandId) where.brandId = filters.brandId;
  if (filters.modelId) where.modelId = filters.modelId;
  if (filters.type) where.type = filters.type as CarType;
  if (filters.fuelType) where.fuelType = filters.fuelType as FuelType;
  if (filters.transmission)
    where.transmission = filters.transmission as Transmission;
  if (filters.minYear != null || filters.maxYear != null) {
    where.year = {};
    if (filters.minYear != null) where.year.gte = filters.minYear;
    if (filters.maxYear != null) where.year.lte = filters.maxYear;
  }
  if (filters.minPrice != null || filters.maxPrice != null) {
    where.price = {};
    if (filters.minPrice != null) where.price.gte = filters.minPrice;
    if (filters.maxPrice != null) where.price.lte = filters.maxPrice;
  }
  if (filters.search) {
    where.OR = [
      { title: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
      { brand: { name: { contains: filters.search, mode: "insensitive" } } },
      { model: { name: { contains: filters.search, mode: "insensitive" } } },
    ];
  }

  return where;
}

/**
 * `buildWhere` plus the dealership whose public site is being served.
 *
 * Every public read goes through this, and the two halves are not optional:
 * since S3 a dealership's site lives under `/{slug}`, and `Car.slug` is only
 * unique per tenant, so a list without the tenant mixes two dealerships'
 * inventory under one URL — and so does a cache without it, one layer earlier.
 */
export function buildPublicWhere(
  tenantSlug: string,
  filters: CarListFilters = {},
): Prisma.CarWhereInput {
  return { ...buildWhere(filters), tenant: { slug: tenantSlug } };
}

export async function getPublicCarsList(
  tenantSlug: string,
  filters: CarListFilters,
  skip: number,
  take: number,
) {
  const filtersKey = stableStringify(filters);

  return unstable_cache(
    async (tenant: string, f: CarListFilters, s: number, t: number) =>
      prismaSafe(() =>
        prisma.car.findMany({
          where: buildPublicWhere(tenant, f),
          include: { brand: true, model: true },
          orderBy: buildOrderBy(f.sort),
          skip: s,
          take: t,
        }),
      ),
    // The tenant belongs in the key: without it the second dealership reads the
    // first one's cached page, and the `where` above never runs.
    [
      CACHE_TAGS.CARS,
      "cars-list",
      tenantSlug,
      filtersKey,
      String(skip),
      String(take),
    ],
    {
      tags: [CACHE_TAGS.CARS],
      revalidate: CACHE_REVALIDATE.CARS_LIST,
    },
  )(tenantSlug, filters, skip, take);
}

export async function getPublicCarsCount(
  tenantSlug: string,
  filters: CarListFilters,
) {
  const filtersKey = stableStringify(filters);

  return unstable_cache(
    async (tenant: string, f: CarListFilters) =>
      prismaSafe(() =>
        prisma.car.count({ where: buildPublicWhere(tenant, f) }),
      ),
    [CACHE_TAGS.CARS, "cars-count", tenantSlug, filtersKey],
    {
      tags: [CACHE_TAGS.CARS],
      revalidate: CACHE_REVALIDATE.CARS_LIST,
    },
  )(tenantSlug, filters);
}

/**
 * One published car, inside the dealership whose URL names it.
 *
 * The scope is required since T7: `Car.slug` is unique per tenant, so
 * `/{slug}/autos/{car}` resolved without it could serve a different
 * dealership's unit under the same path. The public page passes the URL
 * segment; the admin never reads a car through this query (it has its own
 * `getAdminCarForEdit`, scoped by `TenantScope`).
 */
export async function getPublicCarBySlug(slug: string, tenantSlug: string) {
  return unstable_cache(
    async (s: string, tenant: string) =>
      prismaSafe(() =>
        prisma.car.findFirst({
          where: { slug: s, ...buildPublicWhere(tenant) },
          include: {
            brand: true,
            model: true,
            seller: true,
          },
        }),
      ),
    // The tenant belongs in the key: without it the second dealership would read
    // the first one's cached car.
    [CACHE_TAGS.CARS, "car-by-slug", tenantSlug, slug],
    { tags: [CACHE_TAGS.CARS], revalidate: CACHE_REVALIDATE.CAR_DETAIL },
  )(slug, tenantSlug);
}

/**
 * Every published car, with the slug of the dealership it belongs to.
 *
 * The one public read that is deliberately NOT scoped to a single dealership:
 * the sitemap lists every dealership's inventory, and `generateStaticParams`
 * needs both halves of every car's URL. The tenant travels with the car because
 * `Car.slug` is only unique per tenant, so `/{tenant}/autos/{slug}` is the only
 * correct URL for each row.
 */
export async function getPublicCarSlugs() {
  return unstable_cache(
    async () =>
      prismaSafe(() =>
        prisma.car.findMany({
          where: {
            status: { in: ["AVAILABLE", "BY_APPOINTMENT"] },
            deletedAt: null,
          },
          // `updatedAt` feeds the sitemap: one shared `new Date()` for every URL
          // tells Google "everything changed now" on every build, which is how a
          // sitemap teaches a crawler to ignore its lastModified.
          select: {
            slug: true,
            updatedAt: true,
            tenant: { select: { slug: true } },
          },
        }),
      ),
    [CACHE_TAGS.CARS, "car-slugs"],
    { tags: [CACHE_TAGS.CARS], revalidate: CACHE_REVALIDATE.CAR_DETAIL },
  )();
}

export async function getPublicLatestCars(tenantSlug: string, take: number) {
  return unstable_cache(
    async (tenant: string, t: number) =>
      prismaSafe(() =>
        prisma.car.findMany({
          where: buildPublicWhere(tenant),
          include: { brand: true, model: true },
          orderBy: { createdAt: "desc" },
          take: t,
        }),
      ),
    [CACHE_TAGS.CARS, "latest-cars", tenantSlug, String(take)],
    { tags: [CACHE_TAGS.CARS], revalidate: CACHE_REVALIDATE.CARS_LIST },
  )(tenantSlug, take);
}

/**
 * The single source of truth for the admin car listing. The query below spreads
 * this object, and `CarListItem` in `src/types/cars.ts` is derived from it with
 * `CarGetPayload<typeof adminCarsListArgs>`, so the type cannot drift away from
 * the query that actually runs.
 */
export const adminCarsListArgs = {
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
} satisfies Prisma.CarDefaultArgs;

/**
 * The panel's listing, inside one dealership (T6).
 *
 * The scope is a parameter instead of a module-level read: these queries are
 * called from server components that already resolved the caller, so the filter
 * is one spread and there is no second place where "who is asking" is decided.
 * Platform staff pass their platform scope and see every dealership, unchanged.
 */
export async function getAdminCarsList(
  scope: TenantScope,
  skip: number,
  take: number,
) {
  return prisma.car.findMany({
    where: { ...tenantWhere(scope), deletedAt: null },
    orderBy: { createdAt: "desc" },
    skip,
    take,
    ...adminCarsListArgs,
  });
}

export async function getAdminCarsCount(scope: TenantScope) {
  return prisma.car.count({
    where: { ...tenantWhere(scope), deletedAt: null },
  });
}

/**
 * The single source of truth for the admin car edit form. `seller` is
 * deliberately absent: nothing reads it, and the form is a client component, so
 * including it would serialize seller PII to the browser.
 */
export const adminCarForEditArgs = {
  include: {
    brand: true,
    model: true,
  },
} satisfies Prisma.CarDefaultArgs;

/**
 * One car for the edit form, scoped: another dealership's id is `null`, which
 * the page turns into the same redirect a missing car gets.
 */
export async function getAdminCarForEdit(scope: TenantScope, id: string) {
  return prisma.car.findFirst({
    where: { id, ...tenantWhere(scope) },
    ...adminCarForEditArgs,
  });
}

/**
 * The dashboard's counters, inside one dealership.
 *
 * `Visit` carries a redundant `tenantId` (T1) exactly so traffic never has to be
 * counted through the car, so the visit total is filtered by it too.
 */
export async function getAdminCarStats(scope: TenantScope) {
  const inScope = tenantWhere(scope);

  const [
    totalCars,
    availableCars,
    byAppointmentCars,
    reservedCars,
    soldCars,
    totalVisits,
  ] = await Promise.all([
    prisma.car.count({ where: { ...inScope, deletedAt: null } }),
    prisma.car.count({
      where: { ...inScope, status: "AVAILABLE", deletedAt: null },
    }),
    prisma.car.count({
      where: { ...inScope, status: "BY_APPOINTMENT", deletedAt: null },
    }),
    prisma.car.count({
      where: { ...inScope, status: "RESERVED", deletedAt: null },
    }),
    prisma.car.count({
      where: { ...inScope, status: "SOLD", deletedAt: null },
    }),
    prisma.visit.count({ where: inScope }),
  ]);

  return {
    totalCars,
    availableCars,
    byAppointmentCars,
    reservedCars,
    soldCars,
    totalVisits,
  };
}

export const getCarsList = getPublicCarsList;
export const getCarsCount = getPublicCarsCount;
export const getCarBySlug = getPublicCarBySlug;
export const getCarSlugs = getPublicCarSlugs;
export const getLatestCars = getPublicLatestCars;
