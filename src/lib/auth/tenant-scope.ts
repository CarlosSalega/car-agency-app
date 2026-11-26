import { redirect } from "next/navigation";

import { getTenantScope, type TenantScope } from "@/lib/tenants/context";

import { requireAuthSession, type AuthSession } from "./session";

/**
 * The scope every tenant-owned panel page queries with (T6).
 *
 * Two refusals, in this order:
 *
 * 1. **No session** — `requireAuthSession` redirects to the login screen.
 * 2. **No dealership** — an account that signed up (S4) but has not finished the
 *    wizard (T5). It is redirected to the wizard instead of being shown an empty
 *    panel: the panel's queries need a tenant, and a page that silently renders
 *    zero rows teaches the person that their dealership has no data, which is a
 *    different (and false) statement.
 *
 * The admin layout already applies the same gate through `onboardingGate`. It is
 * repeated here because the layout and the page render concurrently and Next does
 * not cancel the page's queries when the layout redirects — the queries must be
 * scoped even on the request that is about to be redirected.
 */
export async function requireTenantScope(): Promise<{
  session: AuthSession;
  scope: TenantScope;
}> {
  const session = await requireAuthSession();
  const scope = await getTenantScope(session.user);

  if (scope === null) {
    // Only an OWNER can still be tenant-less through normal use (the signup
    // → wizard path). Anyone else without a dealership is an account problem:
    // the admin layout blocks that screen with an explanation, and sending it
    // to /onboarding would loop, because the wizard redirects non-OWNERs back
    // to /admin.
    if (session.user.role !== "OWNER") redirect("/admin");
    redirect("/onboarding");
  }

  return { session, scope };
}
