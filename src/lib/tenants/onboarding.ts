import type { Role } from "@generated/prisma/client";

import { prisma } from "@/lib/db";

import { brandForegroundFor } from "./brand-palette";

/**
 * Turning a sign-up into a dealership (S4, S5) — the rule layer, with the HTTP
 * left to the routes.
 *
 * The account exists before the dealership does: sign-up creates a role-OWNER
 * user with `tenantId: null` (T3), and this is what fills it in. Keeping the
 * decisions here and the handlers thin is what makes the interesting cases
 * testable without a request: the double submit, the taken link, the caller that
 * no longer exists.
 *
 * Three invariants, each protecting something real:
 *
 * 1. **The tenant row and the owner's `tenantId` land together.** A row without
 *    the link is a dealership nobody owns (and a second submit would create
 *    another); a `tenantId` without the row is a user pointing at nothing.
 * 2. **Creating a dealership is idempotent.** The caller who already has a
 *    tenant gets that tenant back. A retried request must not produce a second
 *    public site.
 * 3. **A collision is reported, never swallowed.** `Tenant.slug` is globally
 *    unique and the slug *is* the dealership's address, so the person is told in
 *    Spanish to choose another link instead of being handed a 500.
 */

export const SLUG_TAKEN_MESSAGE = "Ese link ya está en uso, elegí otro.";

/** The columns every caller of this module is allowed to see. */
const DEALERSHIP_SELECT = { id: true, slug: true, name: true } as const;

export interface CallerDealership {
  id: string;
  slug: string;
  name: string;
}

export type OnboardingGate =
  | { kind: "wizard" }
  | { kind: "redirect"; to: "/admin" | "/admin/login" };

/**
 * Who belongs on the wizard's screen.
 *
 * Only an **OWNER with no dealership**. Everyone else has somewhere better to
 * be, and giving each of them a reason matters because the alternative — showing
 * the form to anyone who arrives — means an ADMIN, who has no tenant by design,
 * could create a dealership through a flow that is not theirs, and a
 * COLLABORATOR could create a second one for a business that already has an
 * owner.
 *
 * `null` is what `getSession()` returns for a session-less request *and* for a
 * deactivated account, so the login branch covers both.
 */
export function onboardingGate(
  user: { role: Role; tenantId: string | null } | null,
): OnboardingGate {
  if (!user) return { kind: "redirect", to: "/admin/login" };
  if (user.role !== "OWNER") return { kind: "redirect", to: "/admin" };
  if (user.tenantId) return { kind: "redirect", to: "/admin" };

  return { kind: "wizard" };
}

/**
 * The dealership the caller's own row points at, or `null`.
 *
 * Read from `User.tenantId` and not from the session shape: the session is a
 * better-auth object whose fields are the auth module's business, while this is
 * the one fact the onboarding screens and the admin guard need to be true.
 */
export async function getCallerDealership(
  userId: string,
): Promise<CallerDealership | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { tenant: { select: DEALERSHIP_SELECT } },
  });

  return user?.tenant ?? null;
}

/** Whether a slug could still be taken. The create request decides; this is UX. */
export async function isDealershipSlugAvailable(
  slug: string,
): Promise<boolean> {
  const existing = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true },
  });

  return existing === null;
}

export type CreateDealershipOutcome =
  | { status: "created"; tenant: CallerDealership }
  | { status: "existing"; tenant: CallerDealership }
  /** The link belongs to somebody else; nothing was written. */
  | { status: "slug-taken" }
  /** The caller's row is gone — a deleted account with a live cookie. */
  | { status: "no-user" };

export interface CreateDealershipInput {
  slug: string;
  name: string;
  phone: string;
  /** A hex from the palette (`brand-palette.ts`); absent means the default. */
  brand?: string | undefined;
  /** The key the wizard uploaded; recorded against the new tenant. */
  logoKey?: string | undefined;
}

/**
 * Creates the dealership and links it to its owner, in one transaction.
 *
 * The logo arrives as a key because the upload happened *before* the tenant
 * existed (there was no id to stamp it with), so the `ImageUpload` row is
 * written here, with the new tenant's id. An upload that is never submitted
 * stays unrecorded, which is exactly the kind of asset the orphan sweep is
 * allowed to remove.
 */
export async function createDealership(
  userId: string,
  input: CreateDealershipInput,
): Promise<CreateDealershipOutcome> {
  const brand = input.brand ?? null;
  const brandForeground = brand === null ? null : brandForegroundFor(brand);
  const logoPath = input.logoKey ?? null;

  try {
    return await prisma.$transaction(async (tx) => {
      const owner = await tx.user.findUnique({
        where: { id: userId },
        select: { tenant: { select: DEALERSHIP_SELECT } },
      });

      if (!owner) return { status: "no-user" } as const;

      // Already owns one: this is a retry, not a new dealership.
      if (owner.tenant)
        return { status: "existing", tenant: owner.tenant } as const;

      const tenant = await tx.tenant.create({
        data: {
          slug: input.slug,
          name: input.name,
          // One number drives both: the published phone and the WhatsApp button.
          phone: input.phone,
          whatsappPhone: input.phone,
          brand,
          brandForeground,
          logoPath,
        },
        select: DEALERSHIP_SELECT,
      });

      await tx.user.update({
        where: { id: userId },
        data: { tenantId: tenant.id },
      });

      if (logoPath !== null) {
        await tx.imageUpload.create({
          data: { key: logoPath, tenantId: tenant.id, userId },
        });
      }

      return { status: "created", tenant } as const;
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;

    // Lost the insert race. If the caller owns a dealership *now*, the request
    // that won was their own double submit, so this one is not a collision.
    const owner = await prisma.user.findUnique({
      where: { id: userId },
      select: { tenant: { select: DEALERSHIP_SELECT } },
    });

    return owner?.tenant
      ? { status: "existing", tenant: owner.tenant }
      : { status: "slug-taken" };
  }
}

/**
 * Prisma's unique-constraint code, duck-typed.
 *
 * The error class lives in the generated client, and importing it into a module
 * whose callers mock the database would couple every test to that class. The
 * code is the contract Prisma documents.
 */
function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;

  return (error as { code?: unknown }).code === "P2002";
}
