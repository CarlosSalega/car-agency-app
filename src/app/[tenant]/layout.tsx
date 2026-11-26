import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";

import { buildSiteMetadata } from "@/site/contract";
import { getTenantSite } from "@/lib/tenants/public-tenant";

/**
 * The metadata and the identity colour a dealership's whole site inherits.
 *
 * It lives in the segment's layout for one reason: the document defaults (title,
 * description, social card, icons) are per-dealership now, and every page under
 * `/{slug}` must share them. The pages override their own title and canonical;
 * this is everything they do not set.
 *
 * There is no tenant, no card: the page renders the 404, so this returns an
 * empty object instead of announcing a dealership that does not exist.
 */
export async function generateMetadata({
  params,
}: Pick<LayoutProps<"/[tenant]">, "params">): Promise<Metadata> {
  const { tenant } = await params;
  const site = await getTenantSite(tenant);

  if (!site) return {};

  return buildSiteMetadata(site);
}

/**
 * The theme, delivered as CSS custom properties (T6).
 *
 * `--brand` and `--brand-foreground` are the two tokens the components already
 * read — `bg-brand`, `text-brand`, the border on an active nav item and the
 * lead chart's series colour all resolve through
 * `@theme inline { --color-brand: var(--brand) }` in `globals.css`. Until now
 * their only value came from the build-time stylesheet (`src/site/theme.css`), so
 * every dealership rendered the demo's blue. This wrapper sets them from the
 * tenant row for everything inside the segment.
 *
 * A wrapper element and not a `<style>` in `:root`: the pair has to be scoped to
 * this dealership's pages, custom properties inherit, and an inline `:root`
 * block would paint the next dealership's brand on whatever renders after this
 * one. It is also why the layout cannot be a fragment.
 *
 * When the slug names no active tenant the wrapper is skipped and the page 404s
 * with the product's own colours — never another dealership's.
 */
export default async function TenantLayout({
  children,
  params,
}: LayoutProps<"/[tenant]">) {
  const { tenant } = await params;
  const site = await getTenantSite(tenant);

  if (!site) return children;

  const theme = {
    "--brand": site.theme.brand,
    "--brand-foreground": site.theme.brandForeground,
  } as CSSProperties;

  return (
    <div style={theme} data-tenant={site.id}>
      {children}
    </div>
  );
}
