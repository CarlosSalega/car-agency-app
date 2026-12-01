import { prisma } from "@/lib/db";

/**
 * Transitional single-tenant resolver (S6: one dealership exists today).
 *
 * The schema is multi-tenant from day one, but route handlers do not know a
 * tenant from their request yet: T2 resolves it from the URL slug, T6 from the
 * session. Until those land, every write that needs a `tenantId` goes through
 * this function, which returns the only tenant in the database and refuses to
 * guess the moment there is more than one.
 *
 * Replacing a call to this function with real per-request resolution is the
 * whole job of T2/T6; no call site needs to change shape when that happens.
 */
export async function getActiveTenantId(): Promise<string> {
  const tenants = await prisma.tenant.findMany({
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });

  if (tenants.length === 0) {
    throw new Error(
      "No tenant exists in the database. Run the seed or create the first dealership.",
    );
  }

  if (tenants.length > 1) {
    throw new Error(
      `${tenants.length} tenants exist, but request-scoped tenant resolution is not built yet (T2/T6). This resolver only supports a single tenant.`,
    );
  }

  return tenants[0].id;
}
