"use client";

import { useEffect } from "react";

import { PublicQueryError } from "@/components/public-query-error";

/**
 * A catalogue query that failed (T7's finding, closed in T8).
 *
 * The boundary receives no route params, so it has no tenant row to compose and
 * hands none down: `PublicQueryError` renders the product's own chrome rather
 * than the demo client's header and footer on this dealership's page.
 */

type AutosErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function AutosError({ error, reset }: AutosErrorProps) {
  useEffect(() => {
    console.error("Catalog query failed", error);
  }, [error]);

  return <PublicQueryError reset={reset} />;
}
