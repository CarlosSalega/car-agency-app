import Link from "next/link";
import { redirect } from "next/navigation";

import { DealershipLink } from "@/components/onboarding/dealership-link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { getSession } from "@/lib/auth";
import { getCallerDealership } from "@/lib/tenants/onboarding";

export const dynamic = "force-dynamic";

/**
 * `/onboarding/listo` — the screen that hands over the link (S5).
 *
 * It exists as its own page instead of a banner on the dashboard because the link
 * is the whole result of the previous step, and the dashboard (T6) is where it
 * will live permanently. Until then this is the one place a person can read it
 * and copy it without hunting through a panel that is still single-tenant.
 *
 * Reading the dealership from the database — not from the query string or a
 * cookie — means a refresh still works, and somebody who never finished the
 * wizard is sent back to it rather than shown an empty address.
 */
export default async function OnboardingReadyPage() {
  const session = await getSession();

  if (!session) redirect("/admin/login");
  if (session.user.role === "ADMIN") redirect("/admin");

  const dealership = await getCallerDealership(session.userId);

  if (!dealership) redirect("/onboarding");

  return (
    <Card className="bg-card w-full border-0 py-8">
      <CardHeader className="flex flex-col gap-2">
        <h1 className="text-xl leading-tight font-semibold tracking-[-0.01em]">
          Tu concesionaria está online
        </h1>

        <CardDescription>
          {dealership.name} ya tiene su página. Este es el link que compartís
          con tus clientes:
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        <DealershipLink slug={dealership.slug} />

        <p className="text-muted-foreground text-sm">
          El link no cambia cuando cargás o editás autos: siempre abre tu
          catálogo actualizado.
        </p>

        <Button
          className="w-full"
          render={<Link href="/admin">Ir a mi panel</Link>}
        />
      </CardContent>
    </Card>
  );
}
