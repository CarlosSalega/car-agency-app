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
import { formatPrice } from "@/lib/utils";
import type {
  PublicReview,
  PublishedReviewSummary,
} from "@/lib/queries/reviews";
import type { SiteDefinition } from "@/site/contract";
import { demo } from "@/site/demo";
import type { Tenant } from "@generated/prisma/client";

const TENANT = "autos-sur";

/**
 * A dealership that is not the demo client, so a fallback is visible.
 *
 * The row is kept as a plain object because the showroom header has two branches
 * (with and without an uploaded logo) and the maps unit has two sources (the
 * row's own URL and the address-derived one); a single frozen `site` could only
 * ever pin one side of each.
 */
const TENANT_ROW = {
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
};

const site = tenantSite(TENANT_ROW as unknown as Tenant);

/** The same row once the wizard has stored a logo for the dealership. */
const siteWithLogo = tenantSite({
  ...TENANT_ROW,
  logoPath: "/logos/autos-del-sur.svg",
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

  it("answers a slug no active tenant owns with a 404, never a fallback", async () => {
    // The page now reads a showroom's worth of inventory, so the short circuit
    // matters: an unknown or suspended slug must not reach for another
    // dealership's cars on its way to the 404.
    state.getTenantSite.mockResolvedValue(null);

    await expect(renderLanding()).rejects.toThrow("notFound");

    expect(state.getPublicCarsList).not.toHaveBeenCalled();
    expect(state.getPublicLatestCars).not.toHaveBeenCalled();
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

    // Cómo llegar: the street line from the row, with the hours
    // `readHours`/`formatHours` derived from the structured column. This row has
    // no `mapsUrl`, and `tenantSite` is what turns the address into a maps search
    // URL — so the fallback asserted below is the one a real tenant with an
    // address and no URL gets, not a fixture the product cannot produce.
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

  it("draws the logo the dealership uploaded instead of the text wordmark", async () => {
    state.getTenantSite.mockResolvedValue(
      siteWithLogo satisfies SiteDefinition,
    );

    await renderLanding();

    const header = within(screen.getByRole("banner"));
    const mark = header.getByRole("link", { name: "Autos del Sur" });
    expect(mark.getAttribute("href")).toBe(`/${TENANT}`);

    // `next/image` sends a local path through the optimiser, so it is the path
    // inside `src` that is compared, not the whole attribute.
    const logo = mark.querySelector("img");
    expect(logo).not.toBeNull();
    expect(decodeURIComponent(logo?.getAttribute("src") ?? "")).toContain(
      "/logos/autos-del-sur.svg",
    );

    // The two-line text is the fallback, never a caption under the logo.
    expect(mark.querySelectorAll("span")).toHaveLength(0);
  });

  it("opens the maps URL the row carries when it has one", async () => {
    const rowMapsUrl = "https://maps.app.goo.gl/autosDelSur";
    state.getTenantSite.mockResolvedValue(
      tenantSite({
        ...TENANT_ROW,
        mapsUrl: rowMapsUrl,
      } as unknown as Tenant) satisfies SiteDefinition,
    );

    await renderLanding();

    const header = within(screen.getByRole("banner"));
    const address = header.getByRole("link", {
      name: "San Martín 100, Santa Fe",
    });

    expect(address.getAttribute("href")).toBe(rowMapsUrl);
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
  version: null as string | null,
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

/**
 * The order `getPublicLatestCars` guarantees: `createdAt` descending.
 *
 * The page takes the column straight from that order — it is the read's contract,
 * not the page's sort — so a mock that handed back an unsorted pool would be
 * testing an input production never produces.
 */
function newestFirst(cars: CarFixture[]): CarFixture[] {
  return [...cars].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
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
    state.getPublicLatestCars.mockResolvedValue(newestFirst(ZERO_KM));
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

/**
 * Slice 3 of T8: the row of three offer cards and the six-vehicle column.
 *
 * The artboard prints three identical cards — photo, name, a small label, the
 * figure, one line of payment methods and one filled action — beside a column of
 * six vehicles, each a photo with its name centred underneath. Here every field
 * is the row's: the figure is `formatPrice`, the payment line names the methods
 * the car actually accepts, the action opens that car's page, and the column is
 * the six most recent `AVAILABLE` units.
 */
const STOCK_POOL = [
  ...ZERO_KM,
  car({
    id: "car-hilux",
    slug: "toyota-hilux-2022",
    title: "Toyota Hilux 2022",
    price: 45000000,
    year: 2022,
    kilometers: 60000,
    type: "PICKUP",
    images: ["toyota_hilux_3"],
    createdAt: new Date("2026-01-20T00:00:00.000Z"),
  }),
  car({
    id: "car-corolla-cross",
    slug: "toyota-corolla-cross-2023",
    title: "Toyota Corolla Cross 2023",
    price: 41000000,
    year: 2023,
    kilometers: 32000,
    images: ["toyota_corollacross_1"],
    createdAt: new Date("2026-01-18T00:00:00.000Z"),
  }),
  car({
    id: "car-ranger",
    slug: "ford-ranger-2021",
    title: "Ford Ranger 2021",
    price: 38000000,
    year: 2021,
    kilometers: 78000,
    type: "PICKUP",
    images: ["ford_ranger_1"],
    createdAt: new Date("2026-01-15T00:00:00.000Z"),
  }),
  car({
    id: "car-focus",
    slug: "ford-focus-2018",
    title: "Ford Focus 2018",
    price: 24000000,
    year: 2018,
    kilometers: 96000,
    images: ["ford_focus_1"],
    createdAt: new Date("2026-01-12T00:00:00.000Z"),
  }),
  // Newer than three of the six above, and still not part of the column: the
  // showroom prints what can be bought, not everything the row holds.
  car({
    id: "car-reserved",
    slug: "fiat-cronos-2022",
    title: "Fiat Cronos 2022",
    price: 26000000,
    year: 2022,
    kilometers: 45000,
    status: "RESERVED",
    images: ["fiat_cronos_1"],
    createdAt: new Date("2026-01-25T00:00:00.000Z"),
  }),
  car({
    id: "car-sold",
    slug: "peugeot-208-2021",
    title: "Peugeot 208 2021",
    price: 22000000,
    year: 2021,
    kilometers: 91000,
    status: "SOLD",
    images: ["peugeot_208_1"],
    createdAt: new Date("2026-01-22T00:00:00.000Z"),
  }),
];

/** The three cards, as a reader of the page would find them. */
function offerCards(): HTMLElement[] {
  const offers = screen.getByRole("region", { name: "Ofertas de 0 km" });
  return within(offers).getAllByRole("listitem");
}

describe("the showroom offer cards and stock column", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.getTenantSite.mockResolvedValue(site satisfies SiteDefinition);
    state.getPublicCarsList.mockResolvedValue(ZERO_KM);
    state.getPublicLatestCars.mockResolvedValue(newestFirst(STOCK_POOL));
    state.getPublicCarsCount.mockResolvedValue(STOCK_POOL.length);
  });

  it("prints exactly three cards with the cheapest 0 km units, price and payment methods", async () => {
    await renderLanding();

    const cards = offerCards();
    expect(cards).toHaveLength(3);

    // Cheapest `0 km` first, so the row and the hero dots agree.
    expect(
      cards.map((card) => card.querySelector("h3")?.textContent ?? ""),
    ).toEqual([
      "Volkswagen Taos 2025",
      "Chevrolet Tracker 2025",
      "Volkswagen Amarok 2025",
    ]);

    const [taos, tracker] = cards;

    // The figure is `formatPrice`'s, not a hand-built string. `es-AR` separates
    // the sign from the amount with a no-break space; the DOM text the query
    // sees is normalised to a plain one, so the expectation is too.
    expect(
      within(taos).getByText(formatPrice(39500000, "ARS").replace(/\s+/g, " ")),
    ).toBeTruthy();
    // `0 km` units say so, in the small label under the name: the distance from
    // the row, the fuel and the gearbox from the project's own label maps.
    expect(within(taos).getByText(/0 km · Nafta · Automático/)).toBeTruthy();

    // The payment line names the methods this car accepts — the honest version
    // of the artboard's monthly quota, which the schema has no field for.
    expect(within(taos).getByText("Aceptamos contado y BNA+.")).toBeTruthy();
    expect(
      within(tracker).getByText(
        "Aceptamos contado, BNA+ y tarjeta de crédito.",
      ),
    ).toBeTruthy();

    // One filled action per card, and it opens that car under the dealership.
    const action = within(taos).getByRole("link", { name: "Ver la unidad" });
    expect(action.getAttribute("href")).toBe(
      `/${TENANT}/autos/volkswagen-taos-2025`,
    );
    expect(action.className).toContain("bg-primary");
  });

  // The read hands the pool back newest first, and the column keeps that order.
  it("prints the six most recent available vehicles in the column", async () => {
    await renderLanding();

    const column = within(
      screen.getByRole("complementary", {
        name: "Los seis autos del playón",
      }),
    );
    const vehicles = column.getAllByRole("listitem");
    expect(vehicles).toHaveLength(6);

    expect(
      vehicles.map((vehicle) => vehicle.textContent?.trim() ?? ""),
    ).toEqual([
      "Volkswagen Amarok 2025",
      "Chevrolet Tracker 2025",
      "Volkswagen Taos 2025",
      "Toyota Hilux 2022",
      "Toyota Corolla Cross 2023",
      "Ford Ranger 2021",
    ]);

    // A reserved or sold unit is newer than three of those six and stays out.
    expect(column.queryByText("Fiat Cronos 2022")).toBeNull();
    expect(column.queryByText("Peugeot 208 2021")).toBeNull();
  });

  it("tops the three cards up with the newest by year when 0 km stock is short", async () => {
    state.getPublicCarsList.mockResolvedValue([ZERO_KM[1]]);

    await renderLanding();

    const names = offerCards().map(
      (card) => card.querySelector("h3")?.textContent ?? "",
    );

    expect(names).toHaveLength(3);
    expect(names[0]).toBe("Volkswagen Taos 2025");
    // The fallback is the newest by year (two 2025 units), never an older unit
    // and never a car the row does not hold.
    expect(names.slice(1).sort()).toEqual([
      "Chevrolet Tracker 2025",
      "Volkswagen Amarok 2025",
    ]);
    expect(names).not.toContain("Toyota Hilux 2022");
  });

  it("renders nothing in either block when the inventory is empty", async () => {
    state.getPublicCarsList.mockResolvedValue([]);
    state.getPublicLatestCars.mockResolvedValue([]);
    state.getPublicCarsCount.mockResolvedValue(0);

    await renderLanding();

    expect(
      screen.queryByRole("region", { name: "Ofertas de 0 km" }),
    ).toBeNull();
    expect(
      screen.queryByRole("complementary", {
        name: "Los seis autos del playón",
      }),
    ).toBeNull();
  });

  it("keeps the sections below the showroom exactly where they were", async () => {
    await renderLanding();

    expect(
      screen.getByRole("heading", { name: "Por qué te conviene hacerlo acá" }),
    ).toBeTruthy();
    expect(screen.getByTestId("reviews-section")).toBeTruthy();
    expect(
      screen.getByRole("heading", {
        name: "Te esperamos con el salón abierto.",
      }),
    ).toBeTruthy();
    expect(screen.getByRole("contentinfo")).toBeTruthy();
  });

  it("paints the cards' photographs without waiting for the browser", async () => {
    await renderLanding();

    for (const card of offerCards()) {
      const photo = within(card).getByRole("img");

      // `CarImage` holds a photo at `opacity-0` until its `load` event runs, and
      // with script off that event is the only thing that would ever reveal it:
      // the hero and the column opt out, and the cards have to as well.
      expect(photo.className).not.toContain("opacity-0");
      expect(within(card).queryByRole("status")).toBeNull();
    }
  });

  it("names only the payment methods it has a label for", async () => {
    state.getPublicCarsList.mockResolvedValue([
      car({
        id: "car-unknown",
        slug: "auto-desconocido",
        title: "Auto desconocido",
        price: 1000000,
        paymentMethods: ["FOO_BAR"],
      }),
      car({
        id: "car-known",
        slug: "auto-conocido",
        title: "Auto conocido",
        price: 2000000,
        paymentMethods: ["CONTADO", "FOO_BAR"],
      }),
      car({
        id: "car-none",
        slug: "auto-sin-forma-de-pago",
        title: "Auto sin forma de pago",
        price: 3000000,
        paymentMethods: [],
      }),
    ]);

    await renderLanding();

    const [unknown, known, none] = offerCards();

    // A value the product has no label for is not a payment method a visitor can
    // read: it contributes nothing instead of printing its enum name.
    expect(within(unknown).queryByText(/Aceptamos/)).toBeNull();
    expect(within(known).getByText("Aceptamos contado.")).toBeTruthy();
    // No known method, no line — and no empty sentence either.
    expect(within(none).queryByText(/Aceptamos/)).toBeNull();
  });
});

/**
 * The correction round's blocker: these reads are cached, and a cached value is
 * what `unstable_cache` stored, `JSON.parse`d back — so every `Date` column
 * arrives as an ISO string. The mocks elsewhere hand back real `Date`s, which is
 * exactly why this shape has to be built by hand: it is what the data cache
 * delivers, and the day it changed the page threw instead of rendering.
 */
describe("the showroom home from the data cache", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.getTenantSite.mockResolvedValue(site satisfies SiteDefinition);
    state.getPublicCarsCount.mockResolvedValue(STOCK_POOL.length);
  });

  it("renders the whole showroom when both reads arrive JSON-serialised", async () => {
    state.getPublicCarsList.mockResolvedValue(
      JSON.parse(JSON.stringify(ZERO_KM)),
    );
    state.getPublicLatestCars.mockResolvedValue(
      JSON.parse(JSON.stringify(newestFirst(STOCK_POOL))),
    );

    await renderLanding();

    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Ofertas de 0 km" }),
    ).toBeTruthy();

    const column = within(
      screen.getByRole("complementary", { name: "Los seis autos del playón" }),
    );

    // The three cars and the six are the same ones, read from serialised rows.
    expect(offerCards()).toHaveLength(3);
    expect(column.getAllByRole("listitem")).toHaveLength(6);
  });

  it("keeps the year fallback total when the cached rows carry string dates", async () => {
    state.getPublicCarsList.mockResolvedValue(
      JSON.parse(JSON.stringify([ZERO_KM[1]])),
    );
    state.getPublicLatestCars.mockResolvedValue(
      JSON.parse(JSON.stringify(newestFirst(STOCK_POOL))),
    );

    await renderLanding();

    const names = offerCards().map(
      (card) => card.querySelector("h3")?.textContent ?? "",
    );

    expect(names[0]).toBe("Volkswagen Taos 2025");
    expect(names.slice(1).sort()).toEqual([
      "Chevrolet Tracker 2025",
      "Volkswagen Amarok 2025",
    ]);
  });
});
