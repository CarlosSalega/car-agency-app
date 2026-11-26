import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProductPlate } from "@/components/product/product-plate";
import { PRODUCT } from "@/site/product";

describe("ProductPlate", () => {
  it("renders the product's text wordmark, never a dealership logo image", () => {
    const { container } = render(<ProductPlate />);
    expect(container.textContent).toContain(PRODUCT.name);
    expect(container.querySelector("img")).toBeNull();
  });
});
