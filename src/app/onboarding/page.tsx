import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DealershipWizard } from "@/components/onboarding/dealership-wizard";
import { getSession } from "@/lib/auth";
import { getCallerDealership, onboardingGate } from "@/lib/tenants/onboarding";

export const metadata: Metadata = {
  title: "Armá tu concesionaria",
};

// The guard reads a session and a row on every request; a cached render would
// show the wizard to somebody who already owns a dealership.
export const dynamic = "force-dynamic";

/**
 * `/onboarding` — where a fresh sign-up creates its dealership (S4, S5).
 *
 * The rule lives in `onboardingGate` rather than here so it can be tested
 * without a request: an owner with no dealership sees the wizard, everyone else
 * (platform staff, a collaborator, an owner who already has one, a visitor with
 * no session) is redirected to where they belong.
 *
 * The gate asks the database instead of trusting a field on the session shape:
 * `User.tenantId` is the one fact that decides this screen, and the auth
 * module's session object is not the place to read business state from.
 */
export default async function OnboardingPage() {
  const session = await getSession();

  const dealership = session ? await getCallerDealership(session.userId) : null;

  const gate = onboardingGate(
    session
      ? { role: session.user.role, tenantId: dealership?.id ?? null }
      : null,
  );

  if (gate.kind === "redirect") redirect(gate.to);

  return <DealershipWizard />;
}
