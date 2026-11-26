import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth";
import { isDealershipSlugAvailable } from "@/lib/tenants/onboarding";
import { tenantSlugSchema } from "@/lib/validations/tenant";

/**
 * `GET /api/onboarding/slug?slug=…` — "is this link still free?", for the wizard.
 *
 * It exists so the person choosing their dealership's address finds out while
 * typing instead of after submitting, and it is deliberately **not** the source
 * of truth: `POST /api/onboarding` decides, because between this answer and the
 * write somebody else may take the same link. That is also why a taken link is
 * reported as a plain yes/no here and as an error by the create request.
 *
 * The slug is normalized exactly like the create request normalizes it, so
 * "Autos del Centro" and "autos-del-centro" get the same answer. A slug that
 * could not exist at all is a 400 carrying the rule in Spanish, and no query is
 * run for it.
 */
export async function GET(request: NextRequest) {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const parsed = tenantSlugSchema.safeParse(
    request.nextUrl.searchParams.get("slug") ?? "",
  );

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Revisá el link" },
      { status: 400 },
    );
  }

  return NextResponse.json({
    slug: parsed.data,
    available: await isDealershipSlugAvailable(parsed.data),
  });
}
