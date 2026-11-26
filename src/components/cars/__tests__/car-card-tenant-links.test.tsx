// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CarCard } from "../car-card";

/**
 * S3: a dealership's site is served under `/{slug}`, so every internal link has
 * to carry that segment.
 *
 * The card is the link a visitor takes from `/{slug}/catalogo` to a unit. Built
 * as a bare `/autos/<slug>` it sends them to the product domain root — the SaaS
 * landing, which has no car and no dealership — so the catalog is a dead end on
 * every card.
 */
const car = {
  id: "car-1",
  title: "Volkswagen Taos",
  slug: "volkswagen-taos-2021",
  year: 2021,
  kilometers: 45_000,
  fuelType: "GASOLINE",
  price: 25_000_000,
  currency: "ARS",
  images: [],
  brand: { name: "Volkswagen" },
  model: { name: "Taos" },
} as unknown as Parameters<typeof CarCard>[0]["car"];

describe("a car card points inside the dealership it lists", () => {
  it("prefixes the detail link with the tenant segment", () => {
    render(<CarCard car={car} basePath="/demo" />);

    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/demo/autos/volkswagen-taos-2021",
    );
  });
});
