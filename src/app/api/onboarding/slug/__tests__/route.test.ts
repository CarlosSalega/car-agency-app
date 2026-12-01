// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `GET /api/onboarding/slug` — the wizard's live "is this link free?".
 *
 * It exists so the person choosing their dealership's address learns it is taken
 * while typing instead of after a submit, but it is not a source of truth: the
 * create request decides, and it answers the collision itself. What this route
 * owes the form is a yes/no for a slug that could exist at all, and a Spanish
 * refusal for one that could not.
 */

const state = vi.hoisted(() => ({
  tenant: {
    findUnique: vi.fn(async ({ where }: { where: { slug: string } }) =>
      where.slug === "autos-del-centro"
        ? { id: "tenant-1", slug: "autos-del-centro" }
        : null,
    ),
  },
  session: {
    value: {
      userId: "owner-1",
      user: { id: "owner-1", role: "OWNER" },
    } as { userId: string; user: { id: string; role: string } } | null,
  },
}));

vi.mock("@/lib/db", () => ({ prisma: { tenant: state.tenant } }));

vi.mock("@/lib/auth", () => ({
  getSession: vi.fn(async () => state.session.value),
}));

import { GET } from "@/app/api/onboarding/slug/route";

function get(slug: string) {
  return GET(
    new NextRequest(
      `http://localhost/api/onboarding/slug?slug=${encodeURIComponent(slug)}`,
    ),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  state.session.value = {
    userId: "owner-1",
    user: { id: "owner-1", role: "OWNER" },
  };
});

describe("GET /api/onboarding/slug", () => {
  it("answers 401 without a session", async () => {
    state.session.value = null;

    expect((await get("autos-del-centro")).status).toBe(401);
    expect(state.tenant.findUnique).not.toHaveBeenCalled();
  });

  it("says a link nobody holds is available", async () => {
    const response = await get("autos-del-norte");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      slug: "autos-del-norte",
      available: true,
    });
  });

  it("says a taken link is not available", async () => {
    expect(await (await get("Autos del Centro")).json()).toEqual({
      slug: "autos-del-centro",
      available: false,
    });
  });

  it("answers 400 for a slug that cannot exist", async () => {
    const response = await get("ab");

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "El link tiene que tener al menos 3 caracteres",
    });
    expect(state.tenant.findUnique).not.toHaveBeenCalled();
  });
});
