import { ProductFeatures } from "./product-features";
import { ProductFinalCta } from "./product-final-cta";
import { ProductFooter } from "./product-footer";
import { ProductHeader } from "./product-header";
import { ProductHero } from "./product-hero";
import { ProductHowItWorks } from "./product-how-it-works";

/**
 * The product landing (S1, S7): what the platform does, and the invitation to
 * create a dealership.
 *
 * Every section is a plain server component with no client state, so the page
 * ships as markup and CSS and the content is there even if a script never runs.
 *
 * What it is deliberately *not*: a dealership site. No catalogue, no car, no
 * dealer JSON-LD, no floating WhatsApp button and no phone or address. A
 * dealership's identity arrives per request from its tenant row under `/{slug}`
 * (T2); the platform has a name of its own (`PRODUCT`) and this page uses only
 * that.
 */
export function ProductLanding() {
  return (
    <div className="bg-background text-foreground flex min-h-svh flex-col">
      <ProductHeader />

      <main id="main-content" className="flex-1">
        <ProductHero />
        <ProductHowItWorks />
        <ProductFeatures />
        <ProductFinalCta />
      </main>

      <ProductFooter />
    </div>
  );
}
