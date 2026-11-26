import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The sign-up form, as a client of better-auth's `/sign-up/email` endpoint.
 *
 * What matters here is the payload: the endpoint decides the role and the
 * account state, so the form must send exactly the four fields it owns -- and
 * never a `role`, `isActive` or `tenantId`, not even an empty one. A form that
 * padded the body would be relying on the server to strip it, which is the
 * arrangement `input: false` exists to make unnecessary.
 */

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { SignupForm } from "@/components/auth/signup-form";
import { toast } from "sonner";

const fetchMock = vi.fn();

function fill(values: {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}) {
  if (values.name !== undefined) {
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: values.name },
    });
  }

  if (values.email !== undefined) {
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: values.email },
    });
  }

  if (values.password !== undefined) {
    fireEvent.change(screen.getByLabelText("Contraseña"), {
      target: { value: values.password },
    });
  }

  if (values.confirmPassword !== undefined) {
    fireEvent.change(screen.getByLabelText("Repetir contraseña"), {
      target: { value: values.confirmPassword },
    });
  }
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
}

function fillValidly() {
  fill({
    name: "Concesionaria Nueva",
    email: "duenio@ejemplo.com",
    password: "secreto1234",
    confirmPassword: "secreto1234",
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SignupForm", () => {
  it("posts only name, email, password and the verification callback", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ user: { role: "OWNER" } }),
    });

    render(<SignupForm />);
    fillValidly();
    submit();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchMock.mock.calls[0];

    expect(url).toBe("/api/auth/sign-up/email");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");

    expect(JSON.parse(init.body)).toEqual({
      name: "Concesionaria Nueva",
      email: "duenio@ejemplo.com",
      password: "secreto1234",
      callbackURL: `${window.location.origin}/verify-email`,
    });
  });

  it("does not call the server when the confirmation does not match", async () => {
    render(<SignupForm />);
    fillValidly();
    fill({ confirmPassword: "otra-cosa" });
    submit();

    expect(
      await screen.findByText("Las contraseñas no coinciden"),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains a taken address in Spanish and stays on the form", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({
        code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
        message: "User already exists. Use another email.",
      }),
    });

    render(<SignupForm />);
    fillValidly();
    submit();

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Ya existe una cuenta con este email. Iniciá sesión.",
      );
    });
  });
});
