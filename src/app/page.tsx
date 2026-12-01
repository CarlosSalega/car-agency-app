import { ProductLanding } from "@/components/product/product-landing";

/**
 * The domain home: the product's landing (S7).
 *
 * It is the *platform*, not a dealership. A dealership's site lives under its own
 * slug (`/demo`, `/{slug}`), composed per request from its tenant row, and it is
 * reachable from here as the example. That is why this route renders no catalogue,
 * no dealer structured data and no identity data of anybody's business: a visitor
 * who lands on the product must not read a dealership's name, phone or address,
 * which is the whole reason this route stopped being one.
 *
 * The sections live in `src/components/product/`; the page composes them and owns
 * nothing else.
 */
export default function ProductLandingPage() {
  return <ProductLanding />;
}
