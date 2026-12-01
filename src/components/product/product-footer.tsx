import Link from "next/link";

import { PRODUCT } from "@/site/product";

import { textLink } from "./cta";

/**
 * The footer, and nothing else in it.
 *
 * The product's name and the way back into an existing account. No address, no
 * phone, no hours and no category links: `/` belongs to the platform, and every
 * one of those facts belongs to a dealership that lives under its own slug.
 *
 * The sign-in destination is `/admin/login`, which is where the product's one
 * login screen is. A bare `/login` reads better but has no route in this app, and
 * a footer link that 404s is worse than a longer href.
 */
export function ProductFooter() {
  return (
    <footer className="border-border border-t">
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 px-7 py-10 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] font-black tracking-[0.14em] uppercase">
          {PRODUCT.name}
        </p>

        <Link
          href="/admin/login"
          className={`${textLink} text-subtle-foreground hover:text-foreground`}
        >
          ¿Ya tenés cuenta? Ingresá
        </Link>
      </div>
    </footer>
  );
}
