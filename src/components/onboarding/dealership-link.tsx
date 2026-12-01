"use client";

import { Link2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

/**
 * The dealership's address, ready to hand out.
 *
 * Two affordances, one fact: the anchor opens the site the way a visitor will,
 * and the button copies the absolute URL because that is what a person pastes
 * into WhatsApp. The absolute form is assembled in the browser from the current
 * origin — the server does not need to know which host it is served on, and the
 * relative href keeps the link working inside the app.
 */
export function DealershipLink({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${slug}`);
      setCopied(true);
      toast.success("Link copiado");
    } catch {
      toast.error("No pudimos copiar el link. Copialo desde el navegador.");
    }
  };

  return (
    <div className="border-border bg-ground flex items-center justify-between gap-3 rounded-md border px-4 py-3">
      <a
        href={`/${slug}`}
        target="_blank"
        rel="noopener noreferrer"
        className="focus-visible:ring-ring truncate text-base underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        /{slug}
      </a>

      <Button type="button" variant="outline" size="sm" onClick={copy}>
        <Link2 data-icon="inline-start" aria-hidden="true" />
        {copied ? "Copiado" : "Copiar"}
      </Button>
    </div>
  );
}
