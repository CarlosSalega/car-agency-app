import Link from "next/link";

import { PRODUCT } from "@/site/product";

import { ctaPrimary, textLink } from "./cta";

/**
 * The platform's header: its own name, a way to look before signing up, and the
 * action.
 *
 * Two things are deliberate:
 *
 * 1. **The wordmark is text from `PRODUCT`**, not a dealership's logo. `/` is the
 *    platform (S7), so it cannot borrow the demo pack's mark; `PRODUCT.name`
 *    already exists for exactly this page.
 * 2. **It wraps instead of shrinking.** At 320px the name and the two actions do
 *    not fit on one line, so the actions drop to a second row inside the same
 *    bar (`flex-wrap` + `gap-y`). Nothing is hidden behind a menu: the two things
 *    a visitor can do here are the two things they came for.
 */
export function ProductHeader() {
  return (
    <header className="border-border bg-background sticky top-0 z-40 border-b">
      <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-7">
        <Link
          href="/"
          className="focus-visible:ring-ring text-[13px] font-black tracking-[0.14em] uppercase transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {PRODUCT.name}
        </Link>

        <nav
          aria-label="Producto"
          className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-3"
        >
          <Link
            href="/demo"
            className={`${textLink} text-subtle-foreground hover:text-foreground`}
          >
            Ver un ejemplo
          </Link>
          <Link href="/signup" className={ctaPrimary}>
            Crear tu concesionaria
          </Link>
        </nav>
      </div>
    </header>
  );
}
