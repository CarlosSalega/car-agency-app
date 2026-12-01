import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { buildSiteMetadata } from "@/site/contract";
import { getTenantSite } from "@/lib/tenants/public-tenant";

/**
 * The metadata a dealership's whole site inherits.
 *
 * It lives in the segment's layout for one reason: the document defaults
 * (title, description, social card, icons) are per-dealership now, and every
 * page under `/{slug}` must share them. The pages override their own title and
 * canonical; this is everything they do not set.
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

export default function TenantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
