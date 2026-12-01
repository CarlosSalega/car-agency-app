import { type NextRequest, NextResponse } from "next/server";

import { revalidateBrands } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import {
  resolveTenantScope,
  tenantWhere,
  writeTenantId,
} from "@/lib/tenants/context";

/**
 * One brand, inside the caller's dealership (T6).
 *
 * The existence checks are scoped reads; a brand from another dealership is a
 * 404, never a row this route will edit or delete.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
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
    const { id } = await params;
    const data = await request.json();

    if (!data.name?.trim()) {
      return NextResponse.json(
        { error: "El nombre de la marca es requerido" },
        { status: 400 },
      );
    }

    const brand = await prisma.brand.findFirst({
      where: { id, ...tenantWhere(scope) },
      select: { id: true, tenantId: true },
    });

    if (!brand) {
      return NextResponse.json(
        { error: "Marca no encontrada" },
        { status: 404 },
      );
    }

    // The uniqueness check belongs to the brand's own dealership, which is the
    // caller's unless platform staff are editing it.
    const tenantId = await writeTenantId(scope, brand.tenantId);

    if (tenantId === null) {
      return NextResponse.json(
        { error: "Marca no encontrada" },
        { status: 404 },
      );
    }

    const existingBrand = await prisma.brand.findUnique({
      where: { tenantId_name: { tenantId, name: data.name.trim() } },
    });

    if (existingBrand && existingBrand.id !== id) {
      return NextResponse.json(
        { error: "Ya existe una marca con este nombre" },
        { status: 409 },
      );
    }

    const updated = await prisma.brand.update({
      where: { id },
      data: {
        name: data.name.trim(),
      },
      include: {
        models: {
          orderBy: { name: "asc" },
        },
      },
    });

    await prisma.log.create({
      data: {
        action: "UPDATE",
        entity: "Brand",
        entityId: updated.id,
        tenantId,
        userId: session.user.id,
      },
    });

    revalidateBrands();

    return NextResponse.json({
      success: true,
      brand: updated,
      message: "Marca actualizada exitosamente",
    });
  } catch (error) {
    console.error("[BRANDS] Error al actualizar la marca:", error);
    return NextResponse.json(
      { error: "Error al actualizar la marca" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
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
    const { id } = await params;

    const brand = await prisma.brand.findFirst({
      where: { id, ...tenantWhere(scope) },
      include: {
        _count: {
          select: {
            cars: true,
            models: true,
          },
        },
      },
    });

    if (!brand) {
      return NextResponse.json(
        { error: "Marca no encontrada" },
        { status: 404 },
      );
    }

    if (brand._count.cars > 0 || brand._count.models > 0) {
      return NextResponse.json(
        {
          error:
            "No se puede eliminar la marca porque tiene autos o modelos asociados",
        },
        { status: 400 },
      );
    }

    const tenantId = await writeTenantId(scope, brand.tenantId);

    await prisma.brand.delete({
      where: { id },
    });

    await prisma.log.create({
      data: {
        action: "DELETE",
        entity: "Brand",
        entityId: id,
        tenantId: tenantId ?? brand.tenantId,
        userId: session.user.id,
      },
    });

    revalidateBrands();

    return NextResponse.json({
      success: true,
      message: "Marca eliminada exitosamente",
    });
  } catch (error) {
    console.error("[BRANDS] Error al eliminar la marca:", error);
    return NextResponse.json(
      { error: "Error al eliminar la marca" },
      { status: 500 },
    );
  }
}
