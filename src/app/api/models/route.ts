import { NextResponse, type NextRequest } from "next/server";

import { revalidateBrands, revalidateModels } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import {
  resolveTenantScope,
  tenantWhere,
  writeTenantId,
  TENANT_ANCHOR_REQUIRED_MESSAGE,
} from "@/lib/tenants/context";

/**
 * Models, scoped to the caller's dealership (T6).
 *
 * Same reasoning as the brands endpoint: the model is tenant-owned since T1 and
 * the car form reads this list.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const resolved = await resolveTenantScope(session.user);

    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const brandId = searchParams.get("brandId");

    const models = await prisma.model.findMany({
      where: {
        ...tenantWhere(resolved.scope),
        ...(brandId ? { brandId } : {}),
      },
      orderBy: { name: "asc" },
      include: { brand: true },
    });

    return NextResponse.json(models);
  } catch (error) {
    console.error("[MODELS] Error al obtener los modelos:", error);
    return NextResponse.json(
      { error: "Error al obtener los modelos" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const resolved = await resolveTenantScope(session.user);

    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: 403 });
    }

    const scope = resolved.scope;
    const data = await request.json();

    if (!data.name?.trim()) {
      return NextResponse.json(
        { error: "El nombre del modelo es requerido" },
        { status: 400 },
      );
    }

    if (!data.brandId?.trim()) {
      return NextResponse.json(
        { error: "La marca es requerida" },
        { status: 400 },
      );
    }

    // Scoped: a brand from another dealership does not exist for this caller.
    const brand = await prisma.brand.findFirst({
      where: { id: data.brandId, ...tenantWhere(scope) },
    });

    if (!brand) {
      return NextResponse.json(
        { error: "La marca no existe" },
        { status: 404 },
      );
    }

    // The brand is the anchor: a model belongs to the dealership of its brand.
    const tenantId = await writeTenantId(scope, brand.tenantId);

    if (tenantId === null) {
      return NextResponse.json(
        { error: TENANT_ANCHOR_REQUIRED_MESSAGE },
        { status: 409 },
      );
    }

    const existingModel = await prisma.model.findUnique({
      where: {
        tenantId_name_brandId: {
          tenantId,
          name: data.name.trim(),
          brandId: data.brandId,
        },
      },
    });

    if (existingModel) {
      return NextResponse.json(
        { error: "Ya existe un modelo con este nombre para esta marca" },
        { status: 409 },
      );
    }

    const model = await prisma.model.create({
      data: {
        name: data.name.trim(),
        tenantId,
        brandId: data.brandId,
        createdById: session.user.id,
      },
      include: { brand: true },
    });

    await prisma.log.create({
      data: {
        action: "CREATE",
        entity: "Model",
        entityId: model.id,
        tenantId,
        userId: session.user.id,
      },
    });

    revalidateModels();
    revalidateBrands();

    return NextResponse.json({ success: true, model });
  } catch (error) {
    console.error("[MODELS] Error al crear el modelo:", error);
    return NextResponse.json(
      { error: "Error al crear el modelo" },
      { status: 500 },
    );
  }
}
