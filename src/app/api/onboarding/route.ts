import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { SLUG_TAKEN_MESSAGE, createDealership } from "@/lib/tenants/onboarding";
import { createDealershipSchema } from "@/lib/validations/tenant";

/**
 * `POST /api/onboarding` — creates the signed-in owner's dealership (S4, S5).
 *
 * A route handler rather than a server action because that is the grammar every
 * other write in this app speaks: the client posts JSON and reads `{ error }` in
 * Spanish (`/api/cars`, `/api/reviews`, `/api/sellers`). The wizard reuses the
 * same shape, and the tests drive the same function Next does.
 *
 * Authorisation is decided here and nowhere else:
 *
 * - **No session** (which `getSession` also answers for a deactivated account)
 *   is a 401 and writes nothing.
 * - **Platform staff** are a 403: an ADMIN has no tenant by design, and the
 *   wizard is not the way a platform account acquires one.
 * - Anyone else may call it, and the orchestration answers what actually
 *   happens — created, already theirs, or the link is taken.
 */
export async function POST(request: Request) {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  if (session.user.role !== "OWNER") {
    return NextResponse.json(
      {
        error:
          "Solo la cuenta dueña de una concesionaria puede crearla desde acá",
      },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createDealershipSchema.safeParse(body);

  if (!parsed.success) {
    // The first message, not the whole issue list: the form shows one line and
    // has its own field-level validation for the rest.
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Revisá los datos" },
      { status: 400 },
    );
  }

  const outcome = await createDealership(session.userId, parsed.data);

  switch (outcome.status) {
    case "created":
      return NextResponse.json(
        { tenant: publicDealership(outcome.tenant) },
        { status: 201 },
      );

    case "existing":
      // 200 on purpose: nothing was created, the dealership was already there.
      // The client treats both as success, so a retry is invisible to the person.
      return NextResponse.json(
        { tenant: publicDealership(outcome.tenant) },
        { status: 200 },
      );

    case "slug-taken":
      return NextResponse.json({ error: SLUG_TAKEN_MESSAGE }, { status: 409 });

    default:
      // The account was deleted between the session check and the write.
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
}

/**
 * The dealership as the browser needs it: the link to show and the name to greet
 * with. The row's id is the server's business and stays on the server.
 */
function publicDealership(tenant: { slug: string; name: string }) {
  return { slug: tenant.slug, name: tenant.name };
}
