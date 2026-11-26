// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * How the public lead POST decides which dealership a lead belongs to (T6/S5).
 *
 * The `Referer` header is not evidence, so the tenant comes from the form's
 * `tenantSlug` — server-rendered on the dealership's page — and the car
 * association is looked up inside that tenant. A crafted request can point the
 * endpoint at any ACTIVE dealership (inherent to a public, anonymous write),
 * but it cannot attach a car from another dealership: the tenant-scoped lookup
 * misses and the lead loses its subject.
 */
const state = vi.hoisted(() => {
  const leadCreate = vi.fn(
    async (_args: { data: Record<string, unknown> }) => ({
      id: "lead-1",
    }),
  );
  const carFindUnique = vi.fn(async (_args: unknown) => null);
  const slugs: Record<string, string> = {
    "autos-a": "tenant-a",
    "autos-b": "tenant-b",
  };
  return {
    leadCreate,
    carFindUnique,
    prisma: {
      lead: { create: leadCreate },
      car: { findUnique: carFindUnique },
    },
    getPublicTenantBySlug: vi.fn(async (slug: string) => {
      const id = slugs[slug.trim()];
      return id ? { id, slug: slug.trim() } : null;
    }),
    notifyNewLead: vi.fn(async () => ({ sent: true })),
  };
});

vi.mock("@/lib/db", () => ({ prisma: state.prisma }));
vi.mock("@/lib/tenants/public-tenant", () => ({
  getPublicTenantBySlug: state.getPublicTenantBySlug,
}));
vi.mock("@/lib/leads/notify", () => ({
  notifyNewLead: state.notifyNewLead,
}));

import { POST } from "../route";

let ip = 0;
function post(body: Record<string, unknown>, referer?: string) {
  ip += 1;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-forwarded-for": `203.0.113.${ip}`,
  };
  if (referer) headers.referer = referer;
  return POST(
    new NextRequest("http://localhost/api/leads", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}
const visitor = {
  name: "Ana Perez",
  phone: "+54 342 555 1234",
  email: "ana@example.com",
  message: "Hola",
  consent: true,
};

describe("public lead POST tenant resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("files the lead under the dealership the form names", async () => {
    const r = await post({ ...visitor, tenantSlug: "autos-a" });
    expect(r.status).toBe(201);
    expect(state.leadCreate.mock.calls[0][0].data.tenantId).toBe("tenant-a");
  });

  it("does not trust a Referer alone: without a body tenantSlug it refuses", async () => {
    const r = await post(visitor, "http://localhost/autos-b/catalogo");
    expect(r.status).toBe(400);
    expect(state.leadCreate).not.toHaveBeenCalled();
  });

  it("answers 400 for a slug that is not an ACTIVE tenant, and writes nothing", async () => {
    const r = await post({ ...visitor, tenantSlug: "no-existe" });
    expect(r.status).toBe(400);
    expect(state.leadCreate).not.toHaveBeenCalled();
  });

  it("cannot attach another dealership's car: the lookup is bound to the named tenant", async () => {
    // "peugeot-208" would belong to autos-a; the forged request names autos-b.
    const r = await post(
      { ...visitor, tenantSlug: "autos-b", carSlug: "peugeot-208" },
      "http://localhost/autos-a/x",
    );
    expect(r.status).toBe(201);
    expect(state.carFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId_slug: { tenantId: "tenant-b", slug: "peugeot-208" } },
      }),
    );
    // The lookup misses, so the lead is filed without a subject: spam into
    // autos-b's panel, never a misattribution of autos-a's inventory.
    expect(state.leadCreate.mock.calls[0][0].data.carId).toBeUndefined();
    expect(state.leadCreate.mock.calls[0][0].data.tenantId).toBe("tenant-b");
  });

  it("keeps the referer as display-only source, never as the tenant", async () => {
    // `Lead.source` is what the panel prints under an inquiry. It is a claim the
    // browser makes, so nothing security-relevant reads it: the tenant is the
    // form's `tenantSlug`, even when the referer names a different dealership.
    const r = await post(
      { ...visitor, tenantSlug: "autos-a" },
      "http://localhost/autos-b/catalogo?utm_source=instagram",
    );

    expect(r.status).toBe(201);

    const data = state.leadCreate.mock.calls[0][0].data;
    expect(data.tenantId).toBe("tenant-a");
    // Origin and path only: the query string is tracking data, and the column is
    // a short display string.
    expect(data.source).toBe("http://localhost/autos-b/catalogo");
  });
});
