import Image from "next/image";
import Link from "next/link";

import type { SiteDefinition } from "@/site/contract";
import { siteBasePath, sitePath } from "@/site/paths";

import { MobileHeaderActions, SearchForm } from "./mobile-header-actions";
import { SiteNav } from "./site-nav";

/**
 * The public header.
 *
 * Four decisions worth keeping:
 *
 * 1. **The search is always reachable, never a dead bar at 320px.** On desktop it
 *    is a plain `GET` form to `/catalogo`; on mobile the row is
 *    `logo — espacio — botón de lupa`, and the form unfolds underneath it. That
 *    keeps the header one line tall on a phone, which is the whole 320px budget.
 * 2. **The mobile toggle is the one client component here.** Closing on an outside
 *    click, on Escape, and focusing the field are state, not markup; the desktop
 *    bar stays a server-rendered form that works without JavaScript.
 * 3. **The WhatsApp button is desktop-only.** On a phone the floating button
 *    already covers it; a second red block in the header is noise that costs the
 *    width the search needs.
 * 4. **No client identity in this file.** The name, the phone and the assets
 *    arrive as the `site` prop, composed per request from the tenant row
 *    (`src/lib/tenants/tenant-site.ts`); `src/site/__tests__/brand-leak.test.ts`
 *    fails on a literal.
 * 5. **Every link stays inside the dealership.** Since S3 the site lives under
 *    `/{slug}`, so the logo, the section anchors and the search form all carry
 *    the prefix handed down as `site`.
 */

const SECTIONS = [
  { label: "Ingresos", href: "#ingresos" },
  { label: "Por qué", href: "#porque" },
  { label: "Pago", href: "#pago" },
  { label: "Tasación", href: "#tasacion" },
  { label: "Reseñas", href: "#resenas" },
  { label: "Contacto", href: "#contacto" },
] as const;

export function SiteHeader({ site }: { site: SiteDefinition }) {
  const { identity, whatsapp } = site;
  const basePath = siteBasePath(site);

  return (
    <header className="border-border bg-background/95 sticky top-0 z-40 w-full border-b backdrop-blur">
      <div className="relative mx-auto flex min-h-[56px] w-full max-w-[1320px] items-center gap-2 px-4 py-2 md:min-h-[68px] md:gap-6 md:px-8 xl:gap-8">
        {/* El logo es la imagen de la marca, no texto: el wordmark ya trae el
            monograma y el espaciado del logotipo. 16px de alto en mobile (150px de
            ancho) y 20px en desktop, que es lo que entra junto a la lupa en 320. */}
        <Link
          href={basePath}
          className="flex shrink-0 items-center transition-opacity hover:opacity-80"
        >
          <Image
            src={site.assets.wordmark.src}
            alt={identity.name}
            width={site.assets.wordmark.width}
            height={site.assets.wordmark.height}
            className="h-4 w-auto md:h-5"
            preload
          />
        </Link>

        <SiteNav sections={SECTIONS} basePath={basePath} />

        {/* Desktop: la barra vive en la fila. */}
        <div className="ml-auto hidden w-full max-w-[340px] flex-1 basis-[200px] md:block">
          <SearchForm
            id="site-search"
            catalogHref={sitePath(site, "/catalogo")}
          />
        </div>

        <a
          href={whatsapp.href}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-brand hover:bg-brand/90 hidden h-11 shrink-0 items-center justify-center px-5 font-mono text-[11px] font-bold tracking-[0.16em] whitespace-nowrap text-black uppercase transition-colors md:flex"
        >
          WhatsApp
        </a>

        {/* Mobile: logo — espacio — lupa y menú. Los dos paneles y el cierre por
            click viven en el componente cliente. */}
        <MobileHeaderActions sections={SECTIONS} basePath={basePath} />
      </div>
    </header>
  );
}
