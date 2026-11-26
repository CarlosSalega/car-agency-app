import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CarGrid } from "@/components/cars/car-grid";
import { CatalogFilterBar } from "@/components/catalog/catalog-filter-bar";
import { getSession } from "@/lib/auth";
import { getBrandsWithModels } from "@/lib/queries/brands";
import {
  type CarListFilters,
  getPublicCarsCount,
  getPublicCarsList,
} from "@/lib/queries/cars";
import { getTenantSite } from "@/lib/tenants/public-tenant";
import { buildPageMetadata } from "@/site/contract";
import { siteBasePath, sitePath } from "@/site/paths";

import Footer from "@/app/(landing)/components/Footer";
import { WhatsAppFloatButton } from "@/app/(landing)/components/ui/WhatsAppFloatButton";
import { SiteHeader } from "@/app/(landing)/components/SiteHeader";

export const revalidate = 300;

/**
 * A dealership's catalog (`/{slug}/catalogo`).
 *
 * The tenant is resolved once per request and handed down as the composed site;
 * the filter bar and the cards build their links from the same prefix, so a
 * filtered view stays inside the dealership it belongs to.
 *
 * Una vista filtrada no se indexa: hay tantas combinaciones como URLs, y Google no
 * debería elegir "SUV + Nafta + 2023" como la puerta de entrada al catálogo. La
 * canónica siempre apunta al catálogo limpio.
 */
export async function generateMetadata({
  params,
  searchParams,
}: Pick<
  PageProps<"/[tenant]/catalogo">,
  "params" | "searchParams"
>): Promise<Metadata> {
  const [{ tenant }, query] = await Promise.all([params, searchParams]);
  const site = await getTenantSite(tenant);
  const isFiltered = Object.keys(query).some((key) => key !== "page");

  if (!site) return {};

  return {
    ...buildPageMetadata(site, "catalog", sitePath(site, "/catalogo")),
    ...(isFiltered ? { robots: { index: false, follow: true } } : {}),
  };
}

function buildFilters(params: {
  [key: string]: string | string[] | undefined;
}): CarListFilters {
  const filters: CarListFilters = {};
  if (params.brand && params.brand !== "all")
    filters.brandId = params.brand as string;
  if (params.model && params.model !== "all")
    filters.modelId = params.model as string;
  if (params.type && params.type !== "all")
    filters.type = params.type as string;
  if (params.fuel && params.fuel !== "all")
    filters.fuelType = params.fuel as string;
  if (params.transmission && params.transmission !== "all")
    filters.transmission = params.transmission as string;
  if (params.minYear) filters.minYear = Number(params.minYear);
  if (params.maxYear) filters.maxYear = Number(params.maxYear);
  if (params.minPrice) filters.minPrice = Number(params.minPrice);
  if (params.maxPrice) filters.maxPrice = Number(params.maxPrice);
  if (params.sort) filters.sort = params.sort as string;

  // El buscador del header manda `q`; los filtros del panel mandan `search`.
  const search = params.q ?? params.search;
  if (typeof search === "string" && search.trim()) {
    filters.search = search.trim();
  }
  return filters;
}

export default async function TenantCatalogoPage({
  params,
  searchParams,
}: PageProps<"/[tenant]/catalogo">) {
  const [{ tenant }, query] = await Promise.all([params, searchParams]);
  const site = await getTenantSite(tenant);

  if (!site) {
    notFound();
  }

  const page = Number(query.page) || 1;
  const limit = 12;
  const skip = (page - 1) * limit;
  const filters = buildFilters(query);

  const [cars, total, brands, session] = await Promise.all([
    // The list, the count that feeds the pagination and the filter bar's brands
    // are all this dealership's rows (`site.id` is the tenant slug).
    getPublicCarsList(site.id, filters, skip, limit),
    getPublicCarsCount(site.id, filters),
    getBrandsWithModels(site.id),
    getSession(),
  ]);

  const totalPages = Math.ceil(total / limit);

  const queryParams = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (key !== "page" && value !== undefined) {
      if (Array.isArray(value)) {
        value.forEach((v) => queryParams.append(key, v));
      } else {
        queryParams.set(key, value);
      }
    }
  });
  const queryString = queryParams.toString();
  const baseUrl = queryString ? `?${queryString}` : "?";

  return (
    <div className="bg-background min-h-screen">
      {/* El header es el mismo de la home y es `sticky`, no `fixed`: no necesita
          el `pt-24` que compensaba al navbar anterior. */}
      <SiteHeader site={site} />

      <CatalogFilterBar
        params={Object.fromEntries(
          Object.entries(query).map(([key, value]) => [
            key,
            Array.isArray(value) ? value[0] : value,
          ]),
        )}
        brands={brands}
        total={total}
        basePath={siteBasePath(site)}
      />

      <div className="mx-auto w-full max-w-[1320px] px-7 py-8">
        <CarGrid
          cars={cars}
          basePath={siteBasePath(site)}
          emptyAction={{
            href: sitePath(site, "/catalogo"),
            label: "Limpiar filtros",
          }}
          pagination={{ currentPage: page, totalPages, baseUrl }}
        />
      </div>

      <Footer site={site} session={session?.user ?? null} />
      <WhatsAppFloatButton site={site} />
    </div>
  );
}
