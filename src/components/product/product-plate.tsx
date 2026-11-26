import Link from "next/link";

import { PRODUCT } from "@/site/product";

/**
 * The product's plate on a centred shell — `(auth)` and `/onboarding`.
 *
 * The wordmark is **text from `PRODUCT`**, never a dealership's logo image:
 * these screens belong to the person who does not have a dealership yet (or is
 * recovering access to one), and every pack asset belongs to some dealership.
 * A text wordmark also cannot distort: the demo pack's wordmark is a 179×19
 * strip, and any square container bends it into an unreadable blob.
 */
export function ProductPlate() {
  return (
    <Link
      href="/"
      aria-label={PRODUCT.name}
      className="focus-visible:ring-ring inline-flex items-center rounded-sm text-[13px] font-black tracking-[0.14em] uppercase transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      {PRODUCT.name}
    </Link>
  );
}
