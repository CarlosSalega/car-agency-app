import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The one place that decides which dealership a request may touch (S5, T6).
 *
 * Every route's scoping is a call to these three functions, so the rules are
 * pinned here, once, instead of thirty times through mocked Prisma calls:
 *
 * - who a request belongs to (the session's role, the database's tenant),
 * - what that means for a filter (a tenant, or no filter at all),
 * - and where a **write** lands when the caller is platform staff.
 *
 * The platform fallback is the subtle one and it is asserted from both sides: a
 * single dealership is the platform's implicit write target (the pilot's only
 * one), and two dealerships make the answer `null` instead of a guess.
 */

const state = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  tenantFindMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: state.userFindUnique },
    tenant: { findMany: state.tenantFindMany },
  },
}));

import {
  getTenantScope,
  getTenantScopeForUser,
  resolveTenantScope,
  scopeTenantId,
  TENANT_REQUIRED_MESSAGE,
  tenantWhere,
  writeTenantId,
} from "../context";

beforeEach(() => {
  vi.resetAllMocks();
  state.userFindUnique.mockResolvedValue({
    tenantId: "tenant-1",
    role: "OWNER",
  });
  state.tenantFindMany.mockResolvedValue([{ id: "tenant-only" }]);
});

describe("getTenantScope", () => {
  it("gives platform staff a scope with no tenant, without reading the database", async () => {
    const scope = await getTenantScope({ id: "admin-1", role: "ADMIN" });

    expect(scope).toEqual({ kind: "platform" });
    // A platform admin's reach must not depend on what a row says today.
    expect(state.userFindUnique).not.toHaveBeenCalled();
  });

  it("reads the tenant from the row, not from the session", async () => {
    const scope = await getTenantScope({ id: "owner-1", role: "OWNER" });

    expect(scope).toEqual({ kind: "tenant", tenantId: "tenant-1" });
    expect(state.userFindUnique).toHaveBeenCalledWith({
      where: { id: "owner-1" },
      select: { tenantId: true },
    });
  });

  it("scopes a collaborator the same way", async () => {
    state.userFindUnique.mockResolvedValue({
      tenantId: "tenant-2",
      role: "COLLABORATOR",
    });

    await expect(
      getTenantScope({ id: "collab-1", role: "COLLABORATOR" }),
    ).resolves.toEqual({ kind: "tenant", tenantId: "tenant-2" });
  });

  it("refuses an account with no dealership", async () => {
    state.userFindUnique.mockResolvedValue({ tenantId: null, role: "OWNER" });

    await expect(
      getTenantScope({ id: "owner-1", role: "OWNER" }),
    ).resolves.toBeNull();
  });

  it("refuses an account whose row is gone", async () => {
    state.userFindUnique.mockResolvedValue(null);

    await expect(
      getTenantScope({ id: "ghost-1", role: "OWNER" }),
    ).resolves.toBeNull();
  });

  it("answers the route's 403 with the message, not with a scope", async () => {
    state.userFindUnique.mockResolvedValue({ tenantId: null, role: "OWNER" });

    await expect(
      resolveTenantScope({ id: "owner-1", role: "OWNER" }),
    ).resolves.toEqual({ ok: false, error: TENANT_REQUIRED_MESSAGE });
  });

  it("reads the role from the row when there is no session object (uploads)", async () => {
    state.userFindUnique.mockResolvedValue({ role: "ADMIN", tenantId: null });

    await expect(getTenantScopeForUser("admin-1")).resolves.toEqual({
      kind: "platform",
    });
  });

  it("refuses an uploader with no dealership", async () => {
    state.userFindUnique.mockResolvedValue({ role: "OWNER", tenantId: null });

    await expect(getTenantScopeForUser("owner-1")).resolves.toBeNull();
  });
});

describe("tenantWhere", () => {
  it("filters by tenant for a dealership user", () => {
    expect(tenantWhere({ kind: "tenant", tenantId: "tenant-1" })).toEqual({
      tenantId: "tenant-1",
    });
  });

  it("applies no filter for platform staff", () => {
    expect(tenantWhere({ kind: "platform" })).toEqual({});
  });

  it("exposes the caller's own tenant and nothing for platform staff", () => {
    expect(scopeTenantId({ kind: "tenant", tenantId: "tenant-1" })).toBe(
      "tenant-1",
    );
    expect(scopeTenantId({ kind: "platform" })).toBeNull();
  });
});

describe("writeTenantId", () => {
  it("always writes inside the caller's own dealership", async () => {
    await expect(
      writeTenantId({ kind: "tenant", tenantId: "tenant-1" }, "tenant-other"),
    ).resolves.toBe("tenant-1");

    expect(state.tenantFindMany).not.toHaveBeenCalled();
  });

  it("anchors a platform write to the tenant the request named", async () => {
    await expect(writeTenantId({ kind: "platform" }, "tenant-7")).resolves.toBe(
      "tenant-7",
    );

    expect(state.tenantFindMany).not.toHaveBeenCalled();
  });

  it("anchors a platform write to the only dealership", async () => {
    await expect(writeTenantId({ kind: "platform" })).resolves.toBe(
      "tenant-only",
    );
  });

  it("refuses to guess between dealerships", async () => {
    state.tenantFindMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);

    await expect(writeTenantId({ kind: "platform" })).resolves.toBeNull();
  });

  it("refuses when the platform has no dealership at all", async () => {
    state.tenantFindMany.mockResolvedValue([]);

    await expect(writeTenantId({ kind: "platform" })).resolves.toBeNull();
  });
});
