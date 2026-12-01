import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { headerContent } from "@/data/header";
import { activeSite } from "@/site/active";

/**
 * The shell of the dealership-creation flow.
 *
 * Centred and narrow like the `(auth)` screens, and for the same reason: this is
 * one question with a form, not a place to work in. It is a separate layout
 * rather than a shared one because these pages need a **session**, while the
 * `(auth)` group exists to stay reachable without one — and `src/app/onboarding/`
 * is also the segment the wizard's slug validation reserves for the product.
 *
 * The plate is the product's own pack (`activeSite`), not a dealership's: the
 * person using this screen does not have one yet, which is the whole point of
 * the screen.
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
  const { logo } = headerContent(activeSite);

  return (
    <div className="bg-background flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-xl flex-col items-center gap-8">
        <Link href="/" className="inline-flex items-center gap-2">
          <Image
            src={logo.src}
            alt={logo.alt}
            width={logo.width}
            height={logo.height}
            className="size-16"
          />
        </Link>

        {children}
      </div>
    </div>
  );
}
