// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The brands endpoint is the car form's picker (T6).
 *
 * It used to be public and unfiltered. Both halves are defects now: a brand is
 * tenant-owned since T1, so an unscoped list shows one dealership the catalogue of
 * another, and an unauthenticated one lets anybody enumerate it.
 *
 * The three scopes the slice defines are asserted here: a dealership's staff see
 * their own rows, platform staff see every dealership's, and an account with no
 * dealership gets a 403 instead of a list.
 */

const state = vi.hoisted(() => {
  const brandFindMany = vi.fn(async () => []);

  const prisma = {
    brand: { findMany: brandFindMany },
    user: { findUnique: vi.fn() },
    tenant: { findMany: vi.fn(async () => [{ id: "tenant-1" }]) },
  };

  return {
    brandFindMany,
    prisma,
    session: {
      value: { user: { id: "owner-1", role: "OWNER" } } as {
        user: { id: string; role: string };
      } | null,
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: state.prisma }));

vi.mock("@/lib/auth", () => ({
  getSession: vi.fn(async () => state.session.value),
}));

vi.mock("@/lib/cache", () => ({ revalidateBrands: vi.fn() }));

import { GET } from "../route";

beforeEach(() => {
  vi.clearAllMocks();
  state.session.value = { user: { id: "owner-1", role: "OWNER" } };
  state.prisma.user.findUnique.mockResolvedValue({
    tenantId: "tenant-1",
    role: "OWNER",
  });
});

describe("GET /api/brands", () => {
  it("rejects an anonymous request", async () => {
    state.session.value = null;

    const response = await GET();

    expect(response.status).toBe(401);
    expect(state.brandFindMany).not.toHaveBeenCalled();
  });

  it("refuses an account that belongs to no dealership", async () => {
    state.prisma.user.findUnique.mockResolvedValue({
      tenantId: null,
      role: "OWNER",
    });

    const response = await GET();

    expect(response.status).toBe(403);
    expect(state.brandFindMany).not.toHaveBeenCalled();
  });

  it("lists only the caller's dealership's brands", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(state.brandFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tenantId: "tenant-1" } }),
    );
  });

  it("lists every dealership's brands for platform staff", async () => {
    state.session.value = { user: { id: "admin-1", role: "ADMIN" } };

    const response = await GET();

    expect(response.status).toBe(200);
    expect(state.brandFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {} }),
    );
  });
});
