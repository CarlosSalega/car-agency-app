import slugify from "slugify";

/**
 * The shape of a dealership's public address (S3: one domain, `/{slug}`).
 *
 * **Pure on purpose.** Three surfaces read these rules and one of them is a
 * client component: the wizard builds the slug from the name as the person
 * types and echoes it back, the availability endpoint normalizes what it
 * receives, and the create request validates before touching the database.
 * Importing anything from `./onboarding` here would drag Prisma into the
 * browser bundle, so the rules live in this file and the I/O in the other one.
 */

/** Lowercase words joined by single hyphens. No leading, trailing or doubled one. */
export const TENANT_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const MIN_TENANT_SLUG_LENGTH = 3;
export const MAX_TENANT_SLUG_LENGTH = 40;

/**
 * Root segments the product already answers on.
 *
 * A dealership that took one of these would be shadowed by the app's own route
 * (static segments win over `/[tenant]`), so its public site would answer with
 * the login page or the wizard instead of the catalogue. They are listed
 * explicitly instead of derived from the filesystem: a route added later is a
 * one-line change here, while a scan would reserve whatever happens to exist on
 * disk.
 */
export const RESERVED_TENANT_SLUGS: readonly string[] = [
  "admin",
  "api",
  "autos",
  "catalogo",
  "forgot-password",
  "login",
  "onboarding",
  "reset-password",
  "signup",
  "two-factor",
  "verify-email",
];

/**
 * "Autos del Centro" → "autos-del-centro".
 *
 * `strict` drops everything that is not a letter, a digit or a hyphen and folds
 * the accents, so a name typed with tildes or an `&` still produces a slug the
 * pattern above accepts. Truncation is applied after the fold and then the
 * trailing hyphen is removed: a name cut at the limit must not end in `-`, which
 * the pattern would reject.
 */
export function slugifyDealershipName(name: string): string {
  const base = slugify(name, {
    lower: true,
    strict: true,
    trim: true,
  });

  return base.slice(0, MAX_TENANT_SLUG_LENGTH).replace(/-+$/, "");
}

/**
 * What the person typed, in the characters a slug is made of.
 *
 * Only case, surrounding space and the spaces between words are normalized. A
 * character that cannot appear in a slug is **not** silently deleted: the
 * validation message is what teaches the rule, and quietly rewriting `autos_1`
 * into `autos1` would make the address differ from the one the person read.
 */
export function normalizeSlugInput(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "-");
}

export function isReservedTenantSlug(slug: string): boolean {
  return RESERVED_TENANT_SLUGS.includes(slug);
}
