import { describe, expect, it } from "vitest";

import { signupSchema } from "@/lib/validations/auth";

/**
 * The client half of the sign-up guard.
 *
 * better-auth is what actually refuses a protected field (`input: false`), but
 * the form should never build such a payload in the first place: `.strict()`
 * here means an extra key is a validation error instead of something that
 * silently travels to the server and gets dropped there.
 */

function validInput() {
  return {
    name: "Concesionaria Nueva",
    email: "Duenio@Ejemplo.com",
    password: "secreto1234",
    confirmPassword: "secreto1234",
  };
}

describe("signupSchema", () => {
  it("normalizes the email and accepts a complete payload", () => {
    const result = signupSchema.safeParse(validInput());

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      name: "Concesionaria Nueva",
      email: "duenio@ejemplo.com",
    });
  });

  it("rejects a protected field smuggled into the payload", () => {
    const result = signupSchema.safeParse({ ...validInput(), role: "ADMIN" });

    expect(result.success).toBe(false);
  });

  it("requires a name", () => {
    const result = signupSchema.safeParse({ ...validInput(), name: "  " });

    expect(result.success).toBe(false);
  });

  it("rejects a malformed email", () => {
    const result = signupSchema.safeParse({
      ...validInput(),
      email: "no-es-un-email",
    });

    expect(result.success).toBe(false);
  });

  it("requires the 8 characters better-auth enforces anyway", () => {
    const result = signupSchema.safeParse({
      ...validInput(),
      password: "corta",
      confirmPassword: "corta",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a mismatched confirmation on the confirmation field", () => {
    const result = signupSchema.safeParse({
      ...validInput(),
      confirmPassword: "secreto1235",
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ["confirmPassword"],
      message: "Las contraseñas no coinciden",
    });
  });
});
