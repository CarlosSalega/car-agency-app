// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The dealership's catalog at `/{slug}/catalogo` (S3/S5).
 *
 * Every read on this page describes one dealership: the cars, the count that
 * feeds the pagination and the brands in the filter bar. An unscoped list here
 * mixes two dealerships' inventory under one URL, which is the defect T7 closes.
 */

const state = vi.hoisted(() => ({
  getPublicCarsList: vi.fn(async () => []),
  getPublicCarsCount: vi.fn(async () => 0),
  getBrandsWithModels: vi.fn(async () => []),
  getSession: vi.fn(async () => null),
  getTenantSite: vi.fn(),
}));

vi.mock("@/lib/queries/cars", () => ({
  getPublicCarsList: state.getPublicCarsList,
  getPublicCarsCount: state.getPublicCarsCount,
}));
vi.mock("@/lib/queries/brands", () => ({
  getBrandsWithModels: state.getBrandsWithModels,
}));
vi.mock("@/lib/auth", () => ({ getSession: state.getSession }));
vi.mock("@/lib/tenants/public-tenant", () => ({
  getTenantSite: state.getTenantSite,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/autos-sur/catalogo",
  notFound: () => {
    throw new Error("notFound");
  },
}));

import TenantCatalogoPage from "../catalogo/page";
import { tenantSite } from "@/lib/tenants/tenant-site";
import type { Tenant } from "@generated/prisma/client";

const TENANT = "autos-sur";

const site = tenantSite({
  id: "tenant-1",
  slug: TENANT,
  name: "Autos del Sur",
  status: "ACTIVE",
  phone: "+5491123456789",
  whatsappPhone: null,
  email: null,
  addressStreet: "San Martín 100",
  addressCity: "Santa Fe",
  description: null,
  logoPath: null,
  brand: null,
  brandForeground: null,
  hours: null,
  geoLat: null,
  geoLng: null,
  mapsUrl: null,
  instagramUrl: null,
  reviewUrl: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
} as unknown as Tenant);

async function renderCatalog(query: Record<string, string> = {}) {
  const ui = await TenantCatalogoPage({
    params: Promise.resolve({ tenant: TENANT }),
    searchParams: Promise.resolve(query),
  });
  return render(ui);
}

describe("the dealership catalog at /{slug}/catalogo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.getTenantSite.mockResolvedValue(site);
  });

  it("reads the inventory of the dealership the URL names", async () => {
    await renderCatalog();

    expect(state.getPublicCarsList).toHaveBeenCalledWith(
      TENANT,
      expect.any(Object),
      0,
      12,
    );
    expect(state.getPublicCarsCount).toHaveBeenCalledWith(
      TENANT,
      expect.any(Object),
    );
  });

  it("passes the visitor's filters down with the dealership", async () => {
    await renderCatalog({ brand: "brand-1", type: "SUV" });

    expect(state.getPublicCarsList).toHaveBeenCalledWith(
      TENANT,
      expect.objectContaining({ brandId: "brand-1", type: "SUV" }),
      0,
      12,
    );
    expect(state.getPublicCarsCount).toHaveBeenCalledWith(
      TENANT,
      expect.objectContaining({ brandId: "brand-1", type: "SUV" }),
    );
  });

  it("fills the filter bar with the dealership's own brands", async () => {
    await renderCatalog();

    expect(state.getBrandsWithModels).toHaveBeenCalledWith(TENANT);
  });
});
