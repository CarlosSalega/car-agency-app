// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Creating a car is the write that matters most in this slice (S5: "publishes a
 * car").
 *
 * Three things are pinned:
 *
 * 1. **A tenantless account cannot write.** It gets a 403 and nothing reaches the
 *    table — the account exists (sign-up, S4) but has no dealership yet (T5).
 * 2. **The row and its audit entry carry the caller's tenant.** Both, from the
 *    same value: a `Car` in one dealership with a `Log` row in another is an
 *    audit trail nobody can follow.
 * 3. **A brand from another dealership is not a valid choice**, so a collaborator
 *    cannot mount a car onto a catalogue they cannot see.
 */

const state = vi.hoisted(() => {
  const carFindFirst = vi.fn(async () => null);
  const brandFindFirst = vi.fn();
  const modelFindFirst = vi.fn();
  const sellerFindFirst = vi.fn();
  const carCreate = vi.fn(async (args: { data: Record<string, unknown> }) => ({
    id: "car-1",
    ...args.data,
  }));
  const logCreate = vi.fn(async () => ({}));

  const prisma = {
    car: { findFirst: carFindFirst, create: carCreate },
    brand: { findFirst: brandFindFirst },
    model: { findFirst: modelFindFirst },
    seller: { findFirst: sellerFindFirst },
    log: { create: logCreate },
    user: { findUnique: vi.fn() },
    tenant: { findMany: vi.fn(async () => [{ id: "tenant-1" }]) },
  };

  return {
    carFindFirst,
    brandFindFirst,
    modelFindFirst,
    sellerFindFirst,
    carCreate,
    logCreate,
    prisma,
    revalidateCars: vi.fn(),
    revalidateCar: vi.fn(),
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

vi.mock("@/lib/cache", () => ({
  revalidateCars: state.revalidateCars,
  revalidateCar: state.revalidateCar,
}));

import { POST } from "../route";

const valid = {
  title: "Peugeot 208 Allure 2021",
  brandId: "brand-1",
  modelId: "model-1",
  version: "Allure 1.6",
  color: "Gris",
  price: 18500000,
  year: 2021,
  kilometers: 42000,
  type: "HATCHBACK",
  fuelType: "GASOLINE",
  transmission: "AUTOMATIC",
  currency: "ARS",
  description: "Único dueño, service oficial al día.",
  images: ["tenant-1/car-1/a.webp"],
  paymentMethods: ["CONTADO"],
  status: "AVAILABLE",
};

function post(body: unknown = valid) {
  return POST(
    new NextRequest("http://localhost/api/cars", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  state.session.value = { user: { id: "owner-1", role: "OWNER" } };
  state.prisma.user.findUnique.mockResolvedValue({
    tenantId: "tenant-1",
    role: "OWNER",
  });
  state.brandFindFirst.mockResolvedValue({
    id: "brand-1",
    name: "Peugeot",
    tenantId: "tenant-1",
  });
  state.modelFindFirst.mockResolvedValue({
    id: "model-1",
    name: "208",
    tenantId: "tenant-1",
  });
  state.carFindFirst.mockResolvedValue(null);
});

describe("POST /api/cars", () => {
  it("rejects an anonymous request", async () => {
    state.session.value = null;

    const response = await post();

    expect(response.status).toBe(401);
    expect(state.carCreate).not.toHaveBeenCalled();
  });

  it("refuses an account that belongs to no dealership", async () => {
    state.prisma.user.findUnique.mockResolvedValue({
      tenantId: null,
      role: "OWNER",
    });

    const response = await post();

    expect(response.status).toBe(403);
    expect(state.carCreate).not.toHaveBeenCalled();
    expect(state.logCreate).not.toHaveBeenCalled();
  });

  it("stamps the caller's tenant on the car and on its audit row", async () => {
    const response = await post();

    expect(response.status).toBe(200);
    expect(state.carCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tenantId: "tenant-1" }),
      }),
    );
    expect(state.logCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "CREATE",
        entity: "Car",
        entityId: "car-1",
        tenantId: "tenant-1",
        userId: "owner-1",
      }),
    });
  });

  it("looks the brand, the model and the seller up inside the caller's dealership", async () => {
    state.sellerFindFirst.mockResolvedValue({ id: "seller-1", isActive: true });

    await post({ ...valid, sellerId: "seller-1" });

    expect(state.brandFindFirst).toHaveBeenCalledWith({
      where: { id: "brand-1", tenantId: "tenant-1" },
    });
    expect(state.modelFindFirst).toHaveBeenCalledWith({
      where: { id: "model-1", tenantId: "tenant-1" },
    });
    expect(state.sellerFindFirst).toHaveBeenCalledWith({
      where: { id: "seller-1", tenantId: "tenant-1" },
    });
  });

  it("answers 400 when the brand belongs to another dealership", async () => {
    state.brandFindFirst.mockResolvedValue(null);

    const response = await post();

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Marca o modelo no encontrados",
    });
    expect(state.carCreate).not.toHaveBeenCalled();
  });

  it("files a platform admin's car under the brand's dealership", async () => {
    state.session.value = { user: { id: "admin-1", role: "ADMIN" } };
    state.brandFindFirst.mockResolvedValue({
      id: "brand-1",
      name: "Peugeot",
      tenantId: "tenant-9",
    });
    state.modelFindFirst.mockResolvedValue({
      id: "model-1",
      name: "208",
      tenantId: "tenant-9",
    });

    await post();

    // Platform scope has no tenant of its own: the brand names one, so the car
    // lands in that dealership even with several in the database.
    expect(state.carCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tenantId: "tenant-9" }),
      }),
    );
    expect(state.logCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ tenantId: "tenant-9" }),
    });
  });

  it("generates a slug that is unique inside the caller's dealership", async () => {
    await post();

    expect(state.carFindFirst).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1", slug: expect.any(String) },
    });
  });
});
