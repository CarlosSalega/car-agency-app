import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminLoadingFallback, AdminShell } from "@/components/admin";
import { getSession } from "@/lib/auth";
import { getCallerDealership, onboardingGate } from "@/lib/tenants/onboarding";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") || "";
  const isLoginPage =
    pathname === "/admin/login" || pathname.startsWith("/admin/login/");

  const session = await getSession();

  if (!session) {
    if (!isLoginPage) {
      redirect("/admin/login");
    }

    // Returned before the shell, so the login page has no sidebar. The
    // `x-pathname` special case and the cookie exemption in `proxy.ts` both
    // still apply.
    return children;
  }

  if (isLoginPage) {
    redirect("/admin");
  }

  /**
   * A self-serve sign-up (S4) creates an owner **before** the dealership exists,
   * so the first request to `/admin` can belong to an account with no tenant. The
   * panel is tenant-scoped (T6): every page queries with `requireTenantScope`,
   * which answers a tenantless account with this same redirect, and this gate is
   * what stops the shell from rendering for an account that has no dealership to
   * show. The wizard is the one screen that account can finish.
   *
   * The decision is `onboardingGate`'s, the same one `/onboarding` asks, so the
   * two screens can never disagree about who belongs where (a disagreement would
   * be a redirect loop). The gate reads the database, not a field on the session
   * object, for the same reason.
   */
  const dealership = await getCallerDealership(session.userId);

  if (
    onboardingGate({
      role: session.user.role,
      tenantId: dealership?.id ?? null,
    }).kind === "wizard"
  ) {
    redirect("/onboarding");
  }

  // A dealership-less account that is neither an OWNER (the wizard is theirs)
  // nor platform staff has nothing to show and nothing to create. Block here
  // instead of redirecting: `/onboarding` answers non-OWNERs with a redirect
  // back to `/admin`, so a redirect would loop between the two screens.
  if (!dealership && session.user.role !== "ADMIN") {
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <div className="max-w-md space-y-2 text-center">
          <h1 className="text-xl font-semibold">Cuenta sin concesionaria</h1>
          <p className="text-muted-foreground">
            Tu cuenta todavía no está vinculada a una concesionaria. Contactate
            con quien administra el negocio para que te dé de alta en una.
          </p>
        </div>
      </div>
    );
  }

  return (
    <AdminShell user={session.user} dealership={dealership}>
      <Suspense fallback={<AdminLoadingFallback />}>{children}</Suspense>
    </AdminShell>
  );
}
