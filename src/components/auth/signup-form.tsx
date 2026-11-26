"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle } from "lucide-react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { signupSchema, type SignupInput } from "@/lib/validations/auth";

/**
 * Better-auth's error codes, translated once.
 *
 * The form must not repeat the endpoint's default message: an account that
 * already exists in Spanish is a sentence the user can act on, and this screen
 * is the first time they see the account namespace is shared. `code` is stable
 * (`message` is not) and is what the endpoint returns.
 */
const ERROR_COPY: Record<string, string> = {
  USER_ALREADY_EXISTS: "Ya existe una cuenta con este email. Iniciá sesión.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "Ya existe una cuenta con este email. Iniciá sesión.",
  INVALID_EMAIL: "Por favor ingresá un email válido",
  PASSWORD_TOO_SHORT: "La contraseña debe tener al menos 8 caracteres",
};

/**
 * Creates the account of a dealership owner (S4).
 *
 * It sends **four** fields and nothing else: the role, `isActive` and the
 * tenant are the server's decision (see `src/lib/auth/server.ts`), and a form
 * that offered to send them would be advertising an input nobody may use.
 *
 * The account is created signed in, so the next screen is the onboarding wizard
 * (T5): signing up creates an OWNER with no dealership, and `/onboarding` is the
 * only screen that can give the account one. The admin layout would bounce a
 * tenantless owner back there anyway; going straight avoids the round trip.
 */
export function SignupForm() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
    mode: "onChange",
  });

  const onSubmit = async (data: SignupInput) => {
    if (isSubmitting) return;

    try {
      const res = await fetch("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          password: data.password,
          // Absolute on purpose: better-auth validates `callbackURL` against
          // the trusted origin, and this is where the user lands after
          // confirming the address.
          callbackURL: `${window.location.origin}/verify-email`,
        }),
        credentials: "include",
      });

      const body = await res.json().catch(() => null);

      if (!res.ok) {
        toast.error(
          ERROR_COPY[body?.code] ??
            "No pudimos crear tu cuenta. Intentá de nuevo.",
        );
        return;
      }

      toast.success("¡Cuenta creada!");
      // A full page load, not a client navigation: the response just created
      // the session, and the next screen has to read it from scratch.
      window.location.href = "/onboarding";
    } catch {
      toast.error("Error de conexión con el servidor");
    }
  };

  return (
    <Card className="bg-card mx-auto w-full max-w-sm border-0 py-8">
      <CardHeader>
        <CardTitle className="text-center">Crear cuenta</CardTitle>

        <CardDescription className="text-center">
          Registrate y creá tu concesionaria digital.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nombre</Label>

              <Input
                id="name"
                placeholder="Tu nombre"
                autoComplete="name"
                autoFocus
                disabled={isSubmitting}
                aria-invalid={!!errors.name}
                aria-describedby="name-error"
                {...register("name")}
                className={errors.name ? "border-destructive" : ""}
              />

              <div className="flex h-5 items-center">
                {errors.name && (
                  <p
                    id="name-error"
                    className="text-destructive animate-in fade-in flex items-center gap-1 text-sm"
                  >
                    <AlertCircle className="size-3" />
                    {errors.name.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>

              <Input
                id="email"
                type="email"
                placeholder="usuario@ejemplo.com"
                autoComplete="email"
                disabled={isSubmitting}
                aria-invalid={!!errors.email}
                aria-describedby="email-error"
                {...register("email")}
                className={errors.email ? "border-destructive" : ""}
              />

              <div className="flex h-5 items-center">
                {errors.email && (
                  <p
                    id="email-error"
                    className="text-destructive animate-in fade-in flex items-center gap-1 text-sm"
                  >
                    <AlertCircle className="size-3" />
                    {errors.email.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>

              <PasswordInput
                id="password"
                placeholder="••••••••"
                autoComplete="new-password"
                disabled={isSubmitting}
                aria-invalid={!!errors.password}
                aria-describedby="password-error"
                {...register("password")}
                className={errors.password ? "border-destructive" : ""}
              />

              <div className="flex h-5 items-center">
                {errors.password && (
                  <p
                    id="password-error"
                    className="text-destructive animate-in fade-in flex items-center gap-1 text-sm"
                  >
                    <AlertCircle className="size-3" />
                    {errors.password.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Repetir contraseña</Label>

              <PasswordInput
                id="confirmPassword"
                placeholder="••••••••"
                autoComplete="new-password"
                disabled={isSubmitting}
                aria-invalid={!!errors.confirmPassword}
                aria-describedby="confirm-password-error"
                {...register("confirmPassword")}
                className={errors.confirmPassword ? "border-destructive" : ""}
              />

              <div className="flex h-5 items-center">
                {errors.confirmPassword && (
                  <p
                    id="confirm-password-error"
                    className="text-destructive animate-in fade-in flex items-center gap-1 text-sm"
                  >
                    <AlertCircle className="size-3" />
                    {errors.confirmPassword.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creando cuenta..." : "Crear cuenta"}
          </Button>

          <Link
            href="/admin/login"
            className="text-muted-foreground hover:text-foreground block text-center text-sm underline-offset-4 hover:underline"
          >
            Ya tengo cuenta
          </Link>
        </form>
      </CardContent>
    </Card>
  );
}
