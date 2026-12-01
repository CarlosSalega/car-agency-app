import { NextResponse, type NextRequest } from "next/server";

import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import {
  resolveTenantScope,
  tenantWhere,
  writeTenantId,
  TENANT_ANCHOR_REQUIRED_MESSAGE,
} from "@/lib/tenants/context";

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

    const links = await prisma.linkTreeLink.findMany({
      where: tenantWhere(resolved.scope),
      orderBy: [
        { category: "asc" },
        { sortOrder: "asc" },
        { createdAt: "asc" },
      ],
    });

    return NextResponse.json(links);
  } catch (error) {
    console.error("[LINKTREE] Error al obtener los enlaces:", error);
    return NextResponse.json(
      { error: "Error al obtener los enlaces" },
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

    const data = await request.json();

    const category = String(data.category ?? "").trim();
    if (category !== "CONTACT" && category !== "SOCIAL") {
      return NextResponse.json(
        { error: "Categoría inválida" },
        { status: 400 },
      );
    }

    const label = String(data.label ?? "").trim();
    const href = String(data.href ?? "").trim();
    const iconKeyRaw =
      data.iconKey === undefined || data.iconKey === null
        ? ""
        : String(data.iconKey).trim();
    const iconKey = iconKeyRaw.length ? iconKeyRaw : null;

    const sortOrder = Number.isFinite(Number(data.sortOrder))
      ? Number(data.sortOrder)
      : 0;
    const isActive =
      data.isActive === undefined || data.isActive === null
        ? true
        : Boolean(data.isActive);

    if (!label) {
      return NextResponse.json(
        { error: "El título es requerido" },
        { status: 400 },
      );
    }

    if (!href) {
      return NextResponse.json(
        { error: "El enlace es requerido" },
        { status: 400 },
      );
    }

    const resolved = await resolveTenantScope(session.user);

    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: 403 });
    }

    // A link belongs to one dealership's public page, so it is written into a
    // dealership: the caller's, or the platform's only one for platform staff.
    const tenantId = await writeTenantId(resolved.scope);

    if (tenantId === null) {
      return NextResponse.json(
        { error: TENANT_ANCHOR_REQUIRED_MESSAGE },
        { status: 409 },
      );
    }

    const link = await prisma.linkTreeLink.create({
      data: {
        tenantId,
        category,
        label,
        href,
        iconKey,
        sortOrder,
        isActive,
      },
    });

    await prisma.log.create({
      data: {
        action: "CREATE",
        entity: "LinkTreeLink",
        entityId: link.id,
        tenantId,
        userId: session.user.id,
      },
    });

    return NextResponse.json({
      success: true,
      link,
      message: "Enlace creado exitosamente",
    });
  } catch (error) {
    console.error("[LINKTREE] Error al crear el enlace:", error);
    return NextResponse.json(
      { error: "Error al crear el enlace" },
      { status: 500 },
    );
  }
}
