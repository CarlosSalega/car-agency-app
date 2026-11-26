import { SquareLoader } from "@/components/ui/square-loader";

/**
 * The global loading state, product surface (S7/T7).
 *
 * It used to render the build-time `activeSite` — which is the demo client — so a
 * navigation showed one dealership's wordmark over the product's own pages, and
 * over another dealership's while its tenant row was still loading. Since T7 this
 * file names no business: it is the skeleton of the **product's** header, and the
 * grey block where a logo goes is a placeholder, exactly like the nav bars.
 *
 * The rest of the reasons survive from the previous version because they were
 * right:
 *
 * 1. It carries a **skeleton of the header** — placeholder bars where the logo,
 *    the nav, the search and the call to action go — because the header lives
 *    inside each page, not in a shared layout, so navigating unmounts it and
 *    mounts it again. Keeping the shape in place hides that blink.
 * 2. The placeholders are the real heights, so when the page arrives nothing moves.
 * 3. They are not the real controls: a nav link here would point at a section
 *    that does not exist yet, and a search box would search a page that is still
 *    loading. Grey blocks say "coming" without lying.
 *
 * It is a flow container, not a `fixed inset-0` overlay with `backdrop-blur`:
 * blocking and blurring the whole page for a navigation that lasts a few hundred
 * milliseconds makes the wait feel longer.
 */
export default function GlobalLoading() {
  return (
    <div className="bg-background flex min-h-screen flex-col">
      <header className="border-border bg-background border-b">
        <div className="mx-auto flex min-h-[56px] w-full max-w-[1320px] items-center gap-2 px-4 py-2 md:min-h-[68px] md:gap-6 md:px-8 xl:gap-8">
          {/* El logo: un bloque, no la marca de ninguna concesionaria. */}
          <span
            aria-hidden="true"
            className="bg-surface block h-4 w-24 md:h-5 md:w-28"
          />

          {/* Nav: cinco etiquetas, sólo en escritorio. */}
          <div aria-hidden="true" className="ml-4 hidden gap-6 xl:flex">
            {[68, 52, 40, 64, 56].map((width) => (
              <span
                key={width}
                className="bg-surface h-2.5"
                style={{ width }}
              />
            ))}
          </div>

          <div
            aria-hidden="true"
            className="ml-auto hidden items-center gap-4 md:flex"
          >
            <span className="border-line-strong h-[38px] w-full max-w-[340px] min-w-[200px] border" />
            <span className="bg-surface h-11 w-[107px]" />
          </div>

          {/* Acciones de mobile: dos cuadrados del tamaño de los botones. */}
          <div
            aria-hidden="true"
            className="ml-auto flex items-center gap-2 xl:hidden"
          >
            <span className="border-line-strong size-10 border md:hidden" />
            <span className="border-line-strong size-10 border" />
          </div>
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center">
        <SquareLoader />
      </div>
    </div>
  );
}
