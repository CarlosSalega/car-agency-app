import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { getPublicTenantBySlug } from "@/lib/tenants/public-tenant";
import { notifyNewLead } from "@/lib/leads/notify";
import { clientKeyFrom, createRateLimiter } from "@/lib/rate-limit";
import { LEAD_HONEYPOT_FIELD, leadSubmitSchema } from "@/lib/validations/lead";

/**
 * Public inquiry endpoint. No session: this is the anonymous path that turns a
 * WhatsApp-only site into one that records what it generated.
 *
 * Because it is unauthenticated and writes rows, the order of the checks matters:
 * rate limit first (cheapest, no parsing), then the honeypot, then validation,
 * then the database. Anything expensive happens only after the cheap gates pass.
 */

/**
 * Five submissions per IP per ten minutes. A person asks about one car, maybe
 * two; a script asks about all of them. See `rate-limit.ts` for why this is a
 * speed bump and not a security boundary.
 */
const leadLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 });

const MAX_SOURCE_LENGTH = 300;

/**
 * The dealership whose page produced this inquiry.
 *
 * There is no session here — the visitor is anonymous — so the tenant comes
 * from the form's `tenantSlug`, which the public page sets when it renders the
 * form (the visitor never types it). The `Referer` header is deliberately NOT
 * an authority: a crafted request carries whatever headers and body it wants.
 *
 * What that means honestly:
 *
 * 1. **The named tenant must be an ACTIVE one** (`getPublicTenantBySlug`
 *    answers `null` otherwise), and `null` is a 400 — the lead is never filed
 *    under a dealership nobody named.
 * 2. **The car association is server-verified**: the slug lookup is bound to
 *    the resolved tenant, so a forged pairing cannot attach dealership A's car
 *    to a lead filed in dealership B — the lookup misses and the lead loses its
 *    subject.
 * 3. **A public inquiry endpoint is inherently pointable.** An anonymous POST
 *    naming dealership B files a (car-less) inquiry into B's panel; that is
 *    spam, not a data leak — leads are write-only from the public, and the rate
 *    limiter above is the mitigation. Do not claim more than that here.
 */
async function tenantIdFrom(tenantSlug: string): Promise<string | null> {
  const tenant = await getPublicTenantBySlug(tenantSlug);

  return tenant?.id ?? null;
}

function sourceFrom(request: NextRequest): string | undefined {
  const referer = request.headers.get("referer");
  if (!referer) return undefined;

  try {
    // Keep the origin and path, drop query strings: tracking parameters belong
    // in the future attribution work, not in an unbounded column.
    const url = new URL(referer);
    return `${url.origin}${url.pathname}`.slice(0, MAX_SOURCE_LENGTH);
  } catch {
    return referer.slice(0, MAX_SOURCE_LENGTH);
  }
}

export async function POST(request: NextRequest) {
  const limit = leadLimiter.check(clientKeyFrom(request.headers));

  if (!limit.ok) {
    return NextResponse.json(
      {
        error:
          "Recibimos varias consultas tuyas. Probá de nuevo en unos minutos.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "No pudimos leer la consulta" },
      { status: 400 },
    );
  }

  // A filled honeypot means a bot. Answer exactly like a success and write
  // nothing: a 400 would tell the script which field to leave alone.
  const honeypot =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)[LEAD_HONEYPOT_FIELD]
      : undefined;

  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  const parsed = leadSubmitSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { name, phone, email, message, carSlug, tenantSlug, attribution } =
    parsed.data;

  try {
    // The dealership the form names. `null` means the slug does not resolve to
    // an ACTIVE tenant, and filing it anywhere would put one dealership's
    // inquiry in another's panel.
    const tenantId = await tenantIdFrom(tenantSlug);

    if (tenantId === null) {
      return NextResponse.json(
        { error: "No pudimos identificar la concesionaria" },
        { status: 400 },
      );
    }
    // The slug comes from the page the visitor was on. Resolving it here is what
    // attaches the car and, through it, the seller who should answer: the client
    // never claims either.
    let carId: string | undefined;
    let sellerId: string | undefined;
    let carTitleWithBrand: string | undefined;

    if (carSlug) {
      const car = await prisma.car.findUnique({
        where: { tenantId_slug: { tenantId, slug: carSlug } },
        select: { id: true, title: true, sellerId: true, deletedAt: true },
      });

      // A car that was removed between page load and submit is not an error: the
      // inquiry is still worth keeping, it just loses its subject.
      if (car && !car.deletedAt) {
        carId = car.id;
        sellerId = car.sellerId ?? undefined;
        carTitleWithBrand = car.title;
      }
    }

    const lead = await prisma.lead.create({
      data: {
        tenantId,
        name,
        phone,
        email,
        message,
        carId,
        sellerId,
        // Server clock, never the client's: this is the consent record.
        consentAt: new Date(),
        // Our own page that produced it, from the POST referer.
        source: sourceFrom(request),
        // First-touch campaign, from the browser. Not trusted for anything but
        // reporting, and normalised by the schema before it gets here.
        utmSource: attribution?.utmSource,
        utmMedium: attribution?.utmMedium,
        utmCampaign: attribution?.utmCampaign,
        referrer: attribution?.referrer,
      },
      select: { id: true },
    });

    // Best effort, and awaited so a serverless invocation does not end before
    // the request to the mail provider goes out. `notifyNewLead` never throws,
    // so a mail failure cannot turn a saved lead into a 500.
    const notification = await notifyNewLead({
      name,
      phone,
      email,
      message,
      carTitle: carTitleWithBrand,
      // Built here because this is the only place that knows both facts the
      // URL needs: the request's origin and the dealership's segment.
      carUrl:
        carSlug && tenantId
          ? `${new URL(request.url).origin}/${tenantSlug}/autos/${carSlug}`
          : null,
      adminUrl: `${new URL(request.url).origin}/admin`,
    });

    if (!notification.sent) {
      console.warn(
        `[LEAD] Consulta ${lead.id} guardada sin aviso: ${notification.reason}`,
      );
    }

    return NextResponse.json({ ok: true, id: lead.id }, { status: 201 });
  } catch (error) {
    // The visitor gets nothing about the failure internals; the operator gets it
    // in the server log.
    console.error("[LEAD] No se pudo guardar la consulta:", error);
    return NextResponse.json(
      { error: "No pudimos registrar tu consulta. Escribinos por WhatsApp." },
      { status: 500 },
    );
  }
}
