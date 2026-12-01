import type { Role } from "@generated/prisma/client";

import { prisma } from "@/lib/db";

/**
 * Which dealership a request may read and write (S5, T6).
 *
 * Until now every tenant-owned row was stamped by a transitional resolver that
 * returned *the* tenant in the database. That was a placeholder with one
 * dealership; with a session-scoped panel the tenant is a fact about the caller,
 * and this module is the one place that decides it.
 *
 * Two scopes, and the difference is deliberate:
 *
 * - **`tenant`** — an OWNER or a COLLABORATOR. The `tenantId` comes from
 *   `User.tenantId` in the database, never from the session object: the session
 *   is better-auth's, it can be older than a write made in another tab (the
 *   wizard links the row after sign-in), and a stale tenant is a cross-tenant
 *   leak. Every query and every write is filtered by it.
 * - **`platform`** — an ADMIN, who has no `tenantId` by design (platform staff
 *   provision and support dealerships). Platform scope means "no `tenantId`
 *   filter": reads see every dealership, which is the seeded admin's reach
 *   today. It is expressed as the absence of a tenant, not as a magic tenant id,
 *   so `tenantWhere` can only ever widen a query to "all tenants" — it can never
 *   point at one dealership by accident.
 *
 * A caller that is neither platform staff nor attached to a dealership (the
 * window between sign-up, S4, and finishing the wizard, T5) gets `null`: a 403
 * at the route, not an empty list. Seeing nothing and being allowed to see
 * nothing are different answers and only one of them is true.
 */

export type TenantScope =
  | { readonly kind: "platform" }
  | { readonly kind: "tenant"; readonly tenantId: string };

/** The columns of the session user this module needs. */
export interface TenantCaller {
  readonly id: string;
  readonly role: Role;
}

/**
 * Shown when a tenantless non-admin calls a tenant-scoped route. Spanish like the
 * rest of the panel's copy; the tenantless account is a person, not a developer.
 */
export const TENANT_REQUIRED_MESSAGE =
  "Tu cuenta todavía no está asociada a una concesionaria.";

/**
 * Shown to platform staff who create dealership-owned data while more than one
 * dealership exists and the request does not say which one it belongs to. A
 * refusal is the only honest answer: picking one would file one dealership's
 * seller, review or link under another's name.
 */
export const TENANT_ANCHOR_REQUIRED_MESSAGE =
  "Elegí la concesionaria: hay más de una y el pedido no dice a cuál pertenece.";

/**
 * The caller's scope, or `null` when the account belongs to no dealership.
 *
 * The database read is what makes a revoked or corrected `User.tenantId` take
 * effect on the next request instead of when the session expires.
 */
export async function getTenantScope(
  caller: TenantCaller,
): Promise<TenantScope | null> {
  if (caller.role === "ADMIN") return { kind: "platform" };

  const user = await prisma.user.findUnique({
    where: { id: caller.id },
    select: { tenantId: true },
  });

  const tenantId = user?.tenantId ?? null;

  return tenantId === null ? null : { kind: "tenant", tenantId };
}

/**
 * The scope of an account read from its id alone.
 *
 * The upload pipeline hands the route an `Actor` (`{ id, role? }`) and not the
 * session, so the role has to come from the row. Same rules as
 * `getTenantScope`: an ADMIN is platform scope, everyone else is their tenant.
 */
export async function getTenantScopeForUser(
  userId: string,
): Promise<TenantScope | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, tenantId: true },
  });

  if (!user) return null;
  if (user.role === "ADMIN") return { kind: "platform" };

  return user.tenantId === null
    ? null
    : { kind: "tenant", tenantId: user.tenantId };
}

/**
 * The same scope, for a route that answers 403 rather than guessing.
 *
 * Returns the message to send instead of the scope when the account is
 * tenantless, so a call site cannot forget to check.
 */
export async function resolveTenantScope(
  caller: TenantCaller,
): Promise<{ ok: true; scope: TenantScope } | { ok: false; error: string }> {
  const scope = await getTenantScope(caller);

  return scope === null
    ? { ok: false, error: TENANT_REQUIRED_MESSAGE }
    : { ok: true, scope };
}

/**
 * The filter to spread into a `where`: empty for platform staff, the caller's
 * tenant otherwise.
 *
 * Returning `{}` instead of `undefined` keeps every call site the shape
 * `where: { ...tenantWhere(scope), /* the rest *\/ }`, which is one line at a
 * time and greppable. `tenantId?: string` matches what Prisma accepts, so the
 * spread is type-safe on every model that has the column.
 */
export function tenantWhere(scope: TenantScope): { tenantId?: string } {
  return scope.kind === "tenant" ? { tenantId: scope.tenantId } : {};
}

/** The caller's own tenant, or `null` for platform staff. */
export function scopeTenantId(scope: TenantScope): string | null {
  return scope.kind === "tenant" ? scope.tenantId : null;
}

/**
 * The tenant a **write** belongs to, or `null` when the request does not say.
 *
 * A dealership user's write is always their own tenant. Platform staff have no
 * home dealership, so their write needs one named:
 *
 * 1. `explicit` — the tenant of the row the write is about (the brand a car
 *    belongs to, the car being edited). This is the precise answer and the one
 *    the routes pass whenever the parent row is known.
 * 2. Otherwise, the platform's **only** dealership. The pilot runs with one
 *    (S2: single tenant first, scale later) and the seeded admin operates it, so
 *    this is what keeps their abilities unchanged. With several dealerships and
 *    nothing naming one, this returns `null` and the route answers with
 *    `TENANT_ANCHOR_REQUIRED_MESSAGE` instead of filing the row under a
 *    dealership the person never chose. A dealership switcher on the panel is
 *    the follow-up that removes this clause.
 */
export async function writeTenantId(
  scope: TenantScope,
  explicit?: string | null,
): Promise<string | null> {
  if (scope.kind === "tenant") return scope.tenantId;
  if (explicit) return explicit;

  const tenants = await prisma.tenant.findMany({
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 2,
  });

  return tenants.length === 1 ? tenants[0].id : null;
}
