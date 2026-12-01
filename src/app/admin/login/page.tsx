import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/login-form";
import { ProductPlate } from "@/components/product/product-plate";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function LoginPage() {
  const session = await getSession();

  if (session) {
    redirect("/admin");
  }

  // The login belongs to the product, not to a dealership: the plate is the
  // product's text wordmark (the demo pack's wordmark is a 179×19 strip that
  // distorts in any square container, and it is some dealership's brand).
  return (
    <div className="bg-background flex min-h-dvh items-center justify-center p-4">
      <div className="flex w-full max-w-md flex-col items-center space-y-8">
        <ProductPlate />

        <LoginForm />
      </div>
    </div>
  );
}
