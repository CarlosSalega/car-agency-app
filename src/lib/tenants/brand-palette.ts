/**
 * The colours a dealership may choose from, and the text colour that was
 * measured against each one.
 *
 * **Two decisions, both deliberate:**
 *
 * 1. **A palette, not a colour input.** `Tenant.brandForeground` is the colour of
 *    the text drawn *on* the brand fill (buttons, the selected filter chip), and
 *    a free hex would let a person pick a fill that swallows its own label. The
 *    foreground is therefore part of the preset and never derived at runtime.
 * 2. **The values come from the ramp the product already ships** (`globals.css`
 *    and the demo theme): `#6ea8fe` is the neutral brand pair, and the other four
 *    are the status tokens, each already paired with black text. A new colour
 *    here is a new contrast measurement, not a swatch somebody liked.
 *
 * Pure and client-safe: the wizard renders the swatches, the request validates
 * against them, and the server looks the foreground up when it writes the row.
 */
export interface BrandPreset {
  /** Stable id, used as the radio group's value and never shown. */
  readonly id: string;
  /** Spanish name, read by a screen reader and by nothing else. */
  readonly label: string;
  readonly brand: string;
  /** Text drawn on top of `brand`. */
  readonly brandForeground: string;
}

export const BRAND_PRESETS: readonly BrandPreset[] = [
  { id: "azul", label: "Azul", brand: "#6ea8fe", brandForeground: "#121212" },
  { id: "verde", label: "Verde", brand: "#4ade80", brandForeground: "#000000" },
  { id: "ambar", label: "Ámbar", brand: "#fcd34d", brandForeground: "#000000" },
  {
    id: "naranja",
    label: "Naranja",
    brand: "#ff8a4c",
    brandForeground: "#000000",
  },
  { id: "rojo", label: "Rojo", brand: "#ff5c5c", brandForeground: "#000000" },
] as const;

/**
 * The text colour for a brand fill, or `null` when the colour is not ours.
 *
 * `null` rather than a default: a caller that receives it knows the value did
 * not come from the palette and can refuse it, which is what keeps an arbitrary
 * hex out of the tenant row.
 */
export function brandForegroundFor(brand: string): string | null {
  const preset = BRAND_PRESETS.find(
    (candidate) => candidate.brand.toLowerCase() === brand.trim().toLowerCase(),
  );

  return preset?.brandForeground ?? null;
}
