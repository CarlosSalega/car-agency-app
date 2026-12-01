import { NextRequest, NextResponse } from "next/server";

import { generateSlugBase, generateUniqueSlug } from "@/lib/cars/slug";
import { revalidateCar, revalidateCars } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import {
  resolveTenantScope,
  tenantWhere,
  writeTenantId,
  TENANT_ANCHOR_REQUIRED_MESSAGE,
} from "@/lib/tenants/context";
import { carSchema } from "@/lib/validations/car";
import type { CreateCarPayload } from "@/types/car-form";

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    // Whoever creates a car creates it inside their own dealership; platform
    // staff have none and the car's brand names theirs (T6).
    const resolved = await resolveTenantScope(session.user);

    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: 403 });
    }

    const scope = resolved.scope;
    const body = await request.json();

    const parsed = carSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const data: CreateCarPayload = parsed.data;

    // Scoped lookups, not `findUnique`: a brand or a model from another
    // dealership must fail exactly like one that does not exist.
    const brand = await prisma.brand.findFirst({
      where: { id: data.brandId, ...tenantWhere(scope) },
    });
    const model = await prisma.model.findFirst({
      where: { id: data.modelId, ...tenantWhere(scope) },
    });

    if (!brand || !model) {
      return NextResponse.json(
        { error: "Marca o modelo no encontrados" },
        { status: 400 },
      );
    }

    if (data.sellerId) {
      const seller = await prisma.seller.findFirst({
        where: { id: data.sellerId, ...tenantWhere(scope) },
      });

      if (!seller || !seller.isActive) {
        return NextResponse.json(
          { error: "Vendedor no encontrado" },
          { status: 400 },
        );
      }
    }

    // The brand is the anchor: it belongs to one dealership, so the car does too.
    const tenantId = await writeTenantId(scope, brand.tenantId);

    if (tenantId === null) {
      return NextResponse.json(
        { error: TENANT_ANCHOR_REQUIRED_MESSAGE },
        { status: 409 },
      );
    }

    const slug = await generateUniqueSlug(
      generateSlugBase(
        brand.name,
        model.name,
        data.version ?? "",
        Number(data.year),
        Number(data.kilometers),
      ),
      tenantId,
    );

    const car = await prisma.car.create({
      data: {
        title: data.title,
        slug,
        tenantId,
        brandId: data.brandId,
        modelId: data.modelId,
        sellerId: data.sellerId ?? null,
        version: data.version,
        color: data.color,
        year: Number(data.year),
        kilometers: Number(data.kilometers),
        type: data.type,
        fuelType: data.fuelType,
        transmission: data.transmission,
        price: Number(data.price),
        currency: data.currency,
        description: data.description,
        status: data.status,
        paymentMethods: Array.isArray(data.paymentMethods)
          ? data.paymentMethods
          : [],
        images: Array.isArray(data.images) ? data.images : [],
        userId: session.user.id,
      },
    });

    await prisma.log.create({
      data: {
        action: "CREATE",
        entity: "Car",
        entityId: car.id,
        tenantId,
        userId: session.user.id,
      },
    });

    revalidateCars();
    revalidateCar(car.id);

    return NextResponse.json({ success: true, car });
  } catch (error) {
    console.error("Error creating car:", error);

    if (error instanceof Error) {
      if (error.message.includes("unique constraint")) {
        return NextResponse.json(
          {
            error:
              "Ese slug o patente ya existe. Intenta con valores diferentes.",
          },
          { status: 400 },
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { error: "Error al crear el auto" },
      { status: 500 },
    );
  }
}
