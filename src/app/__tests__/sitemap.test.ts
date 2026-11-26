// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  getPublicTenantSlugs: vi.fn(async () => [] as string[]),
  getPublicCarSlugs: vi.fn(async () => [] as unknown[]),
}));

vi.mock("@/lib/tenants/public-tenant", () => ({
  getPublicTenantSlugs: state.getPublicTenantSlugs,
}));
vi.mock("@/lib/queries/cars", () => ({
  getPublicCarSlugs: state.getPublicCarSlugs,
}));
vi.mock("@/site/deployment", () => ({
  resolveSiteUrl: () => "https://example.com",
}));

import sitemap from "../sitemap";

/**
 * The sitemap is where S3's URL contract becomes public: one product URL, one
 * home and one catalog per active dealership, and every car under its own
 * `/{tenant}/autos/{slug}`.
 *
 * The car half is asserted because it is the one that can silently rot: each car
 * carries the slug of the dealership that published it, not "the" dealership.
 */
describe("the sitemap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.getPublicTenantSlugs.mockResolvedValue([]);
    state.getPublicCarSlugs.mockResolvedValue([]);
  });

  it("lists the product home and each dealership's own pages", async () => {
    state.getPublicTenantSlugs.mockResolvedValue(["autos-a", "autos-b"]);

    const entries = await sitemap();

    expect(entries.map((entry) => entry.url)).toEqual([
      "https://example.com/",
      "https://example.com/autos-a",
      "https://example.com/autos-a/catalogo",
      "https://example.com/autos-b",
      "https://example.com/autos-b/catalogo",
    ]);
  });

  it("builds each car's URL from its own dealership", async () => {
    state.getPublicCarSlugs.mockResolvedValue([
      {
        slug: "peugeot-208",
        updatedAt: new Date("2026-05-01T00:00:00.000Z"),
        tenant: { slug: "autos-a" },
      },
      {
        slug: "peugeot-208",
        updatedAt: new Date("2026-06-01T00:00:00.000Z"),
        tenant: { slug: "autos-b" },
      },
    ]);

    const entries = await sitemap();
    const carEntries = entries.filter((entry) => entry.url.includes("/autos/"));

    // The same slug in two dealerships is two different cars (S3): dropping the
    // tenant from the URL would publish one of them twice and lose the other.
    expect(carEntries.map((entry) => entry.url)).toEqual([
      "https://example.com/autos-a/autos/peugeot-208",
      "https://example.com/autos-b/autos/peugeot-208",
    ]);
    expect(carEntries.map((entry) => entry.lastModified)).toEqual([
      new Date("2026-05-01T00:00:00.000Z"),
      new Date("2026-06-01T00:00:00.000Z"),
    ]);
  });

  it("lists no dealership data when the database holds none", async () => {
    const entries = await sitemap();

    expect(entries.map((entry) => entry.url)).toEqual(["https://example.com/"]);
  });
});
