// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import GlobalLoading from "../loading";
import NotFound from "../not-found";
import { demo } from "@/site/demo";

/**
 * The product's own chrome: the loading screen and the 404 (S7).
 *
 * Both are product surface, not a dealership's page. Until T7 they rendered the
 * build-time `activeSite` identity, which is the demo client — a loading skeleton
 * with one dealership's logo, and a 404 that printed its name over every unknown
 * URL, including another dealership's. Neither may name a business.
 *
 * They are also the fallback for a `/{slug}` that names no dealership, which is
 * exactly the case where printing *any* dealership's identity is wrong.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
}));

const identityMarkers = [
  demo.identity.name,
  demo.identity.contact.phoneRaw,
  demo.identity.contact.phoneDisplay,
  demo.identity.address.display,
  demo.identity.address.street,
].filter(Boolean);

describe("the global loading screen", () => {
  it("names no dealership", () => {
    const { container } = render(<GlobalLoading />);
    const text = container.textContent ?? "";

    for (const marker of identityMarkers) {
      expect(text).not.toContain(marker);
    }
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("the 404 page", () => {
  it("names no dealership", () => {
    const { container } = render(<NotFound />);
    const text = container.textContent ?? "";

    for (const marker of identityMarkers) {
      expect(text).not.toContain(marker);
    }
  });

  it("offers a way back to a page that exists", () => {
    render(<NotFound />);

    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));

    // `/?` is the product home. `/vehiculos` was the dealership-era catalog and
    // no longer routes: a 404 that links to another 404 is worse than no link.
    expect(hrefs).toEqual(["/"]);
  });
});
