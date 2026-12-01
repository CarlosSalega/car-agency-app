// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `POST /api/onboarding` — the one request that turns a sign-up into a
 * dealership (S4, S5).
 *
 * This is the seam a hostile client reaches, so the negative controls are the
 * point: no session writes nothing, platform staff cannot use it, an invalid
 * payload writes nothing, and a taken link answers in Spanish instead of a 500.
 * The two behaviours the browser depends on are pinned here too — a double
 * submit returns the same dealership, and the successful call sets both rows in
 * one transaction.
 */

type TenantRow = Record<string, unknown> & { id: string; slug: string };

const state = vi.hoisted(() => {
  const db = {
    user: { id: "owner-1", tenantId: null as string | null, role: "OWNER" },
    tenants: [] as TenantRow[],
    uploads: [] as Record<string, unknown>[],
  };

  // The relation is read with a `select`, so the double answers with the three
  // columns the query asks for and nothing else.
  const tenantRow = (id: string | null) => {
    const row = db.tenants.find((candidate) => candidate.id === id);
    return row ? { id: row.id, slug: row.slug, name: row.name } : null;
  };

  const user = {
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
        db.user.tenantId = data.tenantId;
        return { id: where.id, tenantId: data.tenantId };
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
        throw Object.assign(new Error("Unique constraint failed"), {
          code: "P2002",
        });
      }
      const row = {
        id: `tenant-${db.tenants.length + 1}`,
        ...data,
      } as TenantRow;
      db.tenants.push(row);
      // Only the selected columns, like Prisma. The store keeps the whole row.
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
    session: {
      value: {
        userId: "owner-1",
        user: { id: "owner-1", role: "OWNER" },
      } as { userId: string; user: { id: string; role: string } } | null,
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: state.prisma }));

vi.mock("@/lib/auth", () => ({
  getSession: vi.fn(async () => state.session.value),
}));

import { POST } from "@/app/api/onboarding/route";

const valid = {
  name: "Autos del Centro",
  phone: "+5493425551234",
  slug: "autos-del-centro",
  brand: "#6ea8fe",
  logoKey: "car-agency-app/logos/abc123",
};

function post(body: unknown) {
  return POST(
    new NextRequest("http://localhost/api/onboarding", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  state.db.user.tenantId = null;
  state.db.user.role = "OWNER";
  state.db.tenants.length = 0;
  state.db.uploads.length = 0;
  state.session.value = {
    userId: "owner-1",
    user: { id: "owner-1", role: "OWNER" },
  };
});

describe("POST /api/onboarding", () => {
  it("answers 401 and writes nothing without a session", async () => {
    state.session.value = null;

    const response = await post(valid);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "No autenticado" });
    expect(state.tenant.create).not.toHaveBeenCalled();
    expect(state.user.update).not.toHaveBeenCalled();
  });

  it("answers 403 to platform staff: an admin has no dealership to create", async () => {
    state.session.value = {
      userId: "owner-1",
      user: { id: "owner-1", role: "ADMIN" },
    };

    const response = await post(valid);

    expect(response.status).toBe(403);
    expect(state.tenant.create).not.toHaveBeenCalled();
  });

  it("answers 400 and writes nothing when the payload is invalid", async () => {
    const response = await post({ ...valid, slug: "Autos del Centro!" });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("minúsculas");
    expect(state.tenant.create).not.toHaveBeenCalled();
  });

  it("creates the tenant, links the owner and records the logo", async () => {
    const response = await post(valid);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      tenant: { slug: "autos-del-centro", name: "Autos del Centro" },
    });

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
    expect(state.db.user.tenantId).toBe("tenant-1");
    expect(state.db.uploads).toEqual([
      {
        key: "car-agency-app/logos/abc123",
        tenantId: "tenant-1",
        userId: "owner-1",
      },
    ]);
  });

  it("answers 409 with the Spanish 'en uso' message and creates nothing", async () => {
    state.db.tenants.push({
      id: "tenant-other",
      slug: "autos-del-centro",
      name: "Otra concesionaria",
    });

    const response = await post(valid);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "Ese link ya está en uso, elegí otro.",
    });
    expect(state.db.tenants).toHaveLength(1);
    expect(state.db.user.tenantId).toBeNull();
    expect(state.user.update).not.toHaveBeenCalled();
  });

  it("is idempotent: a double submit returns the same dealership", async () => {
    const first = await post(valid);
    const second = await post(valid);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({
      tenant: { slug: "autos-del-centro", name: "Autos del Centro" },
    });
    expect(state.db.tenants).toHaveLength(1);
    expect(state.tenant.create).toHaveBeenCalledTimes(1);
  });
});
