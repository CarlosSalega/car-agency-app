import Link from "next/link";

import { ctaOutline, ctaPrimary } from "./cta";

/**
 * The hero, and the page's one idea: **the link**.
 *
 * A dealership's product is not the catalogue it is the one address it sends to
 * everybody — the one that opens the catalogue, each car's page and the inquiry
 * form. So the right half of the first screen is that address, set as the artefact
 * it is, and the three places it gets used. No screenshot of a dashboard: the
 * product has one, but a marketing page that fakes its own interface is the
 * weakest picture a software page can carry.
 *
 * Composition: an asymmetric split inside one frame, the sentence on the left and
 * the artefact on the right. Everything below this section is a band, so the split
 * is the only place the page divides in two.
 *
 * Copy: the headline is the value proposition verbatim in voseo — publish your
 * cars online, share one link — and the sentence under it says plainly what that
 * means.
 */
export function ProductHero() {
  return (
    <section className="bg-ground border-border border-b">
      <div className="mx-auto grid w-full max-w-[1320px] gap-12 px-7 py-16 sm:py-20 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-28">
        <div className="lg:col-span-7">
          <h1 className="text-[clamp(34px,5vw,64px)] leading-[0.98] font-black tracking-[-0.035em] text-balance">
            Publicá tus autos online.{" "}
            <span className="block">Compartí un solo link.</span>
          </h1>

          <p className="text-subtle-foreground mt-6 max-w-[46ch] text-[17px] leading-relaxed">
            Tu concesionaria en la web, con catálogo propio y las consultas
            guardadas. Cargás los autos una vez y el link lo compartís donde
            quieras.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup" className={ctaPrimary}>
              Crear tu concesionaria
            </Link>
            <Link href="/demo" className={ctaOutline}>
              Ver un ejemplo
            </Link>
          </div>
        </div>

        <aside
          aria-label="El link que compartís"
          className="border-line-strong bg-card border p-6 sm:p-8 lg:col-span-5"
        >
          <p className="text-muted-foreground font-mono text-[11px] tracking-[0.16em] uppercase">
            El link de tu concesionaria
          </p>

          <p className="mt-4 text-[clamp(22px,2.6vw,30px)] leading-none font-bold tracking-[-0.03em] break-all">
            <span className="text-muted-foreground">/</span>tu-concesionaria
          </p>

          <p className="text-subtle-foreground mt-3 text-sm leading-relaxed">
            Abre tu catálogo, la ficha de cada auto y el formulario de consulta.
          </p>

          <ul className="border-border text-subtle-foreground mt-6 grid gap-2 border-t pt-5 text-sm">
            <li>En tu bio de Instagram</li>
            <li>En el estado de WhatsApp</li>
            <li>En cada mensaje que mandás</li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
