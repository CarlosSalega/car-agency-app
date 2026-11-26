/**
 * The landing's call-to-action styles, in one place.
 *
 * The product's public pages already speak one language for actions: a square,
 * 44px-tall block with a small uppercase mono label (`Hero.tsx`, `SiteHeader.tsx`
 * and `Footer.tsx` on the dealership side). The shadcn `Button` is the *app's*
 * control — rounded, sans, shadowed — and pulling it onto a marketing page would
 * make the landing look like a different product than the demo it links to, so
 * these are plain links with the same visual grammar.
 *
 * The focus treatment mirrors `Button` (`focus-visible:ring-2 ring-ring
 * ring-offset-2`), so a keyboard user gets the one focus ring the app uses
 * everywhere instead of a second, marketing-only style.
 */
const CTA_BASE =
  "inline-flex h-11 items-center justify-center px-6 font-mono text-[11px] font-bold tracking-[0.16em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/** The action itself, on the page's dark ground: `--primary` is the near-white. */
export const ctaPrimary = `${CTA_BASE} bg-primary text-primary-foreground hover:bg-primary/90`;

/** The second action, never competing with the first. */
export const ctaOutline = `${CTA_BASE} border border-line-strong text-foreground hover:bg-accent`;

/** The same action inside the inverted closing band. */
export const ctaOnPrimary = `${CTA_BASE} bg-background text-foreground hover:bg-ground`;

/** The same second action inside the inverted closing band. */
export const ctaOutlineOnPrimary = `${CTA_BASE} border border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10`;

/** A plain text link (header, footer): no box, one underline on hover. */
export const textLink =
  "text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
