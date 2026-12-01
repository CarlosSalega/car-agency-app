import type { Prisma } from "@generated/prisma/client";
import { hashPassword } from "better-auth/crypto";
import { type NextRequest, NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  resolveTenantScope,
  tenantWhere,
  writeTenantId,
  TENANT_ANCHOR_REQUIRED_MESSAGE,
} from "@/lib/tenants/context";

export async function GET(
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

    const { id } = await params;

    const user = await prisma.user.findUnique({
      where: { id, ...tenantWhere(resolved.scope) },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            cars: true,
            logs: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Usuario no encontrado" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("[USUARIO] Error al obtener el usuario:", error);
    return NextResponse.json(
      { error: "Error al obtener el usuario" },
      { status: 500 },
    );
  }
}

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

    const { id } = await params;
    const data = await request.json();

    if (!data.name?.trim()) {
      return NextResponse.json(
        { error: "El nombre es requerido" },
        { status: 400 },
      );
    }

    if (!data.email?.trim()) {
      return NextResponse.json(
        { error: "El email es requerido" },
        { status: 400 },
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(data.email)) {
      return NextResponse.json(
        { error: "El formato del email es inválido" },
        { status: 400 },
      );
    }

    // The e-mail is globally unique, so this check stays global; the row being
    // updated is the scoped one.
    const target = await prisma.user.findUnique({
      where: { id, ...tenantWhere(resolved.scope) },
      select: { id: true, tenantId: true },
    });

    if (!target) {
      return NextResponse.json(
        { error: "Usuario no encontrado" },
        { status: 404 },
      );
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        email: data.email.trim().toLowerCase(),
        NOT: { id },
      },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "Ya existe otro usuario con este email" },
        { status: 409 },
      );
    }

    const updateData: Prisma.UserUpdateInput = {
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      isActive: data.isActive !== undefined ? data.isActive : true,
      ...(data.role ? { role: data.role } : {}),
    };

    const newPassword = data.password?.trim();

    if (newPassword && newPassword.length < 8) {
      return NextResponse.json(
        { error: "La contraseña debe tener al menos 8 caracteres" },
        { status: 400 },
      );
    }

    // The audit entry follows the account, so platform staff editing a
    // dealership's user files the change under that dealership. Resolved
    // *before* the write: refusing after committing would leave an unaudited
    // change behind.
    const logTenantId = await writeTenantId(resolved.scope, target.tenantId);

    if (logTenantId === null) {
      return NextResponse.json(
        { error: TENANT_ANCHOR_REQUIRED_MESSAGE },
        { status: 409 },
      );
    }

    // One transaction: a password that fails to persist must not leave the
    // profile fields already updated.
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: updateData,
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (newPassword) {
        const password = await hashPassword(newPassword);

        // The credential row is what better-auth actually verifies against.
        // It is created on sign-up; this upsert covers a user that predates it.
        const { count } = await tx.account.updateMany({
          where: { userId: id, providerId: "credential" },
          data: { password },
        });

        if (count === 0) {
          await tx.account.create({
            data: {
              userId: id,
              accountId: id,
              providerId: "credential",
              password,
            },
          });
        }

        // A new password has to invalidate every session the old one opened,
        // otherwise an attacker holding a stolen session survives the change
        // that was supposed to lock them out. When an admin changes their own
        // password, the session that made this request is spared so the
        // response is not immediately followed by a logout.
        await tx.session.deleteMany({
          where: {
            userId: id,
            ...(id === session.user.id
              ? { NOT: { token: session.sessionToken } }
              : {}),
          },
        });
      }

      return updated;
    });

    await prisma.log.create({
      data: {
        action: "UPDATE",
        entity: "User",
        entityId: user.id,
        tenantId: logTenantId,
        userId: session.user.id,
      },
    });

    return NextResponse.json({
      success: true,
      user,
      message: "Usuario actualizado exitosamente",
    });
  } catch (error) {
    console.error("[USERS] Error al actualizar el usuario:", error);

    if (error instanceof Error && error.message.includes("Unique constraint")) {
      return NextResponse.json(
        { error: "Ya existe otro usuario con este email" },
        { status: 409 },
      );
    }

    if (
      error instanceof Error &&
      error.message.includes("Record to update not found")
    ) {
      return NextResponse.json(
        { error: "Usuario no encontrado" },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { error: "Error al actualizar el usuario" },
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

    const { id } = await params;

    const userToDelete = await prisma.user.findUnique({
      where: { id, ...tenantWhere(resolved.scope) },
    });

    if (!userToDelete) {
      return NextResponse.json(
        { error: "Usuario no encontrado" },
        { status: 404 },
      );
    }

    if (id === session.user.id) {
      return NextResponse.json(
        { error: "No puedes desactivar tu propio usuario" },
        { status: 400 },
      );
    }

    if (!userToDelete.isActive) {
      return NextResponse.json({
        success: true,
        message: "Usuario desactivado exitosamente",
      });
    }

    // Resolved before the deactivation: the audit row is the record that the
    // account was turned off, so it cannot be the thing that fails afterwards.
    const logTenantId = await writeTenantId(
      resolved.scope,
      userToDelete.tenantId,
    );

    if (logTenantId === null) {
      return NextResponse.json(
        { error: TENANT_ANCHOR_REQUIRED_MESSAGE },
        { status: 409 },
      );
    }

    await prisma.user.update({
      where: { id },
      data: { isActive: false },
    });

    await prisma.log.create({
      data: {
        action: "DELETE",
        entity: "User",
        entityId: id,
        tenantId: logTenantId,
        userId: session.user.id,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Usuario desactivado exitosamente",
    });
  } catch (error) {
    console.error("[USUARIO] Error al desactivar el usuario:", error);

    if (
      error instanceof Error &&
      error.message.includes("Record to update not found")
    ) {
      return NextResponse.json(
        { error: "Usuario no encontrado" },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { error: "Error al desactivar el usuario" },
      { status: 500 },
    );
  }
}
