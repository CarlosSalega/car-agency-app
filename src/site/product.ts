import type { Metadata } from "next";

import type { SiteAssets, SiteSeo, SiteTheme } from "./contract";
import { resolveSiteUrl } from "./deployment";
import { demo } from "./demo";

/**
 * The product's own layer, as opposed to a dealership's.
 *
 * Two things need this since the SaaS pivot:
 *
 * 1. **The domain home is the product landing (S7).** It is not a dealership, so
 *    it cannot take its name from a tenant row; the platform needs a name of its
 *    own.
 * 2. **A tenant row may be incomplete.** The wizard (T5) is what collects a
 *    dealership's colours and photos; until then a freshly created tenant has no
 *    `brand`, no `logoPath` and no `heroPath`, and its site still has to render.
 *    The fallbacks are the pack this repository ships — the product's defaults,
 *    not another dealership's identity.
 *
 * This file lives inside the seam because it holds values with no business
 * identity in them: neutral demo colours, the paths of the product's own assets,
 * and the generic wording of a WhatsApp message.
 */

/** The platform itself, as the landing and the document title present it.
 *
 * `name` is the project's actual name, not a slogan: a wordmark that reads as
 * a catchphrase is neither a name nor a slogan, and the owner corrected it
 * (feature log L7). The value proposition lives in the landing's hero, where
 * it belongs.
 */
export const PRODUCT = {
  name: "Car Agency App",
  description:
    "Publicá tu catálogo de autos, compartí un link y recibí consultas.",
} as const;

/**
 * What a tenant inherits when one of its columns is empty.
 *
 * The theme and the assets are read from the demo package rather than copied:
 * `theme.css` and `theme.ts` are already pinned together by a test, and a third
 * copy of the same two colours is a third chance for them to drift.
 */
export const productDefaults: {
  theme: SiteTheme;
  assets: SiteAssets;
  locale: SiteSeo["locale"];
  whatsapp: { message: string; prompt: string };
  copy: { description(name: string): string; dealer(name: string): string };
} = {
  theme: demo.theme,
  assets: demo.assets,
  locale: demo.seo.locale,
  // Generic wording: a tenant row has no column for these yet, and borrowing
  // the demo client's sentence would put "sitio de ejemplo" on a real
  // dealership's WhatsApp button.
  whatsapp: {
    message: "¡Hola! Quiero hacer una consulta.",
    prompt: "¿Querés consultar por un auto del catálogo?",
  },
  copy: {
    description: (name) => `Catálogo de autos usados y 0 km de ${name}.`,
    dealer: (name) =>
      `Concesionaria multimarcas de autos usados y 0 km - ${name}`,
  },
};

/**
 * The document defaults of the product's own pages.
 *
 * A dealership's pages override these from its tenant row (see
 * `src/app/[tenant]/layout.tsx`); the root layout carries them so `/`, `/admin`
 * and the auth screens stop announcing whichever dealership the build was
 * pointed at.
 */
export function buildProductMetadata(): Metadata {
  const url = resolveSiteUrl();
  const image = productDefaults.assets.preview;

  return {
    metadataBase: new URL(url),
    title: PRODUCT.name,
    description: PRODUCT.description,
    openGraph: {
      title: PRODUCT.name,
      description: PRODUCT.description,
      url,
      siteName: PRODUCT.name,
      images: [
        {
          url: `${url}${image.src}`,
          width: image.width,
          height: image.height,
          alt: PRODUCT.name,
        },
      ],
      locale: productDefaults.locale,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: PRODUCT.name,
      description: PRODUCT.description,
      images: [`${url}${image.src}`],
    },
    icons: {
      icon: productDefaults.assets.favicon,
      apple: productDefaults.assets.appleIcon,
    },
  };
}
