// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The public error surfaces of a dealership's segment (T7's recorded finding,
 * closed in T8).
 *
 * An error boundary receives `error` and `reset` and nothing else: no route
 * params, so no way to resolve the tenant row the failed page was serving. What
 * it must therefore never do is fall back to the build-time demo client, because
 * that renders one dealership's header, footer, phone and address on another
 * dealership's surface — the exact defect the white-label seam existed to
 * prevent, arriving through the error path instead of through a hardcoded
 * literal.
 *
 * The contract these tests pin:
 *
 * 1. Without a site, the surface renders the product's own chrome (`PRODUCT`, the
 *    same text the landing at `/` uses): the platform's name, links to the
 *    platform, no dealership identity at all.
 * 2. With a site, it renders that dealership and links back into its catalogue,
 *    so a caller that does know the dealership never loses it.
 */

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element -- the mock stands in for next/image in jsdom
    <img src={typeof src === "string" ? src : ""} alt={alt} />
  ),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/demo/autos",
}));

import type { Tenant } from "@generated/prisma/client";

import { PublicQueryError } from "@/components/public-query-error";
import { tenantSite } from "@/lib/tenants/tenant-site";
import { activeSite } from "@/site/active";
import { PRODUCT } from "@/site/product";

import AutosError from "../autos/error";
import CarDetailError from "../autos/[slug]/error";

/** A dealership that is not the demo pack, so "which one rendered" is visible. */
const TENANT = {
  id: "tenant-1",
  slug: "concesionaria-del-sur",
  name: "Concesionaria del Sur",
  status: "ACTIVE",
  description: "Autos usados seleccionados.",
  phone: "+5491123456789",
  whatsappPhone: null,
  email: "ventas@example.com",
  addressStreet: "Av. Siempreviva 742",
  addressCity: "Springfield",
  geoLat: -34.6,
  geoLng: -58.4,
  mapsUrl: "https://maps.example.com/sur",
  instagramUrl: null,
  reviewUrl: null,
  hours: [],
  brand: "#ff5500",
  brandForeground: "#101010",
  logoPath: null,
  heroPath: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
} as unknown as Tenant;

/** Everything the demo pack prints, which an error surface must not. */
const DEMO_IDENTITY = [
  activeSite.identity.name,
  activeSite.identity.contact.phoneDisplay,
  activeSite.identity.contact.phoneRaw,
  activeSite.identity.address.street,
  activeSite.identity.address.display,
];

function bodyText(): string {
  return document.body.textContent ?? "";
}

beforeEach(() => {
  // The boundaries log the failure they caught; that is the point of them, and
  // it is not what this file asserts.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a public error boundary whose dealership is unknown", () => {
  it("renders the product's chrome, never the demo dealership's", () => {
    const reset = vi.fn();
    render(<AutosError error={new Error("query failed")} reset={reset} />);

    expect(screen.getAllByText(PRODUCT.name).length).toBeGreaterThan(0);

    const text = bodyText();
    for (const identity of DEMO_IDENTITY) {
      if (!identity) continue;
      expect(text).not.toContain(identity);
    }
  });

  it("claims no catalogue it cannot address, and offers the product's way out", () => {
    render(<AutosError error={new Error("query failed")} reset={vi.fn()} />);

    // `/catalogo` does not exist at the domain root: the catalogue lives under a
    // dealership's slug, and this surface does not know it.
    expect(
      screen.queryByRole("button", { name: /volver al catálogo/i }),
    ).toBeNull();
    expect(
      screen
        .getByRole("link", { name: /crear tu concesionaria/i })
        .getAttribute("href"),
    ).toBe("/signup");
  });

  it("still retries, which is the one action that needs no identity", async () => {
    const reset = vi.fn();
    render(<CarDetailError error={new Error("query failed")} reset={reset} />);

    const text = bodyText();
    for (const identity of DEMO_IDENTITY) {
      if (!identity) continue;
      expect(text).not.toContain(identity);
    }

    await userEvent.click(
      screen.getByRole("button", { name: /volver a intentar/i }),
    );
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

describe("a public error surface whose caller knows the dealership", () => {
  it("renders that dealership and links back into its catalogue", () => {
    const site = tenantSite(TENANT);
    render(<PublicQueryError reset={vi.fn()} site={site} />);

    expect(bodyText()).toContain("Concesionaria del Sur");
    // `Button` renders the anchor it is given (base-ui keeps `role="button"` on
    // it), so the href is the assertion that matters: it points back inside the
    // dealership, not at a root `/catalogo` that does not exist.
    expect(
      screen
        .getByRole("button", { name: /volver al catálogo/i })
        .getAttribute("href"),
    ).toBe(`/${site.id}/catalogo`);

    // The demo pack is not what a known site falls back to either.
    for (const identity of DEMO_IDENTITY) {
      if (!identity) continue;
      expect(bodyText()).not.toContain(identity);
    }
  });
});
