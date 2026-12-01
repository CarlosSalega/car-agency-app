import type { Tenant } from "@generated/prisma/client";

import { composeSite, type SiteClient } from "@/site/compose";
import type {
  OpeningHours,
  SiteAssets,
  SiteDefinition,
  SiteIdentity,
  SiteSeo,
} from "@/site/contract";
import { productDefaults } from "@/site/product";

/**
 * A `Tenant` row, mapped onto the shapes the public components already read.
 *
 * The public site used to be a build-time constant (`activeSite`). It is now
 * composed per request from a database row (S3, S7), and this is the one place
 * where the row's columns become a `SiteDefinition`: the components never see a
 * tenant, and this mapper never sees a component.
 *
 * Three deliberate choices:
 *
 * 1. **The mapping is pure.** The lookup lives in `public-tenant.ts`; this
 *    function only translates, which is what makes every fallback testable
 *    without a database and a connection string.
 * 2. **`composeSite` is reused, not reimplemented.** The `wa.me` digits, the
 *    `tel:` href, the deployment origin and the env overrides are the seam's
 *    existing logic; a second copy here is how `wa.me/+54…` shipped once.
 * 3. **Nothing falls back to another dealership.** An empty column falls back to
 *    the *product's* default (a neutral colour, the shipped asset paths, generic
 *    wording), never to the demo client's name, phone or address.
 */
export function tenantSite(tenant: Tenant): SiteDefinition {
  return composeSite({
    id: tenant.slug,
    identity: tenantIdentity(tenant),
    theme: {
      brand: tenant.brand?.trim() || productDefaults.theme.brand,
      brandForeground:
        tenant.brandForeground?.trim() || productDefaults.theme.brandForeground,
    },
    seo: tenantSeo(tenant),
    assets: tenantAssets(tenant),
  } satisfies SiteClient);
}

/**
 * The dealership's own mark once the wizard (T5) uploaded one, the product's pack
 * until then.
 *
 * `Tenant.logoPath` is a path and nothing else — the row has no columns for the
 * bitmap's size, and the wizard's upload pipeline does not measure it. Both
 * surfaces that render the lockup (`SiteHeader`, the admin header) draw it with a
 * fixed height and `w-auto`, so the width/height declared here are a **layout
 * reservation**, not a description of the file: they keep the header from
 * jumping while the image loads, and the browser still takes the aspect ratio
 * from the bitmap itself. Inventing a width and forcing it would be the dishonest
 * version — it squashes a square logo into the demo lockup's 9.4:1 box.
 *
 * The same path fills both slots: a dealership uploads one logo, and the
 * collapsed mark is that logo rather than a monogram nobody supplied.
 */
function tenantAssets(tenant: Tenant): SiteAssets {
  const logo = tenant.logoPath?.trim();

  if (!logo) return productDefaults.assets;

  return {
    ...productDefaults.assets,
    wordmark: { ...productDefaults.assets.wordmark, src: logo },
    mark: { ...productDefaults.assets.mark, src: logo },
  };
}

function tenantIdentity(tenant: Tenant): SiteIdentity {
  const name = tenant.name.trim();
  const street = tenant.addressStreet?.trim() ?? "";
  const locality = tenant.addressCity?.trim() ?? "";
  const display = [street, locality].filter(Boolean).join(", ");
  // `phone` is the published number and `whatsappPhone` the one the button
  // dials; a dealership that filled only one of them still gets a working
  // button, and one that filled neither gets an empty link rather than a
  // neighbour's number.
  const phoneRaw = tenant.phone?.trim() || tenant.whatsappPhone?.trim() || "";
  const hours = readHours(tenant.hours);
  const description =
    tenant.description?.trim() || productDefaults.copy.description(name);

  return {
    name,
    description,
    dealerDescription:
      tenant.description?.trim() || productDefaults.copy.dealer(name),
    contact: {
      phoneRaw,
      phoneDisplay: displayPhone(phoneRaw),
      // No tenant column for these yet, so both use the product's generic
      // wording. Deliberate: a message that names the demo site on a real
      // dealership's button is worse than a plain one.
      whatsappMessage: productDefaults.whatsapp.message,
      whatsappPrompt: productDefaults.whatsapp.prompt,
      email: tenant.email?.trim() || undefined,
    },
    address: {
      street,
      locality,
      // The identity contract has carried a region and a country since the
      // white-label refactor, but the tenant row does not: a dealership in this
      // market is in Argentina, and an empty region renders as nothing.
      region: "",
      country: "AR",
      display,
    },
    geo: { latitude: tenant.geoLat ?? 0, longitude: tenant.geoLng ?? 0 },
    mapsUrl: tenant.mapsUrl?.trim() || mapsSearchUrl(display),
    hours,
    hoursDisplay: hours
      .map(formatHours)
      .filter((line): line is string => Boolean(line)),
    social: { instagram: tenant.instagramUrl?.trim() || undefined },
    reviewUrl: tenant.reviewUrl?.trim() || undefined,
    copyrightHolder: name,
  };
}

function tenantSeo(tenant: Tenant): SiteSeo {
  const name = tenant.name.trim();
  const description =
    tenant.description?.trim() || productDefaults.copy.description(name);

  return {
    locale: productDefaults.locale,
    pages: {
      home: {
        title: `${name} | Autos usados y 0 km`,
        description,
      },
      catalog: {
        title: `Catálogo de autos | ${name}`,
        description: `Explorá el catálogo de ${name}: autos usados y 0 km con fotos, ficha técnica y precio.`,
      },
    },
  };
}

/**
 * `+5491123456789` → `+54 9 112 345 6789`.
 *
 * The row stores one E.164 number and the page prints it, so the grouping is
 * derived rather than stored (a second column would let the two disagree). A
 * number that does not match the Argentinian layout is printed as it is,
 * because truncating what the dealership typed is worse than an unformatted
 * number.
 */
export function displayPhone(raw: string): string {
  const match = raw.match(/^\+(\d{2})(\d)(\d{3})(\d{3})(\d{4})$/);
  if (!match) return raw;

  return `+${match[1]} ${match[2]} ${match[3]} ${match[4]} ${match[5]}`;
}

function mapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** schema.org day names, in the order a week is read in this market. */
const DAY_ORDER = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const DAY_SHORT: Record<string, string> = {
  Monday: "Lun",
  Tuesday: "Mar",
  Wednesday: "Mié",
  Thursday: "Jue",
  Friday: "Vie",
  Saturday: "Sáb",
  Sunday: "Dom",
};

/**
 * The row stores the structured hours only, so the human lines are derived.
 *
 * `SiteIdentity` keeps both views ("two views of one fact"): the JSON-LD reads
 * `hours`, the footer reads `hoursDisplay`, and deriving the second from the
 * first is what stops them from disagreeing. The demo seed used to ship both by
 * hand; a database row cannot, because a column for the prose would drift the
 * moment the structured pair changed.
 */
export function readHours(value: unknown): OpeningHours[] {
  if (!Array.isArray(value)) return [];

  const hours: OpeningHours[] = [];

  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;

    const { days, opens, closes } = entry as Record<string, unknown>;

    if (!Array.isArray(days) || days.length === 0) continue;
    if (!days.every((day): day is string => typeof day === "string")) continue;
    if (!isClockTime(opens) || !isClockTime(closes)) continue;

    hours.push({ days: days.filter((day) => day in DAY_SHORT), opens, closes });
  }

  return hours.filter((window) => window.days.length > 0);
}

/** One line per opening window: `Lun a Vie 9–18 hs`. */
export function formatHours(window: OpeningHours): string {
  const days = DAY_ORDER.filter((day) => window.days.includes(day));
  if (days.length === 0) return "";

  const first = DAY_SHORT[days[0]];
  const last = DAY_SHORT[days[days.length - 1]];
  const label =
    days.length === 1
      ? first
      : runsOf(days)
        ? `${first} a ${last}`
        : days.map((day) => DAY_SHORT[day]).join(", ");

  return `${label} ${shortTime(window.opens)}–${shortTime(window.closes)} hs`;
}

function isClockTime(value: unknown): value is string {
  return typeof value === "string" && /^\d{2}:\d{2}$/.test(value);
}

/** The days of the week are consecutive, so `Lun a Vie` can replace the list. */
function runsOf(days: readonly string[]): boolean {
  const start = DAY_ORDER.indexOf(days[0] as (typeof DAY_ORDER)[number]);
  return days.every(
    (day, index) =>
      DAY_ORDER.indexOf(day as (typeof DAY_ORDER)[number]) === start + index,
  );
}

/** `09:00` → `9`, `09:30` → `9:30`: the leading zero is noise in a footer line. */
function shortTime(value: string): string {
  const [hours, minutes] = value.split(":");
  const hour = String(Number(hours));
  return minutes === "00" ? hour : `${hour}:${minutes}`;
}
