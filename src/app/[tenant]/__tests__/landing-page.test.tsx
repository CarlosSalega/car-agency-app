// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
 * The sections themselves are rendered here (ShowroomHeader, ShowroomHero,
 * ShowroomCards, ShowroomStock, WhyUs, Salon, Footer…), but the reviews section
 * is not: it is an async server component, and this suite renders in jsdom. Its
 * own read is asserted separately in
 * `src/app/(landing)/components/__tests__/reviews-section.test.tsx`.
 *
 * Since T8 the top of the page is the showroom: a home-only header with the four
 * contact units and the eight-item navigation, the hero with the claim printed
 * over the photo and its three dots, the row of three offer cards and the
 * six-vehicle column. Those four blocks read the tenant row and the tenant's own
 * inventory, which is what their describe blocks below pin: no literal, no
 * neighbour's number, and no invented car when the read comes back empty.
 */

const state = vi.hoisted(() => ({
  // The implementations ignore their arguments on purpose: the assertions
  // capture them from `mock.calls`, which is why the params are not declared.
  getPublicLatestCars: vi.fn(async (): Promise<unknown[]> => []),
  getPublicCarsList: vi.fn(async (): Promise<unknown[]> => []),
  getPublicCarsCount: vi.fn(async (): Promise<number> => 0),
  getPublishedReviews: vi.fn(async (): Promise<PublicReview[]> => []),
  getPublishedReviewSummary: vi.fn(
    async (): Promise<PublishedReviewSummary | null> => null,
  ),
  getSession: vi.fn(async () => null),
  getTenantSite: vi.fn(),
}));

vi.mock("@/lib/queries/cars", () => ({
  getPublicLatestCars: state.getPublicLatestCars,
  getPublicCarsList: state.getPublicCarsList,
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
  // Real structured hours, so the header's fourth unit is asserted against the
  // data the row holds instead of against a hardcoded line.
  hours: [
    {
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "09:00",
      closes: "18:00",
    },
  ],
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

    // The featured window asks for the `0 km` units first (km ascending) and the
    // latest window feeds both the fallback and the column; both carry the slug.
    expect(state.getPublicCarsList).toHaveBeenCalledWith(
      TENANT,
      { sort: "km-asc" },
      0,
      12,
    );
    expect(state.getPublicLatestCars).toHaveBeenCalledWith(TENANT, 12);
    expect(state.getPublicCarsCount).toHaveBeenCalledWith(TENANT, {});
  });

  it("reads only that dealership's testimonials", async () => {
    await renderLanding();

    expect(state.getPublishedReviews).toHaveBeenCalledWith(TENANT);
    expect(state.getPublishedReviewSummary).toHaveBeenCalledWith(TENANT);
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

    expect(screen.getByRole("link", { name: "Autos del Sur" })).toBeTruthy();
    expect(screen.queryByText(demo.identity.name)).toBeNull();
  });
});

/**
 * Slice 1 of T8: the home's own header block.
 *
 * The artboard puts an oversized two-line wordmark beside four quick-contact
 * units and over an eight-item navigation row. What is worth pinning is that all
 * three read the tenant row: the two lines are that name, the units are that
 * phone, that address and those hours, and the navigation links only the
 * destinations this product actually has.
 */
describe("the showroom header", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.getTenantSite.mockResolvedValue(site satisfies SiteDefinition);
  });

  it("prints the dealership's name as a two-line wordmark", async () => {
    await renderLanding();

    const header = screen.getByRole("banner");
    const mark = within(header).getByRole("link", { name: "Autos del Sur" });
    expect(mark.getAttribute("href")).toBe(`/${TENANT}`);

    const lines = [...mark.querySelectorAll("span")].map(
      (line) => line.textContent,
    );
    expect(lines).toEqual(["Autos", "del Sur"]);
  });

  it("fills the four contact units with the row's own phone, address and hours", async () => {
    await renderLanding();

    // Scoped to the header: the salon below prints the same number and the same
    // hours, and it must keep doing so — this slice only owns the top block.
    const header = within(screen.getByRole("banner"));

    // Ventas, Service and Repuestos: the one published number, three times, each
    // dialling the row's `tel:` href — never a second number the schema lacks.
    const dialable = header.getAllByRole("link", {
      name: "+54 9 112 345 6789",
    });
    expect(dialable).toHaveLength(3);
    for (const link of dialable) {
      expect(link.getAttribute("href")).toBe("tel:+5491123456789");
    }

    // Cómo llegar: the street line from the row, opening the maps URL, with the
    // hours `readHours`/`formatHours` derived from the structured column.
    const address = header.getByRole("link", {
      name: "San Martín 100, Santa Fe",
    });
    expect(address.getAttribute("href")).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        "San Martín 100, Santa Fe",
      )}`,
    );
    expect(header.getByText("Lun a Vie 9–18 hs")).toBeTruthy();
  });

  it("links the destinations it has and stays text where there is no page", async () => {
    await renderLanding();

    const nav = screen.getByRole("navigation", { name: "Principal" });
    const items = within(nav).getAllByRole("listitem");
    expect(items).toHaveLength(8);

    // The two routes leave the document through `sitePath`, so both carry the
    // dealership's own prefix; the three anchors are sections of this page.
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      `/${TENANT}`,
      "#ofertas",
      "#playon",
      `/${TENANT}/catalogo`,
      "#pago",
    ]);

    // Service, Repuestos and Nosotros have no page in this product: they read as
    // secondary text, so nobody can click a dead end.
    for (const label of ["Service", "Repuestos", "Nosotros"]) {
      expect(within(nav).queryByRole("link", { name: label })).toBeNull();
      expect(within(nav).getByText(label)).toBeTruthy();
    }
  });
});

/**
 * Slice 2 of T8: the showroom hero.
 *
 * The artboard prints the claim over the photograph of a featured unit and puts
 * three carousel dots in its lower right. Here the photograph is a real car, the
 * dots are the three `0 km` units the dealership actually has (cheapest first),
 * and they are controls rather than decoration: pressing one swaps the photo and
 * its caption, and the pressed state is announced.
 */
const CAR_DEFAULTS = {
  version: null,
  year: 2025,
  kilometers: 0,
  type: "SUV",
  fuelType: "GASOLINE",
  transmission: "AUTOMATIC",
  currency: "ARS",
  status: "AVAILABLE",
  paymentMethods: [] as string[],
  images: [] as string[],
  createdAt: new Date("2026-03-01T00:00:00.000Z"),
};

type CarFixture = typeof CAR_DEFAULTS & {
  id: string;
  title: string;
  slug: string;
  price: number;
};

function car(
  overrides: Partial<CarFixture> &
    Pick<CarFixture, "id" | "title" | "slug" | "price">,
): CarFixture {
  return { ...CAR_DEFAULTS, ...overrides };
}

/** Three 0 km units, deliberately not in price order in the read. */
const ZERO_KM = [
  car({
    id: "car-amarok",
    slug: "volkswagen-amarok-2025",
    title: "Volkswagen Amarok 2025",
    version: "V6 Highline",
    price: 62000000,
    images: ["volkswagen_amarok_2025_2"],
    paymentMethods: ["CONTADO", "CREDITO_PRENDARIO", "PERMUTA"],
    createdAt: new Date("2026-02-10T00:00:00.000Z"),
  }),
  car({
    id: "car-taos",
    slug: "volkswagen-taos-2025",
    title: "Volkswagen Taos 2025",
    version: "Highline",
    price: 39500000,
    images: ["volkswagen_taos_2025_1"],
    paymentMethods: ["CONTADO", "BNA_MAS"],
    createdAt: new Date("2026-02-01T00:00:00.000Z"),
  }),
  car({
    id: "car-tracker",
    slug: "chevrolet-tracker-2025",
    title: "Chevrolet Tracker 2025",
    version: "LTZ",
    price: 39900000,
    images: ["chevrolet_tracker_2025_1"],
    paymentMethods: ["CONTADO", "BNA_MAS", "TARJETA_CREDITO"],
    createdAt: new Date("2026-02-05T00:00:00.000Z"),
  }),
];

/** The section the claim heading opens, so hero assertions stay inside it. */
function heroSection(): HTMLElement {
  const heading = screen.getByRole("heading", { level: 1 });
  const section = heading.closest("section");

  if (!section) throw new Error("the claim is not inside a section");

  return section;
}

describe("the showroom hero", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.getTenantSite.mockResolvedValue(site satisfies SiteDefinition);
    state.getPublicCarsList.mockResolvedValue(ZERO_KM);
    state.getPublicLatestCars.mockResolvedValue(ZERO_KM);
    state.getPublicCarsCount.mockResolvedValue(18);
  });

  it("prints the claim over the photo of the cheapest 0 km unit", async () => {
    await renderLanding();

    const hero = heroSection();

    // The claim is the stock count the page read, split in two lines: the number
    // is the lot's, never a fill-in.
    expect(screen.getByText("18 autos")).toBeTruthy();
    expect(screen.getByText("en el playón")).toBeTruthy();

    // The car the hero names is the cheapest `0 km`, not the first row the read
    // happened to return.
    expect(within(hero).getByText("Volkswagen Taos 2025")).toBeTruthy();
    expect(
      within(hero).getByRole("img", { name: "Volkswagen Taos 2025" }),
    ).toBeTruthy();
  });

  it("turns the three dots into controls that swap the hero and its caption", async () => {
    const user = userEvent.setup();
    await renderLanding();

    const hero = heroSection();
    const dots = within(hero).getAllByRole("button");

    expect(dots).toHaveLength(3);
    expect(dots.map((dot) => dot.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
    ]);

    await user.click(dots[1]);

    expect(dots.map((dot) => dot.getAttribute("aria-pressed"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    expect(within(hero).getByText("Chevrolet Tracker 2025")).toBeTruthy();
    expect(
      within(hero).getByRole("img", { name: "Chevrolet Tracker 2025" }),
    ).toBeTruthy();

    // Reachable without a mouse: a focused dot activates with Enter.
    dots[2].focus();
    await user.keyboard("{Enter}");

    expect(dots[2].getAttribute("aria-pressed")).toBe("true");
    expect(within(hero).getByText("Volkswagen Amarok 2025")).toBeTruthy();
  });

  it("renders no hero when the dealership has published no car", async () => {
    state.getPublicCarsList.mockResolvedValue([]);
    state.getPublicLatestCars.mockResolvedValue([]);
    state.getPublicCarsCount.mockResolvedValue(0);

    await renderLanding();

    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });
});
