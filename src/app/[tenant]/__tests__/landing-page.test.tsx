// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The dealership's home at `/{slug}` (S3/S5/S7).
 *
 * The landing is composed per request from the tenant row the URL names, so the
 * contract worth pinning is the wiring: every public read it performs carries
 * that dealership, and the structured data describes that dealership — never the
 * build-time `activeSite`, and never whatever the database happened to hold for
 * the neighbour.
 *
 * The sections themselves are rendered here (Hero, LatestArrivals, Footer…), but
 * the reviews section is not: it is an async server component, and this suite
 * renders in jsdom. Its own read is asserted separately in
 * `src/app/(landing)/components/__tests__/reviews-section.test.tsx`.
 */

const state = vi.hoisted(() => ({
  getPublicLatestCars: vi.fn(
    async (_tenant: string, _take: number): Promise<unknown[]> => [],
  ),
  getPublicCarsCount: vi.fn(
    async (_tenant: string, _filters: unknown): Promise<number> => 0,
  ),
  getPublishedReviews: vi.fn(
    async (_tenant: string): Promise<PublicReview[]> => [],
  ),
  getPublishedReviewSummary: vi.fn(
    async (_tenant: string): Promise<PublishedReviewSummary | null> => null,
  ),
  getSession: vi.fn(async () => null),
  getTenantSite: vi.fn(),
}));

vi.mock("@/lib/queries/cars", () => ({
  getPublicLatestCars: state.getPublicLatestCars,
  getPublicCarsCount: state.getPublicCarsCount,
}));
vi.mock("@/lib/queries/reviews", () => ({
  getPublishedReviews: state.getPublishedReviews,
  getPublishedReviewSummary: state.getPublishedReviewSummary,
}));
vi.mock("@/lib/auth", () => ({ getSession: state.getSession }));
vi.mock("@/lib/tenants/public-tenant", () => ({
  getTenantSite: state.getTenantSite,
}));
vi.mock("@/app/(landing)/components/Reviews", () => ({
  default: () => <div data-testid="reviews-section" />,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/autos-sur",
  notFound: () => {
    throw new Error("notFound");
  },
}));

import TenantLandingPage from "../page";
import { tenantSite } from "@/lib/tenants/tenant-site";
import type {
  PublicReview,
  PublishedReviewSummary,
} from "@/lib/queries/reviews";
import type { SiteDefinition } from "@/site/contract";
import { demo } from "@/site/demo";
import type { Tenant } from "@generated/prisma/client";

const TENANT = "autos-sur";

/** A dealership that is not the demo client, so a fallback is visible. */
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

async function renderLanding() {
  const ui = await TenantLandingPage({
    params: Promise.resolve({ tenant: TENANT }),
  });
  return render(ui);
}

describe("the dealership home at /{slug}", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.getTenantSite.mockResolvedValue(site satisfies SiteDefinition);
  });

  it("reads its inventory inside the dealership the URL names", async () => {
    await renderLanding();

    expect(state.getPublicLatestCars).toHaveBeenCalledWith(TENANT, 9);
    expect(state.getPublicCarsCount).toHaveBeenCalledWith(TENANT, {});
  });

  it("reads only that dealership's testimonials", async () => {
    await renderLanding();

    expect(state.getPublishedReviews).toHaveBeenCalledWith(TENANT);
    expect(state.getPublishedReviewSummary).toHaveBeenCalledWith(TENANT);

    for (const call of state.getPublishedReviews.mock.calls) {
      expect(call[0]).toBe(TENANT);
    }
  });

  it("publishes the dealership the URL names in its structured data", async () => {
    const { container } = await renderLanding();

    const script = container.querySelector(
      'script[type="application/ld+json"]',
    );
    expect(script).not.toBeNull();

    const jsonLd = JSON.parse(script?.textContent ?? "{}");

    expect(jsonLd["@type"]).toBe("AutoDealer");
    expect(jsonLd.name).toBe("Autos del Sur");
    expect(jsonLd.url).toBe(`${site.url}/${TENANT}`);
    // The demo client is what `activeSite` would have supplied, and it is the
    // one thing this page must never read since T2.
    expect(JSON.stringify(jsonLd)).not.toContain(demo.identity.name);
  });

  it("carries the scoped review summary into the structured data", async () => {
    state.getPublishedReviews.mockResolvedValueOnce([]);
    state.getPublishedReviewSummary.mockResolvedValueOnce(null);

    const { container } = await renderLanding();
    const first = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')
        ?.textContent ?? "{}",
    );
    // No published rows, no rating claim: absent, not zero.
    expect(first).not.toHaveProperty("aggregateRating");

    vi.clearAllMocks();
    state.getTenantSite.mockResolvedValue(site);
    state.getPublishedReviewSummary.mockResolvedValueOnce({
      count: 2,
      average: 4.5,
    });
    state.getPublishedReviews.mockResolvedValueOnce([
      {
        id: "r1",
        authorName: "Ana",
        rating: 5,
        text: "Excelente",
        reviewedAt: "2026-08-01T12:00:00.000Z",
        photoPath: null,
        sortOrder: 1,
      },
      {
        id: "r2",
        authorName: "Diego",
        rating: 4,
        text: "Muy bien",
        reviewedAt: "2026-07-01T12:00:00.000Z",
        photoPath: null,
        sortOrder: 2,
      },
    ]);

    const { container: second } = await renderLanding();
    const jsonLd = JSON.parse(
      second.querySelector('script[type="application/ld+json"]')?.textContent ??
        "{}",
    );

    expect(jsonLd.aggregateRating).toMatchObject({
      ratingValue: 4.5,
      reviewCount: 2,
    });
  });

  it("renders the dealership's own name, not another business's", async () => {
    await renderLanding();

    expect(screen.getAllByText(/Autos del Sur/).length).toBeGreaterThan(0);
    expect(screen.queryByText(demo.identity.name)).toBeNull();
  });
});
