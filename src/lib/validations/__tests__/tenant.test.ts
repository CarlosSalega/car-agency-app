import { describe, expect, it } from "vitest";

import { brandForegroundFor, BRAND_PRESETS } from "@/lib/tenants/brand-palette";
import {
  createDealershipSchema,
  dealershipPhoneSchema,
  tenantSlugSchema,
} from "@/lib/validations/tenant";

/**
 * The rules the onboarding wizard (T5) enforces before a dealership exists.
 *
 * Three of them carry weight beyond "the form looks right":
 *
 * 1. **The slug is a public URL segment** (S3), so it has to stay inside the one
 *    shape the `/[tenant]` route can serve and cannot take a segment the product
 *    already owns (`/admin`, `/onboarding`, `/autos`…): a dealership that took
 *    one of those would be unreachable behind the app's own route.
 * 2. **The phone is stored E.164-ish** because the same value feeds the `tel:`
 *    link, the `wa.me` digits and the printed number (`tenant-site.ts`). A local
 *    number without the country code only dials from the dealership's own
 *    province.
 * 3. **The colour must come from the palette.** `brandForeground` (the text on
 *    the brand fill) is a per-preset lookup, so an arbitrary hex would put text
 *    nobody measured onto the dealership's buttons.
 */

type Failure = {
  success: false;
  error: { issues: { message: string; path: PropertyKey[] }[] };
};

function failureOf(result: { success: boolean }): Failure {
  if (result.success) throw new Error("expected the input to be rejected");
  return result as Failure;
}

function messagesOf(result: { success: boolean }): string[] {
  return failureOf(result).error.issues.map((issue) => issue.message);
}

describe("tenantSlugSchema", () => {
  it("accepts lowercase words joined by single hyphens", () => {
    expect(tenantSlugSchema.parse("autos-del-centro")).toBe("autos-del-centro");
  });

  it("trims, lowercases and joins words typed with spaces", () => {
    expect(tenantSlugSchema.parse("  Autos del Centro ")).toBe(
      "autos-del-centro",
    );
  });

  it("rejects a slug shorter than three characters", () => {
    expect(messagesOf(tenantSlugSchema.safeParse("ab"))).toEqual([
      "El link tiene que tener al menos 3 caracteres",
    ]);
  });

  it("rejects a slug longer than forty characters", () => {
    expect(messagesOf(tenantSlugSchema.safeParse("a".repeat(41)))).toEqual([
      "El link no puede superar los 40 caracteres",
    ]);
  });

  it.each([
    "autos del centro!",
    "-autos",
    "autos-",
    "autos--del-centro",
    "autos_del_centro",
    "autos.del.centro",
  ])("rejects the malformed slug %s", (slug) => {
    expect(messagesOf(tenantSlugSchema.safeParse(slug))[0]).toContain(
      "minúsculas",
    );
  });

  it("rejects a segment the product's own routes already own", () => {
    expect(messagesOf(tenantSlugSchema.safeParse("onboarding"))).toEqual([
      "Ese link está reservado por el sistema, elegí otro",
    ]);
  });
});

describe("dealershipPhoneSchema", () => {
  it("accepts one E.164 number and keeps it as it is", () => {
    expect(dealershipPhoneSchema.parse("+5493425551234")).toBe(
      "+5493425551234",
    );
  });

  it("drops the spaces, dashes and brackets a person types", () => {
    expect(dealershipPhoneSchema.parse("+54 9 342 555-1234")).toBe(
      "+5493425551234",
    );
  });

  it("rejects a number with no country code", () => {
    expect(
      messagesOf(dealershipPhoneSchema.safeParse("3425551234"))[0],
    ).toContain("código de país");
  });
});

describe("createDealershipSchema", () => {
  const valid = {
    name: "Autos del Centro",
    phone: "+5493425551234",
    slug: "autos-del-centro",
    brand: BRAND_PRESETS[0].brand,
    logoKey: "car-agency-app/logos/abc123",
  };

  it("accepts the whole wizard payload", () => {
    expect(createDealershipSchema.parse(valid)).toEqual(valid);
  });

  it("treats the logo and the colour as optional", () => {
    const parsed = createDealershipSchema.parse({
      name: "Autos del Centro",
      phone: "+5493425551234",
      slug: "autos-del-centro",
      brand: "",
      logoKey: "",
    });

    expect(parsed).toMatchObject({ brand: undefined, logoKey: undefined });
  });

  it("rejects a colour that is not one of the presets", () => {
    expect(
      messagesOf(
        createDealershipSchema.safeParse({ ...valid, brand: "#123456" }),
      ),
    ).toEqual(["Elegí uno de los colores de la paleta"]);
  });

  it("rejects a field the wizard does not own", () => {
    expect(
      createDealershipSchema.safeParse({ ...valid, status: "SUSPENDED" })
        .success,
    ).toBe(false);
  });

  it("requires a name and a phone", () => {
    const failure = failureOf(
      createDealershipSchema.safeParse({ slug: "autos-del-centro" }),
    );

    expect(failure.error.issues.map((issue) => issue.path[0])).toEqual(
      expect.arrayContaining(["name", "phone"]),
    );
  });
});

describe("the brand palette", () => {
  it("gives every preset a foreground it was measured against", () => {
    for (const preset of BRAND_PRESETS) {
      expect(brandForegroundFor(preset.brand)).toBe(preset.brandForeground);
    }
  });

  it("resolves an unknown colour to nothing rather than guessing", () => {
    expect(brandForegroundFor("#123456")).toBeNull();
  });
});
