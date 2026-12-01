import Link from "next/link";

import { PRODUCT } from "@/site/product";

/**
 * The domain home: the product's landing (S7).
 *
 * It is a placeholder on purpose. T4 writes the real one with the UI skills;
 * what matters here is that `/` is the *platform*, not a dealership: the
 * dealerships live under `/{slug}`, which is why this page names the product and
 * links to the demo site instead of rendering a catalog, a header or a footer of
 * somebody's business.
 *
 * No identity data is imported, hardcoded or defaulted: a visitor who lands on
 * the product must not read a dealership's name, phone or address, which is the
 * whole reason this route stopped being one.
 */
export default function ProductLandingPage() {
  return (
    <main className="bg-background text-foreground flex min-h-svh flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <h1 className="max-w-2xl text-[clamp(32px,5vw,56px)] leading-[1.05] font-black tracking-[-0.03em] text-balance">
        {PRODUCT.name}
      </h1>

      <p className="text-subtle-foreground max-w-xl text-base leading-relaxed text-pretty">
        {PRODUCT.description} Creá tu concesionaria, publicá tus autos y
        compartí un solo link con tus clientes.
      </p>

      <div className="mt-2 flex flex-col items-center gap-3 sm:flex-row">
        <Link
          href="/signup"
          className="bg-primary text-primary-foreground hover:bg-primary/90 flex h-11 items-center justify-center px-6 font-mono text-[11px] font-bold tracking-[0.16em] uppercase transition-colors"
        >
          Crear mi concesionaria
        </Link>
        <Link
          href="/demo"
          className="border-line-strong hover:bg-accent flex h-11 items-center justify-center border px-6 font-mono text-[11px] tracking-[0.16em] uppercase transition-colors"
        >
          Ver una concesionaria de ejemplo
        </Link>
      </div>
    </main>
  );
}
