// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The dealership creation itself (T5), below HTTP.
 *
 * What has to hold, and why each one is a real defect if it breaks:
 *
 * 1. **One transaction.** A tenant row without the owner's `tenantId` is a
 *    dealership nobody owns; a `tenantId` without the row is a user pointing at
 *    nothing. Both writes land together or neither does.
 * 2. **A double submit is not a second dealership.** The browser retries, the
 *    user double-clicks, the request races itself — the caller who already has a
 *    tenant gets *that* tenant back instead of creating another one (and, with
 *    a different slug, a second public site nobody asked for).
 * 3. **A taken slug creates nothing.** `Tenant.slug` is globally unique and the
 *    link is the dealership's whole address, so the collision is reported in
 *    Spanish rather than surfaced as a 500.
 * 4. **The logo is recorded against the new tenant.** The wizard uploads before
 *    the row exists (it has no tenant to stamp yet), so the row is written here,
 *    in the same transaction, with the new id.
 */

type UserRow = { id: string; tenantId: string | null; role: string };
type TenantRow = Record<string, unknown> & { id: string; slug: string };

const state = vi.hoisted(() => {
  const db = {
    user: { id: "owner-1", tenantId: null as string | null, role: "OWNER" },
    tenants: [] as TenantRow[],
    uploads: [] as Record<string, unknown>[],
  };

  const uniqueViolation = () =>
    Object.assign(new Error("Unique constraint failed on the fields: (slug)"), {
      code: "P2002",
    });

  // The relation is read with a `select`, so the double answers with the three
  // columns the query asks for and nothing else.
  const tenantRow = (id: string | null) => {
    const row = db.tenants.find((candidate) => candidate.id === id);
    return row ? { id: row.id, slug: row.slug, name: row.name } : null;
  };

  const user = {
    // The owner and the dealership they point at come back in one read: the
    // wizard only ever needs to know whether the caller already has one.
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
      db.user.id === where.id
        ? {
            id: db.user.id,
            tenantId: db.user.tenantId,
            role: db.user.role,
            tenant: tenantRow(db.user.tenantId),
          }
        : null,
    ),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { tenantId: string };
      }) => {
        if (db.user.id !== where.id) throw new Error("user not found");
        db.user.tenantId = data.tenantId;
        return { id: db.user.id, tenantId: db.user.tenantId };
      },
    ),
  };

  const tenant = {
    findUnique: vi.fn(
      async ({ where }: { where: { slug?: string; id?: string } }) =>
        db.tenants.find((row) =>
          where.slug !== undefined
            ? row.slug === where.slug
            : row.id === where.id,
        ) ?? null,
    ),
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      if (db.tenants.some((row) => row.slug === data.slug)) {
        throw uniqueViolation();
      }
      const row = {
        id: `tenant-${db.tenants.length + 1}`,
        ...data,
      } as TenantRow;
      db.tenants.push(row);
      // Prisma returns only the selected columns; the double has to as well,
      // or a test would pass on data the query never asked for.
      return { id: row.id, slug: row.slug, name: row.name };
    }),
  };

  const imageUpload = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      db.uploads.push(data);
      return data;
    }),
  };

  const tx = { user, tenant, imageUpload };

  return {
    db,
    user,
    tenant,
    imageUpload,
    prisma: {
      user,
      tenant,
      $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: state.prisma }));

import { Role } from "@generated/prisma/enums";

import {
  createDealership,
  getCallerDealership,
  isDealershipSlugAvailable,
  onboardingGate,
} from "@/lib/tenants/onboarding";

const input = {
  slug: "autos-del-centro",
  name: "Autos del Centro",
  phone: "+5493425551234",
};

beforeEach(() => {
  vi.clearAllMocks();
  state.db.user.tenantId = null;
  state.db.tenants.length = 0;
  state.db.uploads.length = 0;
});

describe("onboardingGate", () => {
  it("sends a visitor with no session to the login", () => {
    expect(onboardingGate(null)).toEqual({
      kind: "redirect",
      to: "/admin/login",
    });
  });

  it("gives a signed-in owner with no dealership the wizard", () => {
    expect(onboardingGate({ role: Role.OWNER, tenantId: null })).toEqual({
      kind: "wizard",
    });
  });

  it("sends an owner who already has a dealership to the panel", () => {
    expect(onboardingGate({ role: Role.OWNER, tenantId: "tenant-1" })).toEqual({
      kind: "redirect",
      to: "/admin",
    });
  });

  it("never lets platform staff create a dealership through the wizard", () => {
    expect(onboardingGate({ role: Role.ADMIN, tenantId: null })).toEqual({
      kind: "redirect",
      to: "/admin",
    });
  });

  it("sends a collaborator somewhere else: a dealership has one owner", () => {
    expect(onboardingGate({ role: Role.COLLABORATOR, tenantId: null })).toEqual(
      { kind: "redirect", to: "/admin" },
    );
  });
});

describe("getCallerDealership", () => {
  it("answers null while the caller has not created one", async () => {
    expect(await getCallerDealership("owner-1")).toBeNull();
  });

  it("answers the dealership the caller's row points at", async () => {
    state.db.tenants.push({
      id: "tenant-1",
      slug: "autos-del-centro",
      name: "Autos del Centro",
    });
    state.db.user.tenantId = "tenant-1";

    expect(await getCallerDealership("owner-1")).toEqual({
      id: "tenant-1",
      slug: "autos-del-centro",
      name: "Autos del Centro",
    });
  });
});

describe("isDealershipSlugAvailable", () => {
  it("says yes when no tenant holds the slug", async () => {
    expect(await isDealershipSlugAvailable("autos-del-centro")).toBe(true);
  });

  it("says no when one does", async () => {
    state.db.tenants.push({
      id: "tenant-1",
      slug: "autos-del-centro",
      name: "x",
    });

    expect(await isDealershipSlugAvailable("autos-del-centro")).toBe(false);
  });
});

describe("createDealership", () => {
  it("writes the tenant and the owner's tenantId in one transaction", async () => {
    const outcome = await createDealership("owner-1", {
      ...input,
      brand: "#6ea8fe",
      logoKey: "car-agency-app/logos/abc123",
    });

    expect(outcome).toEqual({
      status: "created",
      tenant: {
        id: "tenant-1",
        slug: "autos-del-centro",
        name: "Autos del Centro",
      },
    });
    expect(state.prisma.$transaction).toHaveBeenCalledTimes(1);

    // Every column the wizard owns, and nothing else: the rest of the row is
    // null by default, which is what keeps a fresh dealership from inheriting
    // another one's address or hours.
    expect(state.tenant.create).toHaveBeenCalledWith({
      data: {
        slug: "autos-del-centro",
        name: "Autos del Centro",
        phone: "+5493425551234",
        whatsappPhone: "+5493425551234",
        brand: "#6ea8fe",
        brandForeground: "#121212",
        logoPath: "car-agency-app/logos/abc123",
      },
      select: { id: true, slug: true, name: true },
    });

    expect(state.user.update).toHaveBeenCalledWith({
      where: { id: "owner-1" },
      data: { tenantId: "tenant-1" },
    });

    expect(state.imageUpload.create).toHaveBeenCalledWith({
      data: {
        key: "car-agency-app/logos/abc123",
        tenantId: "tenant-1",
        userId: "owner-1",
      },
    });
  });

  it("creates a dealership with no colour and no logo", async () => {
    await createDealership("owner-1", input);

    expect(state.tenant.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        brand: null,
        brandForeground: null,
        logoPath: null,
      }),
      select: { id: true, slug: true, name: true },
    });
    expect(state.imageUpload.create).not.toHaveBeenCalled();
  });

  it("reports a taken slug in Spanish and creates nothing", async () => {
    state.db.tenants.push({
      id: "tenant-other",
      slug: "autos-del-centro",
      name: "Otra concesionaria",
    });

    expect(await createDealership("owner-1", input)).toEqual({
      status: "slug-taken",
    });
    expect(state.db.tenants).toHaveLength(1);
    expect(state.user.update).not.toHaveBeenCalled();
    expect(state.db.user.tenantId).toBeNull();
  });

  it("returns the existing dealership instead of creating a second one", async () => {
    state.db.tenants.push({
      id: "tenant-1",
      slug: "autos-del-centro",
      name: "Autos del Centro",
    });
    state.db.user.tenantId = "tenant-1";

    expect(await createDealership("owner-1", input)).toEqual({
      status: "existing",
      tenant: {
        id: "tenant-1",
        slug: "autos-del-centro",
        name: "Autos del Centro",
      },
    });
    expect(state.tenant.create).not.toHaveBeenCalled();
    expect(state.user.update).not.toHaveBeenCalled();
    expect(state.imageUpload.create).not.toHaveBeenCalled();
    expect(state.db.tenants).toHaveLength(1);
  });

  it("treats a race on the same slug as the same submit, not as a collision", async () => {
    // The other request won the insert between this one's read and its write.
    state.tenant.create.mockImplementationOnce(async () => {
      state.db.tenants.push({
        id: "tenant-1",
        slug: "autos-del-centro",
        name: "Autos del Centro",
      });
      state.db.user.tenantId = "tenant-1";
      throw Object.assign(new Error("Unique constraint failed"), {
        code: "P2002",
      });
    });

    expect(await createDealership("owner-1", input)).toEqual({
      status: "existing",
      tenant: {
        id: "tenant-1",
        slug: "autos-del-centro",
        name: "Autos del Centro",
      },
    });
    expect(state.db.tenants).toHaveLength(1);
  });

  it("refuses to invent an owner that does not exist", async () => {
    expect(await createDealership("ghost", input)).toEqual({
      status: "no-user",
    });
    expect(state.tenant.create).not.toHaveBeenCalled();
  });
});
