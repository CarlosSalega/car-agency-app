import type { Metadata } from "next";

import { ProductPlate } from "@/components/product/product-plate";

/**
 * Shell for the pages that must be reachable **before** a session exists:
 * password reset and, later, email verification and the second factor.
 *
 * They live outside `/admin` on purpose. `/admin`'s layout sends every
 * session-less request to `/admin/login`, so hosting recovery there would mean
 * carving exceptions into the guard -- each one a hole a future route inherits.
 * Here the guard stays absolute and this route group stays public by
 * construction.
 */

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Auth screens belong to the product, not to a dealership: the plate is the
  // product's text wordmark. A dealership pack asset here would put one
  // dealership's logo on a surface where the visitor has not chosen any yet.
  return (
    <div className="bg-background flex min-h-dvh items-center justify-center p-4">
      <div className="flex w-full max-w-md flex-col items-center space-y-8">
        <ProductPlate />

        {children}
      </div>
    </div>
  );
}
