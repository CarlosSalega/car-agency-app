import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The wizard, as a client of the two endpoints it owns.
 *
 * Three things matter and none of them are visible from the server tests:
 *
 * 1. **The link is built from the name but the person decides.** Typing a name
 *    fills the slug; typing a slug stops the syncing, so the address the
 *    dealership shares is never overwritten by a later rename.
 * 2. **Availability is asked while typing**, and the answer is Spanish copy, not
 *    a boolean the form renders raw.
 * 3. **A failed logo upload does not block the dealership.** The logo is
 *    optional, and losing it to a flaky request must not cost the account the
 *    only step that gives it a public site.
 */

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { DealershipWizard } from "@/components/onboarding/dealership-wizard";
import { BRAND_PRESETS } from "@/lib/tenants/brand-palette";

const fetchMock = vi.fn();

type Answer = { ok: boolean; json: () => Promise<unknown>; status?: number };

function json(body: unknown, ok = true): Answer {
  return { ok, status: ok ? 200 : 400, json: async () => body };
}

/** Routes the two endpoints the wizard calls, so each test states only its own. */
function serve({
  available = true,
  created = true,
  logo,
}: {
  available?: boolean;
  created?: boolean;
  logo?: Answer;
} = {}) {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/onboarding/slug")) {
      return json({ slug: "autos-del-centro", available });
    }

    if (url === "/api/onboarding/logo") {
      return (
        logo ??
        json({ success: true, key: "logos/abc123", url: "https://cdn/x.jpg" })
      );
    }

    if (url === "/api/onboarding" && init?.method === "POST") {
      return created
        ? json(
            { tenant: { slug: "autos-del-centro", name: "Autos del Centro" } },
            true,
          )
        : json({ error: "Ese link ya está en uso, elegí otro." }, false);
    }

    throw new Error(`unexpected fetch: ${url}`);
  });
}

function typeLabel(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillName(name = "Autos del Centro") {
  typeLabel("Nombre de la concesionaria", name);
}

function fillPhone(phone = "+54 9 342 555-1234") {
  typeLabel("Teléfono y WhatsApp", phone);
}

function submit() {
  fireEvent.click(
    screen.getByRole("button", { name: "Crear mi concesionaria" }),
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  push.mockClear();
  serve();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DealershipWizard", () => {
  it("asks for a name and a phone before calling the server", async () => {
    render(<DealershipWizard />);
    submit();

    expect(
      await screen.findByText("El nombre de la concesionaria es requerido"),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Ingresá el teléfono con el código de país, por ejemplo +5493425551234",
      ),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("builds the link from the name and shows it as the person types", async () => {
    render(<DealershipWizard />);
    fillName("Autos del Centro");

    const slug = screen.getByLabelText("Tu link") as HTMLInputElement;

    expect(slug.value).toBe("autos-del-centro");
    expect(await screen.findByText("Disponible")).toBeTruthy();
  });

  it("stops syncing the link once the person edits it", async () => {
    render(<DealershipWizard />);
    fillName("Autos del Centro");
    typeLabel("Tu link", "centro-autos");
    fillName("Autos del Centro Usados");

    expect((screen.getByLabelText("Tu link") as HTMLInputElement).value).toBe(
      "centro-autos",
    );
  });

  it("rejects a link that cannot be a URL and asks nobody", async () => {
    render(<DealershipWizard />);
    fillName("Autos del Centro");
    typeLabel("Tu link", "ab");

    expect(
      await screen.findByText("El link tiene que tener al menos 3 caracteres"),
    ).toBeTruthy();

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([url]) =>
          String(url).startsWith("/api/onboarding/slug"),
        ),
      ).toHaveLength(0);
    });
  });

  it("says the link is taken when the server already knows it", async () => {
    serve({ available: false });

    render(<DealershipWizard />);
    fillName("Autos del Centro");

    expect(
      await screen.findByText("No disponible: ese link ya está en uso"),
    ).toBeTruthy();
  });

  it("posts the dealership and lands on the shareable link", async () => {
    render(<DealershipWizard />);
    fillName();
    fillPhone();
    fireEvent.click(screen.getByLabelText(BRAND_PRESETS[0].label));
    submit();

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/onboarding/listo");
    });

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === "/api/onboarding" && (init as RequestInit)?.method === "POST",
    );

    expect(JSON.parse(String((post?.[1] as RequestInit).body))).toEqual({
      name: "Autos del Centro",
      phone: "+5493425551234",
      slug: "autos-del-centro",
      brand: BRAND_PRESETS[0].brand,
    });
  });

  it("keeps going without a logo when the upload fails", async () => {
    serve({ logo: json({ error: "UPLOAD_FAILED" }, false) });

    render(<DealershipWizard />);
    fillName();
    fillPhone();

    const file = new File(["x"], "logo.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Logo"), {
      target: { files: [file] },
    });

    expect(
      await screen.findByText(
        "No pudimos subir el logo. Podés crear tu concesionaria igual y agregarlo después.",
      ),
    ).toBeTruthy();

    submit();

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/onboarding/listo");
    });

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === "/api/onboarding" && (init as RequestInit)?.method === "POST",
    );

    expect(
      JSON.parse(String((post?.[1] as RequestInit).body)),
    ).not.toHaveProperty("logoKey");
  });
});
