// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * One car, through the panel's own endpoints (T6).
 *
 * The case this file exists for: a dealership's user naming another
 * dealership's car. It must answer exactly what a missing id answers — a 404 —
 * because "este auto existe pero no es tuyo" tells one dealership what another
 * one has in stock. `canManageCar` cannot do this job: it answers "did you create
 * this car", and a car created by nobody (`userId: null`) is every ADMIN's, not
 * every tenant's.
 *
 * Platform staff keep the reach they had: their scope carries no tenant, so the
 * same request with an ADMIN session reads and edits any dealership's car.
 */

const state = vi.hoisted(() => {
  const carFindFirst = vi.fn();
  const brandFindFirst = vi.fn();
  const modelFindFirst = vi.fn();
  const sellerFindFirst = vi.fn();
  const carUpdate = vi.fn(async (args: { data: Record<string, unknown> }) => ({
    id: "car-1",
    ...args.data,
  }));
  const logCreate = vi.fn(async () => ({}));

  const prisma = {
    car: { findFirst: carFindFirst, update: carUpdate },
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
    carUpdate,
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
  canManageCar: (
    car: { userId: string | null },
    user: { id: string; role: string },
  ) => user.role === "ADMIN" || car.userId === user.id,
  CAR_FORBIDDEN_MESSAGE: "No tienes permiso para editar este vehículo",
}));

vi.mock("@/lib/cache", () => ({
  revalidateCars: state.revalidateCars,
  revalidateCar: state.revalidateCar,
}));

vi.mock("@/lib/images/image-service", () => ({
  ImageService: { delete: vi.fn(async () => undefined) },
}));

import { DELETE, GET, PUT } from "../route";

const params = { params: Promise.resolve({ id: "car-1" }) };

const storedCar = {
  id: "car-1",
  tenantId: "tenant-1",
  userId: "owner-1",
  deletedAt: null,
  images: [],
};

const updateBody = {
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

function request(method: string, body?: unknown) {
  return new NextRequest("http://localhost/api/cars/car-1", {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  state.session.value = { user: { id: "owner-1", role: "OWNER" } };
  state.prisma.user.findUnique.mockResolvedValue({
    tenantId: "tenant-1",
    role: "OWNER",
  });
  state.carFindFirst.mockResolvedValue(storedCar);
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
});

describe("GET /api/cars/[id]", () => {
  it("rejects an anonymous request", async () => {
    state.session.value = null;

    const response = await GET(request("GET"), params);

    expect(response.status).toBe(401);
    expect(state.carFindFirst).not.toHaveBeenCalled();
  });

  it("refuses an account that belongs to no dealership", async () => {
    state.prisma.user.findUnique.mockResolvedValue({
      tenantId: null,
      role: "OWNER",
    });

    const response = await GET(request("GET"), params);

    expect(response.status).toBe(403);
    expect(state.carFindFirst).not.toHaveBeenCalled();
  });

  it("reads the car inside the caller's dealership", async () => {
    state.carFindFirst.mockResolvedValue({
      ...storedCar,
      brand: {},
      model: {},
    });

    const response = await GET(request("GET"), params);

    expect(response.status).toBe(200);
    expect(state.carFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "car-1", deletedAt: null, tenantId: "tenant-1" },
      }),
    );
  });

  it("answers 404 for another dealership's car", async () => {
    // What the database returns for an id that exists somewhere else: the query
    // carries the filter, so this is what it yields.
    state.carFindFirst.mockResolvedValue(null);

    const response = await GET(request("GET"), params);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Auto no encontrado" });
  });

  it("lets platform staff read any dealership's car", async () => {
    state.session.value = { user: { id: "admin-1", role: "ADMIN" } };
    state.carFindFirst.mockResolvedValue({
      ...storedCar,
      brand: {},
      model: {},
    });

    const response = await GET(request("GET"), params);

    expect(response.status).toBe(200);
    expect(state.carFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "car-1", deletedAt: null } }),
    );
  });
});

describe("PUT /api/cars/[id]", () => {
  it("refuses an account that belongs to no dealership", async () => {
    state.prisma.user.findUnique.mockResolvedValue({
      tenantId: null,
      role: "OWNER",
    });

    const response = await PUT(request("PUT", updateBody), params);

    expect(response.status).toBe(403);
    expect(state.carUpdate).not.toHaveBeenCalled();
  });

  it("updates a car of the caller's dealership and audits it there", async () => {
    const response = await PUT(request("PUT", updateBody), params);

    expect(response.status).toBe(200);
    expect(state.carFindFirst).toHaveBeenCalledWith({
      where: { id: "car-1", tenantId: "tenant-1" },
    });
    expect(state.logCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "UPDATE",
        entityId: "car-1",
        tenantId: "tenant-1",
      }),
    });
  });

  it("answers 404 for another dealership's car", async () => {
    state.carFindFirst.mockResolvedValue(null);

    const response = await PUT(request("PUT", updateBody), params);

    expect(response.status).toBe(404);
    expect(state.carUpdate).not.toHaveBeenCalled();
  });

  it("refuses a brand from another dealership", async () => {
    state.brandFindFirst.mockResolvedValue(null);

    const response = await PUT(request("PUT", updateBody), params);

    expect(response.status).toBe(400);
    expect(state.brandFindFirst).toHaveBeenCalledWith({
      where: { id: "brand-1", tenantId: "tenant-1" },
    });
    expect(state.carUpdate).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/cars/[id]", () => {
  it("refuses an account that belongs to no dealership", async () => {
    state.prisma.user.findUnique.mockResolvedValue({
      tenantId: null,
      role: "OWNER",
    });

    const response = await DELETE(request("DELETE"), params);

    expect(response.status).toBe(403);
    expect(state.carUpdate).not.toHaveBeenCalled();
  });

  it("answers 404 for another dealership's car", async () => {
    state.carFindFirst.mockResolvedValue(null);

    const response = await DELETE(request("DELETE"), params);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "Vehículo no encontrado",
    });
    expect(state.carUpdate).not.toHaveBeenCalled();
  });

  it("soft-deletes inside the caller's dealership and audits it there", async () => {
    const response = await DELETE(request("DELETE"), params);

    expect(response.status).toBe(200);
    expect(state.carFindFirst).toHaveBeenCalledWith({
      where: { id: "car-1", tenantId: "tenant-1" },
    });
    expect(state.logCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "DELETE",
        entityId: "car-1",
        tenantId: "tenant-1",
      }),
    });
  });

  it("audits a platform admin's delete under the car's own dealership", async () => {
    state.session.value = { user: { id: "admin-1", role: "ADMIN" } };

    const response = await DELETE(request("DELETE"), params);

    expect(response.status).toBe(200);
    expect(state.logCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ tenantId: "tenant-1" }),
    });
  });
});
