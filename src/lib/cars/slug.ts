import slugify from "slugify";
import { prisma } from "@/lib/db";

export function generateSlugBase(
  brand: string,
  model: string,
  version: string,
  year: number,
  km: number,
) {
  return slugify(`${brand} ${model} ${version} ${year} ${km}`, {
    lower: true,
    strict: true,
  });
}

/**
 * Slug uniqueness is per dealership: two tenants can both publish a
 * "peugeot-208-2021", each at its own `/{tenant}/autos/{slug}` (S3).
 */
export async function generateUniqueSlug(
  base: string,
  tenantId: string,
): Promise<string> {
  let slug = base;

  while (await prisma.car.findFirst({ where: { tenantId, slug } })) {
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }

  return slug;
}
