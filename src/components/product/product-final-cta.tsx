import Link from "next/link";

import { ctaOnPrimary, ctaOutlineOnPrimary } from "./cta";

/**
 * The closing band: the page's single field of colour.
 *
 * Every other section sits on the dark ground, so this one inverts them — the
 * action colour (`--primary`, the near-white) fills the screen once and the
 * invitation is the loudest thing on the page. That is the whole reason the
 * section exists; it repeats the hero's action rather than adding a new claim.
 *
 * The buttons invert with the band: the primary one becomes the page's dark
 * surface, so there is exactly one filled block and it is still the action.
 */
export function ProductFinalCta() {
  return (
    <section
      aria-labelledby="empezar"
      className="bg-primary text-primary-foreground"
    >
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-8 px-7 py-16 sm:py-20 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <div>
          <h2
            id="empezar"
            className="max-w-[24ch] text-[clamp(28px,3.6vw,46px)] leading-[1] font-black tracking-[-0.035em] text-balance"
          >
            Creá tu concesionaria y publicá tu primer auto
          </h2>
          <p className="text-primary-foreground/80 mt-4 max-w-[46ch] text-[15px] leading-relaxed">
            Te registrás con tu email. Después completás los datos de la
            concesionaria y el catálogo queda online.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
          <Link href="/signup" className={ctaOnPrimary}>
            Crear tu concesionaria
          </Link>
          <Link href="/demo" className={ctaOutlineOnPrimary}>
            Ver un ejemplo
          </Link>
        </div>
      </div>
    </section>
  );
}
