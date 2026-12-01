import type { Metadata } from "next";

import { ProductPlate } from "@/components/product/product-plate";

/**
 * The shell of the dealership-creation flow.
 *
 * Centred and narrow like the `(auth)` screens, and for the same reason: this is
 * one question with a form, not a place to work in. It is a separate layout
 * rather than a shared one because these pages need a **session**, while the
 * `(auth)` group exists to stay reachable without one — and `src/app/onboarding/`
 * is also the segment the wizard's slug validation reserves for the product.
 *
 * The plate is the product's text wordmark, not a dealership's pack asset: the
 * person using this screen does not have a dealership yet, which is the whole
 * point of the screen. See `ProductPlate` for why the wordmark is text.
 */

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-background flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-xl flex-col items-center gap-8">
        <ProductPlate />

        {children}
      </div>
    </div>
  );
}
