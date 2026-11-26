// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import ProductLandingPage from "@/app/page";
import { demo } from "@/site/demo";

/**
 * The product landing at `/` (S1, S7).
 *
 * It is the platform's page, not a dealership's: it explains what the product
 * does, sends the visitor to `/signup`, and lets them look at the demo site
 * before deciding. The assertions below pin exactly that contract, plus the one
 * defect this route exists to prevent — a dealership's identity rendered on the
 * product's own home.
 */

function hrefsOf(name: string | RegExp) {
  return screen
    .getAllByRole("link", { name })
    .map((link) => link.getAttribute("href"));
}

describe("the product landing at /", () => {
  it("says what the platform does, in voseo, with one h1", () => {
    render(<ProductLandingPage />);

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toContain("Publicá tus autos online");
    expect(headings[0].textContent).toContain("Compartí un solo link");
  });

  it("offers the two ways in: create the dealership and see the demo", () => {
    render(<ProductLandingPage />);

    expect(hrefsOf("Crear tu concesionaria")).toEqual([
      "/signup",
      "/signup",
      "/signup",
    ]);
    expect(hrefsOf("Ver un ejemplo")).toEqual(["/demo", "/demo", "/demo"]);
  });

  it("explains the three steps of the product in order", () => {
    const { container } = render(<ProductLandingPage />);

    const steps = container.querySelector("ol");
    expect(steps).not.toBeNull();
    expect(steps?.children).toHaveLength(3);

    const titles = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual([
      "Creá tu concesionaria",
      "Publicá tus autos",
      "Compartí tu link",
    ]);
  });

  it("lists only features the product ships, and marks the marketplace one as pending", () => {
    render(<ProductLandingPage />);

    expect(
      screen.getByRole("heading", { name: "Lo que tenés desde el primer día" })
        .textContent,
    ).toBe("Lo que tenés desde el primer día");

    for (const feature of [
      "Catálogo con filtros",
      "Consultas registradas",
      "Botón de WhatsApp",
      "Publicaciones",
    ]) {
      expect(screen.getByText(feature)).toBeTruthy();
    }

    expect(screen.getByText("Próximamente")).toBeTruthy();
  });

  it("closes with the invitation and a way back into the account", () => {
    render(<ProductLandingPage />);

    expect(
      screen.getByRole("heading", {
        name: "Creá tu concesionaria y publicá tu primer auto",
      }).textContent,
    ).toBe("Creá tu concesionaria y publicá tu primer auto");

    expect(
      screen
        .getByRole("link", { name: "¿Ya tenés cuenta? Ingresá" })
        .getAttribute("href"),
    ).toBe("/admin/login");
  });

  it("is not a dealership site: no dealer identity and no structured data", () => {
    const { container } = render(<ProductLandingPage />);

    expect(container.querySelector("script")).toBeNull();
    // No WhatsApp float and no dealership catalogue: those live under `/{slug}`.
    expect(container.querySelector('a[href*="wa.me"]')).toBeNull();
    expect(container.querySelector('a[href*="/catalogo"]')).toBeNull();

    const text = container.textContent ?? "";
    expect(text).not.toContain(demo.identity.name);
    expect(text).not.toContain(demo.identity.contact.phoneRaw);
    expect(text).not.toContain(demo.identity.address.street);
  });
});
