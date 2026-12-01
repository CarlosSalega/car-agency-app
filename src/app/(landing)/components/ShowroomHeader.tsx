import { MapPin, Package, Phone, Wrench } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { SiteDefinition } from "@/site/contract";
import { sitePath } from "@/site/paths";
import { productDefaults } from "@/site/product";

/**
 * The home's own header block (T8, S6).
 *
 * The artboard this redesign ships prints the dealership as a catalogue masthead:
 * an oversized two-line wordmark on the left, four quick-contact units beside it,
 * and one navigation row of eight items under them. That composition is the
 * home's, so it is a home-only component: `SiteHeader` is shared with the
 * catalogue and the ficha, and changing its shape for one page would redesign two
 * others by accident.
 *
 * Four decisions worth keeping:
 *
 * 1. **The mark is the dealership's own, or its name.** A tenant that uploaded a
 *    logo (`logoPath`) draws that logo; a tenant that has not draws the name split
 *    in two lines, derived from it (first word, then the rest) instead of a
 *    hand-written tagline nobody supplied. `tenantSite` fills an empty column with
 *    the product's own pack, so the path is what tells the two cases apart — and
 *    dropping the logo here would have lost a mark a dealership had uploaded.
 *    `aria-label` keeps the spoken name whole in both branches, because the
 *    visual break is typography, not punctuation.
 * 2. **Every unit prints a fact the row holds.** `Tenant` has one published phone
 *    and one address, so Ventas, Service and Repuestos print that same number
 *    rather than three numbers the schema cannot tell apart — and the hours are
 *    the ones `readHours` derived, under the address that is open at them.
 * 3. **The filled circle is identity, not action.** `--brand` is the tenant's own
 *    colour and the circle carries a glyph instead of a label, which is exactly
 *    the role the token has (a filled surface that states who this is). Nothing
 *    inside it does anything: the units' links are the number and the address.
 * 4. **Only the destinations the product has are links.** The artboard's eight
 *    items name a marketing site's pages (Financiación, Service, Repuestos,
 *    Nosotros). This product ships a catalogue, a car page and the anchors of
 *    this home, so the rest render as plain text in the secondary ink: a
 *    navigation that offers a visitor a dead end is worse than a short one.
 */

/** The first word on one line, the rest on the next; one word stays one line. */
function splitWordmark(name: string): [string, string | null] {
  const words = name.split(/\s+/).filter(Boolean);
  const [first = name, ...rest] = words;

  return [first, rest.length > 0 ? rest.join(" ") : null];
}

function ContactUnit({
  label,
  glyph,
  children,
}: {
  label: string;
  glyph: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[34px_minmax(0,1fr)] items-start gap-x-2.5">
      <span
        aria-hidden="true"
        className="bg-brand text-brand-foreground mt-px grid size-[34px] place-items-center rounded-full"
      >
        {glyph}
      </span>
      <div className="min-w-0">
        <p className="text-xs leading-tight font-bold">{label}</p>
        <div className="text-muted-foreground text-xs leading-tight">
          {children}
        </div>
      </div>
    </li>
  );
}

export function ShowroomHeader({ site }: { site: SiteDefinition }) {
  const { identity, whatsapp } = site;
  const [markFirst, markSecond] = splitWordmark(identity.name);
  // `tenant-site.ts` substitutes the product's asset pack when the row has no
  // `logoPath`, so the path is the observable difference between "this dealership
  // uploaded a logo" and "it did not".
  const logo = site.assets.wordmark;
  const hasOwnLogo = logo.src !== productDefaults.assets.wordmark.src;
  const phone = identity.contact.phoneDisplay;
  const address = identity.address.display;
  const mapsUrl = identity.mapsUrl.trim();

  // The anchors are the sections that this page really renders below the fold
  // (`ShowroomCards`, `ShowroomStock`, `PaymentRoutes`); the routes are the two
  // pages that exist. `sitePath` builds the ones that leave this document.
  const navigation: ReadonlyArray<{ label: string; href?: string }> = [
    { label: "Inicio", href: sitePath(site) },
    { label: "0 km", href: "#ofertas" },
    { label: "Usados", href: "#playon" },
    { label: "Catálogo", href: sitePath(site, "/catalogo") },
    { label: "Financiación", href: "#pago" },
    { label: "Service" },
    { label: "Repuestos" },
    { label: "Nosotros" },
  ];

  return (
    <header className="bg-background">
      <div className="mx-auto w-full max-w-[1320px] px-4 pt-5 pb-4 sm:px-7">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <Link
            href={sitePath(site)}
            aria-label={identity.name}
            className="block leading-none"
          >
            {hasOwnLogo ? (
              <Image
                src={logo.src}
                // The link carries the name: a second copy on the image would be
                // announced twice.
                alt=""
                width={logo.width}
                height={logo.height}
                // Masthead scale, so an uploaded mark carries the weight the
                // two-line wordmark has in the same slot.
                className="h-12 w-auto sm:h-14"
                preload
              />
            ) : (
              <>
                <span className="block text-[clamp(2rem,3.4vw,3rem)] leading-[0.9] font-bold tracking-[-0.035em]">
                  {markFirst}
                </span>
                {markSecond ? (
                  <span className="block text-[clamp(2rem,3.4vw,3rem)] leading-[0.9] font-bold tracking-[-0.035em]">
                    {markSecond}
                  </span>
                ) : null}
              </>
            )}
          </Link>

          <ul className="grid w-full grid-cols-2 gap-x-5 gap-y-3.5 sm:grid-cols-4 lg:w-auto lg:max-w-[640px] lg:gap-x-8">
            <ContactUnit
              label="Ventas"
              glyph={<Phone aria-hidden="true" className="size-[17px]" />}
            >
              <a
                href={whatsapp.telHref}
                className="text-foreground tabular-nums hover:underline"
              >
                {phone}
              </a>
            </ContactUnit>

            <ContactUnit
              label="Service"
              glyph={<Wrench aria-hidden="true" className="size-[17px]" />}
            >
              <a
                href={whatsapp.telHref}
                className="text-foreground tabular-nums hover:underline"
              >
                {phone}
              </a>
            </ContactUnit>

            <ContactUnit
              label="Repuestos"
              glyph={<Package aria-hidden="true" className="size-[17px]" />}
            >
              <a
                href={whatsapp.telHref}
                className="text-foreground tabular-nums hover:underline"
              >
                {phone}
              </a>
            </ContactUnit>

            <ContactUnit
              label="Cómo llegar"
              glyph={<MapPin aria-hidden="true" className="size-[17px]" />}
            >
              {address ? (
                mapsUrl ? (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground hover:underline"
                  >
                    {address}
                  </a>
                ) : (
                  <span className="text-foreground">{address}</span>
                )
              ) : null}
              {identity.hoursDisplay.length > 0 ? (
                <ul className="mt-1">
                  {identity.hoursDisplay.map((line) => (
                    <li key={line} className="tabular-nums">
                      {line}
                    </li>
                  ))}
                </ul>
              ) : null}
            </ContactUnit>
          </ul>
        </div>

        <nav aria-label="Principal" className="bg-card mt-5">
          <ul className="flex flex-wrap text-xs">
            {navigation.map((item, index) => (
              <li
                key={item.label}
                className={cn(
                  "flex flex-1 items-center justify-center px-2.5 py-3",
                  index > 0 && "border-border border-l",
                )}
              >
                {item.href ? (
                  <Link
                    href={item.href}
                    className="text-foreground underline-offset-4 hover:underline"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">{item.label}</span>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
