import type { SiteDefinition } from "./contract";

/**
 * Where a dealership's public site lives (S3: same domain, `/{slug}`).
 *
 * The tenant segment is the composed site's `id`, which the runtime resolver
 * sets to the tenant's slug. Reading it from one helper is what keeps a header
 * link, a car card and a canonical URL from disagreeing about the prefix: a
 * route built from a hardcoded `"/autos"` would silently send the visitor to the
 * product home instead of the dealership they were reading.
 */
export function siteBasePath(site: Pick<SiteDefinition, "id">): string {
  return `/${site.id}`;
}

/**
 * `sitePath(site, "/catalogo")` → `/demo/catalogo`.
 *
 * `path` is optional because the home of a dealership is the bare prefix.
 */
export function sitePath(site: Pick<SiteDefinition, "id">, path = ""): string {
  const suffix = path && !path.startsWith("/") ? `/${path}` : path;
  return `${siteBasePath(site)}${suffix}`;
}
