import { redirect } from "next/navigation";

import { UsersTable } from "@/components/users";
import { prisma } from "@/lib/db";
import { requireTenantScope } from "@/lib/auth/tenant-scope";
import { tenantWhere } from "@/lib/tenants/context";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const { session, scope } = await requireTenantScope();

  if (session.user.role !== "ADMIN") {
    redirect("/admin");
  }

  const users = await prisma.user.findMany({
    where: tenantWhere(scope),
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      role: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: { cars: true },
      },
    },
  });

  return (
    <div className="bg-background min-h-screen">
      <div className="container mx-auto px-4 py-6">
        <UsersTable initialUsers={users} />
      </div>
    </div>
  );
}
