"use client";

import { useEffect } from "react";

import { PublicQueryError } from "@/components/public-query-error";

type CarDetailErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function CarDetailError({ error, reset }: CarDetailErrorProps) {
  useEffect(() => {
    console.error("Car detail query failed", error);
  }, [error]);

  // No `site`, no catalogue link: an error boundary gets no params, so this
  // segment cannot resolve which dealership failed. The component falls back to
  // the product's own chrome rather than the demo client's (T7 finding, closed in
  // T8); `/{slug}/catalogo` is the link a resolved caller can have.
  return <PublicQueryError reset={reset} />;
}
