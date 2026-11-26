import { z } from "zod";

import { brandForegroundFor } from "@/lib/tenants/brand-palette";
import {
  MAX_TENANT_SLUG_LENGTH,
  MIN_TENANT_SLUG_LENGTH,
  TENANT_SLUG_PATTERN,
  isReservedTenantSlug,
  normalizeSlugInput,
} from "@/lib/tenants/slug";

/**
 * Validation for the one form that creates a dealership (T5), and for the live
 * availability check the wizard makes while the person types.
 *
 * Messages are Spanish because they are read by the person filling the form; the
 * code around them stays English like the rest of the app.
 *
 * The transforms are part of the contract, not cosmetics: a number typed as
 * `+54 9 342 555-1234` has to be stored as `+5493425551234`, because that same
 * column feeds the `tel:` href, the `wa.me` digits and the printed phone
 * (`src/lib/tenants/tenant-site.ts`). Normalizing on the server means a client
 * that skipped the form cannot store a second shape.
 */

const MAX_NAME = 80;
const MAX_LOGO_KEY = 300;

const slugMessages = {
  min: `El link tiene que tener al menos ${MIN_TENANT_SLUG_LENGTH} caracteres`,
  max: `El link no puede superar los ${MAX_TENANT_SLUG_LENGTH} caracteres`,
  shape:
    "Usá solo minúsculas, números y guiones, sin acentos ni guiones al principio o al final",
  reserved: "Ese link está reservado por el sistema, elegí otro",
} as const;

/** How the public site prints a phone; the row stores the digits-only form. */
const E164_LIKE = /^\+[1-9]\d{7,14}$/;

/**
 * Digits and a leading `+`, with the separators people actually type removed.
 * A number with no `+` keeps its digits and fails the check below, which is the
 * point: the message asks for the country code instead of guessing one.
 */
export function normalizePhoneInput(value: string): string {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");

  return trimmed.startsWith("+") ? `+${digits}` : digits;
}

/**
 * The public URL segment of a dealership (S3).
 *
 * Case and the spaces between words are normalized before the checks, so
 * "Autos del Centro" is accepted and becomes "autos-del-centro". Everything
 * else is refused with the rule spelled out.
 */
export const tenantSlugSchema = z
  .string()
  .transform(normalizeSlugInput)
  .pipe(
    z
      .string()
      .min(MIN_TENANT_SLUG_LENGTH, slugMessages.min)
      .max(MAX_TENANT_SLUG_LENGTH, slugMessages.max)
      .regex(TENANT_SLUG_PATTERN, slugMessages.shape)
      .refine((slug) => !isReservedTenantSlug(slug), slugMessages.reserved),
  );

export const dealershipPhoneSchema = z
  .string()
  .transform(normalizePhoneInput)
  .pipe(
    z
      .string()
      .regex(
        E164_LIKE,
        "Ingresá el teléfono con el código de país, por ejemplo +5493425551234",
      ),
  );

/** An input cleared by the person means "not filled in", not "invalid". */
const blankToUndefined = (value: string) =>
  value.trim() === "" ? undefined : value.trim();

/**
 * The brand colour has to be one of the presets: `brandForeground` is looked up
 * per preset when the row is written, so a colour outside the palette has no
 * measured text colour and is refused here instead of stored unreadable.
 */
export const brandColorSchema = z
  .string()
  .transform(blankToUndefined)
  .pipe(
    z
      .string()
      .refine(
        (brand) => brandForegroundFor(brand) !== null,
        "Elegí uno de los colores de la paleta",
      )
      .optional(),
  );

const optionalText = (max: number, message: string) =>
  z
    .string()
    .transform(blankToUndefined)
    .pipe(z.string().max(max, message).optional());

/**
 * The create payload, and only what the wizard owns.
 *
 * `.strict()` is load-bearing: `status`, `heroPath`, an address or a `tenantId`
 * are the server's to decide (and, for most of them, are null on a new
 * dealership), so a padded body is a validation error rather than something a
 * route has to remember to strip.
 */
export const createDealershipSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre de la concesionaria es requerido")
      .max(MAX_NAME, `El nombre no puede superar los ${MAX_NAME} caracteres`),
    phone: dealershipPhoneSchema,
    slug: tenantSlugSchema,
    brand: brandColorSchema,
    logoKey: optionalText(MAX_LOGO_KEY, "El logo no es válido"),
  })
  .strict();

export type CreateDealershipPayload = z.input<typeof createDealershipSchema>;
export type CreateDealershipData = z.output<typeof createDealershipSchema>;
