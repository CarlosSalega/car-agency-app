"use client";

import Link from "next/link";

import Footer from "@/app/(landing)/components/Footer";
import { SiteHeader } from "@/app/(landing)/components/SiteHeader";
import { ProductFooter } from "@/components/product/product-footer";
import { ProductHeader } from "@/components/product/product-header";
import { Button } from "@/components/ui/button";
import type { SiteDefinition } from "@/site/contract";
import { siteBasePath } from "@/site/paths";

type PublicQueryErrorProps = {
  reset: () => void;
  /**
   * The dealership whose page failed, **only when the caller knows it**.
   *
   * An error boundary receives `error` and `reset` and no route params, so the
   * two `[tenant]` boundaries cannot hand a site down; they render the product's
   * own chrome instead (see below). A caller that is inside a resolved tenant —
   * or a test — passes the composed site and gets that dealership's header,
   * footer and a link back into its catalogue.
   */
  site?: SiteDefinition;
};

/**
 * The public surface a failed query leaves behind.
 *
 * **No identity by default, and specifically not the demo pack.** This is T7's
 * recorded finding, closed in T8. An error boundary cannot resolve the tenant row
 * its failed page was serving, and the previous default was `activeSite` — the
 * build-time demo client — which put the demo dealership's header, footer, phone
 * and address on whichever dealership's page happened to fail. That is the
 * defect the whole white-label seam exists to prevent, arriving through the error
 * path instead of through a hardcoded literal.
 *
 * The honest default is therefore **product-neutral**: the platform's own chrome
 * (`PRODUCT` and its links, the same surface `/` renders), which names no
 * dealership at all. The product's assets are deliberately not used for it either
 * — `productDefaults.assets` are the demo client's logo files, and a logo is
 * identity.
 *
 * With a `site`, the dealership's own header and footer render and the catalogue
 * link returns to `/{slug}/catalogo`. Without one, that link is not offered: the
 * catalogue only exists under a slug, so a root `/catalogo` would be a dead end.
 */
export function PublicQueryError({ reset, site }: PublicQueryErrorProps) {
  return (
    <div className="bg-background min-h-screen">
      {site ? <SiteHeader site={site} /> : <ProductHeader />}

      <main className="flex min-h-svh items-center justify-center px-4 pt-24 pb-20 md:px-8">
        <section
          className="w-full max-w-3xl text-center"
          aria-labelledby="public-query-error-title"
          aria-describedby="public-query-error-description"
        >
          <h1
            id="public-query-error-title"
            className="text-foreground text-4xl font-black tracking-tight text-balance uppercase md:text-6xl"
          >
            No pudimos cargar los vehículos
          </h1>
          <p
            id="public-query-error-description"
            className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-relaxed text-pretty md:text-lg"
          >
            No pudimos acceder a la información en este momento. Volvé a
            intentarlo; si el problema continúa, esperá unos minutos y probá
            nuevamente.
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button type="button" size="lg" onClick={reset}>
              Volver a intentar
            </Button>
            {site ? (
              <Button
                variant="outline"
                size="lg"
                render={
                  <Link href={`${siteBasePath(site)}/catalogo`}>
                    Volver al catálogo
                  </Link>
                }
              />
            ) : null}
          </div>
        </section>
      </main>

      {site ? <Footer site={site} /> : <ProductFooter />}
    </div>
  );
}
