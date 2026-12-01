import { NextResponse, type NextRequest } from "next/server";

import { revalidateBrands } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import {
  resolveTenantScope,
  tenantWhere,
  writeTenantId,
  TENANT_ANCHOR_REQUIRED_MESSAGE,
} from "@/lib/tenants/context";

/**
 * The catalogue's brands, scoped to the caller's dealership (T6).
 *
 * The list is ADMIN-only to write and session-scoped to read: a brand is
 * tenant-owned since T1, and the car form fetches this endpoint to build its
 * selects, so an unscoped read would list another dealership's catalogue into the
 * form (and, through the form, into the picker of a car they can then not save).
 */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const resolved = await resolveTenantScope(session.user);

    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: 403 });
    }

    const brands = await prisma.brand.findMany({
      where: tenantWhere(resolved.scope),
      orderBy: { name: "asc" },
      include: {
        models: {
          orderBy: { name: "asc" },
        },
      },
    });
    return NextResponse.json(brands);
  } catch (error) {
    console.error("[BRANDS] Error al obtener las marcas:", error);
    return NextResponse.json(
      { error: "Error al obtener las marcas" },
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

    const tenantId = await writeTenantId(resolved.scope);

    if (tenantId === null) {
      return NextResponse.json(
        { error: TENANT_ANCHOR_REQUIRED_MESSAGE },
        { status: 409 },
      );
    }

    const data = await request.json();
    if (!data.name?.trim()) {
      return NextResponse.json(
        { error: "El nombre de la marca es requerido" },
        { status: 400 },
      );
    }
    // The composite unique from T1 stays: a brand name is unique per dealership,
    // so the same name can exist in another one.
    const existingBrand = await prisma.brand.findUnique({
      where: { tenantId_name: { tenantId, name: data.name.trim() } },
    });
    if (existingBrand) {
      return NextResponse.json(
        { error: "Ya existe una marca con este nombre" },
        { status: 409 },
      );
    }
    const brand = await prisma.brand.create({
      data: {
        name: data.name.trim(),
        tenantId,
        createdById: session.user.id,
      },
      include: {
        models: {
          orderBy: { name: "asc" },
        },
      },
    });
    await prisma.log.create({
      data: {
        action: "CREATE",
        entity: "Brand",
        entityId: brand.id,
        tenantId,
        userId: session.user.id,
      },
    });
    revalidateBrands();
    return NextResponse.json({
      success: true,
      brand,
      message: "Marca creada exitosamente",
    });
  } catch (error) {
    console.error("[BRANDS] Error al crear la marca:", error);
    return NextResponse.json(
      { error: "Error al crear la marca" },
      { status: 500 },
    );
  }
}
