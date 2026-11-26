import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Pins the public tenant lookup (S3, S7).
 *
 * The URL segment is the only thing an anonymous visitor controls, so this
 * function is the whole access rule: it answers with the tenant the slug names,
 * and it answers `null` — never a fallback — when the slug is unknown, empty or
 * belongs to a suspended dealership. A fallback here is a dealership's page
 * showing another dealership's name, phone and address.
 */

const state = vi.hoisted(() => {
  const tenantFindFirst = vi.fn();
  const tenantFindMany = vi.fn();

  return {
    tenantFindFirst,
    tenantFindMany,
    prisma: {
      tenant: { findFirst: tenantFindFirst, findMany: tenantFindMany },
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: state.prisma }));

import { getPublicTenantBySlug, getPublicTenantSlugs } from "../public-tenant";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("resolving a dealership from its public URL segment", () => {
  it("looks it up by slug and only accepts an active tenant", async () => {
    state.tenantFindFirst.mockResolvedValue({ id: "tenant-1", slug: "demo" });

    await expect(getPublicTenantBySlug("demo")).resolves.toEqual({
      id: "tenant-1",
      slug: "demo",
    });

    expect(state.tenantFindFirst).toHaveBeenCalledWith({
      where: { slug: "demo", status: "ACTIVE" },
    });
  });

  it("answers null for an unknown slug instead of guessing one", async () => {
    state.tenantFindFirst.mockResolvedValue(null);

    await expect(getPublicTenantBySlug("no-existe")).resolves.toBeNull();
  });

  it("does not hit the database for an empty segment", async () => {
    await expect(getPublicTenantBySlug("   ")).resolves.toBeNull();

    expect(state.tenantFindFirst).not.toHaveBeenCalled();
  });

  it("lists the slugs of the tenants that have a public site", async () => {
    state.tenantFindMany.mockResolvedValue([{ slug: "demo" }, { slug: "sur" }]);

    await expect(getPublicTenantSlugs()).resolves.toEqual(["demo", "sur"]);

    expect(state.tenantFindMany).toHaveBeenCalledWith({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { slug: true },
    });
  });
});
