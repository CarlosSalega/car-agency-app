"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Check, ImagePlus, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BRAND_PRESETS } from "@/lib/tenants/brand-palette";
import { slugifyDealershipName } from "@/lib/tenants/slug";
import {
  createDealershipSchema,
  tenantSlugSchema,
  type CreateDealershipData,
  type CreateDealershipPayload,
} from "@/lib/validations/tenant";
import { cn } from "@/lib/utils";

/**
 * The one screen that turns a sign-up into a dealership (S4, S5).
 *
 * A single card, not a funnel: five fields and a colour fit together, and
 * splitting them across steps would hide the one thing this screen is really
 * about — the link the person is about to share. That link is built from the
 * name as they type and stays editable, because the address of a business is
 * the owner's decision, not a side effect of how they spelled the name.
 *
 * Three states exist only because a single request cannot carry them:
 *
 * 1. **The link's availability** is asked while typing (debounced, cancellable).
 *    The create request is still the authority; this is what stops somebody
 *    filling the whole form before learning the address is gone.
 * 2. **The logo** is uploaded before the dealership exists, because there is no
 *    tenant to attach the file to yet. `POST /api/onboarding` records it against
 *    the new tenant in the same transaction that creates it.
 * 3. **A failed upload does not block anything.** The logo is optional, and
 *    losing it to a flaky request must not cost the account the step that gives
 *    it a public site: the form says so and carries on.
 */

/** How long typing has to pause before the availability request is sent. */
const AVAILABILITY_DEBOUNCE_MS = 300;

const MAX_LOGO_BYTES = 15 * 1024 * 1024;

const LOGO_FAILED_MESSAGE =
  "No pudimos subir el logo. Podés crear tu concesionaria igual y agregarlo después.";

type Availability = "idle" | "checking" | "available" | "taken";

interface UploadedLogo {
  key: string;
  url: string;
}

export function DealershipWizard() {
  const router = useRouter();

  const {
    register,
    handleSubmit,
    setValue,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateDealershipPayload, unknown, CreateDealershipData>({
    resolver: zodResolver(createDealershipSchema),
    defaultValues: {
      name: "",
      phone: "",
      slug: "",
      brand: "",
      logoKey: "",
    },
    mode: "onChange",
  });

  const slug = useWatch({ control, name: "slug" });
  const brand = useWatch({ control, name: "brand" });

  // Once the address has been edited by hand, the name stops rewriting it: a
  // rename must never change a link that may already have been shared.
  const [slugEdited, setSlugEdited] = useState(false);
  const [availability, setAvailability] = useState<Availability>("idle");
  const [logo, setLogo] = useState<UploadedLogo | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  useEffect(() => {
    const candidate = slug.trim();

    // A link the form already refuses is not worth a request: the field's own
    // message explains the rule, and asking would only replace it with a second
    // way of saying the same thing.
    if (!tenantSlugSchema.safeParse(candidate).success) {
      setAvailability("idle");
      return;
    }

    const controller = new AbortController();
    setAvailability("checking");

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/onboarding/slug?slug=${encodeURIComponent(candidate)}`,
          { signal: controller.signal },
        );

        const body = (await response.json().catch(() => null)) as {
          available?: boolean;
        } | null;

        setAvailability(response.ok && body?.available ? "available" : "taken");
      } catch (error) {
        // A cancelled request is the normal case (the person kept typing).
        if ((error as { name?: string } | null)?.name !== "AbortError") {
          setAvailability("idle");
        }
      }
    }, AVAILABILITY_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [slug]);

  const uploadLogo = async (file: File) => {
    setLogoError(null);

    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("El logo no puede pesar más de 15 MB.");
      return;
    }

    setIsUploadingLogo(true);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch("/api/onboarding/logo", {
        method: "POST",
        body,
      });

      const payload = (await response.json().catch(() => null)) as {
        key?: string;
        url?: string;
      } | null;

      if (!response.ok || !payload?.key) {
        setLogoError(LOGO_FAILED_MESSAGE);
        return;
      }

      setLogo({ key: payload.key, url: payload.url ?? "" });
      setValue("logoKey", payload.key);
    } catch {
      setLogoError(LOGO_FAILED_MESSAGE);
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const removeLogo = () => {
    setLogo(null);
    setLogoError(null);
    setValue("logoKey", "");
  };

  const onSubmit = async (data: CreateDealershipData) => {
    if (isSubmitting) return;

    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;

        // A taken link belongs on the link field; anything else goes above the
        // button, where it cannot be mistaken for one of the inputs.
        if (response.status === 409) {
          setError("slug", {
            message: body?.error ?? "Ese link ya está en uso, elegí otro.",
          });
          return;
        }

        setError("root", {
          message: body?.error ?? "No pudimos crear tu concesionaria.",
        });
        return;
      }

      // A client navigation, not a reload: the page it lands on reads the
      // dealership from the database and renders it fresh.
      router.push("/onboarding/listo");
    } catch {
      setError("root", {
        message: "Error de conexión con el servidor. Intentá de nuevo.",
      });
    }
  };

  return (
    <Card className="bg-card w-full border-0 py-8">
      <CardHeader className="flex flex-col gap-2">
        <h1 className="text-xl leading-tight font-semibold tracking-[-0.01em]">
          Armá tu concesionaria
        </h1>

        <CardDescription>
          Con el nombre, el teléfono, el logo y el color queda tu página online.
          Después cargás los autos.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
          <Field
            id="dealership-name"
            label="Nombre de la concesionaria"
            error={errors.name?.message}
          >
            <Input
              id="dealership-name"
              placeholder="Autos del Centro"
              autoComplete="organization"
              autoFocus
              disabled={isSubmitting}
              aria-invalid={!!errors.name}
              aria-describedby="dealership-name-error"
              {...register("name", {
                onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                  if (slugEdited) return;
                  setValue("slug", slugifyDealershipName(event.target.value), {
                    shouldValidate: true,
                  });
                },
              })}
            />
          </Field>

          <Field
            id="dealership-phone"
            label="Teléfono y WhatsApp"
            hint="Con código de país, por ejemplo +5493425551234"
            error={errors.phone?.message}
          >
            <Input
              id="dealership-phone"
              type="tel"
              inputMode="tel"
              placeholder="+5493425551234"
              autoComplete="tel"
              disabled={isSubmitting}
              aria-invalid={!!errors.phone}
              aria-describedby="dealership-phone-error"
              {...register("phone")}
            />
          </Field>

          <div className="flex flex-col gap-2">
            <Label htmlFor="dealership-logo">Logo</Label>

            <div className="flex items-center gap-3">
              {logo ? (
                <div className="border-border bg-ground flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md border">
                  {/* The uploaded file is storage's URL, not a Next asset, so
                      next/image would need a remote pattern for it. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={logo.url}
                    alt="Logo de tu concesionaria"
                    className="size-full object-contain"
                  />
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="border-border text-muted-foreground flex size-16 shrink-0 items-center justify-center rounded-md border border-dashed"
                >
                  {isUploadingLogo ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : (
                    <ImagePlus className="size-5" />
                  )}
                </div>
              )}

              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Input
                  id="dealership-logo"
                  type="file"
                  accept="image/*"
                  disabled={isSubmitting || isUploadingLogo}
                  aria-describedby="dealership-logo-hint"
                  className="h-auto py-2 text-sm"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadLogo(file);
                  }}
                />

                {logo ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-start"
                    onClick={removeLogo}
                    disabled={isSubmitting}
                  >
                    <X data-icon="inline-start" aria-hidden="true" />
                    Quitar el logo
                  </Button>
                ) : null}
              </div>
            </div>

            <p
              id="dealership-logo-hint"
              className="text-muted-foreground text-sm"
            >
              Opcional. Una imagen de hasta 15 MB.
            </p>

            {logoError ? (
              <p className="text-destructive flex items-center gap-1 text-sm">
                <AlertCircle className="size-3" aria-hidden="true" />
                {logoError}
              </p>
            ) : null}
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm leading-none font-medium">
              Color de la marca
            </legend>

            <div className="flex flex-wrap items-center gap-2">
              {BRAND_PRESETS.map((preset) => {
                const selected = (brand ?? "").toLowerCase() === preset.brand;

                return (
                  <label
                    key={preset.id}
                    className={cn(
                      "focus-within:ring-ring focus-within:ring-offset-background size-9 cursor-pointer rounded-full border-2 transition-[box-shadow,border-color] focus-within:ring-2 focus-within:ring-offset-2",
                      selected ? "border-foreground" : "border-transparent",
                    )}
                  >
                    <input
                      type="radio"
                      value={preset.brand}
                      className="peer sr-only"
                      disabled={isSubmitting}
                      {...register("brand")}
                    />
                    <span className="sr-only">{preset.label}</span>
                    <span
                      aria-hidden="true"
                      className="block size-full rounded-full"
                      style={{ backgroundColor: preset.brand }}
                    />
                  </label>
                );
              })}
            </div>

            <p className="text-muted-foreground text-sm">
              Opcional. Es el color de los botones y los destacados de tu
              página.
            </p>
          </fieldset>

          <Field
            id="dealership-slug"
            label="Tu link"
            error={errors.slug?.message}
            hint="Este es el link que compartís con tus clientes."
          >
            <div className="border-input focus-within:border-ring focus-within:ring-ring/50 flex h-10 items-center overflow-hidden rounded-md border focus-within:ring-2">
              <span
                aria-hidden="true"
                className="text-muted-foreground flex h-full items-center border-r border-inherit px-2 text-sm"
              >
                /
              </span>
              <input
                id="dealership-slug"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                disabled={isSubmitting}
                aria-invalid={!!errors.slug}
                aria-describedby="dealership-slug-error dealership-slug-hint dealership-slug-status"
                className="h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none disabled:opacity-50 md:text-sm"
                {...register("slug", {
                  onChange: () => setSlugEdited(true),
                })}
              />
            </div>

            <p
              id="dealership-slug-status"
              role="status"
              className="text-muted-foreground flex items-center gap-1 text-sm"
            >
              {availability === "checking" ? (
                <>
                  <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                  Verificando…
                </>
              ) : null}

              {availability === "available" ? (
                <>
                  <Check className="text-success size-3" aria-hidden="true" />
                  Disponible
                </>
              ) : null}

              {availability === "taken" ? (
                <>
                  <AlertCircle
                    className="text-destructive size-3"
                    aria-hidden="true"
                  />
                  No disponible: ese link ya está en uso
                </>
              ) : null}
            </p>
          </Field>

          {errors.root?.message ? (
            <p className="text-destructive flex items-center gap-1 text-sm">
              <AlertCircle className="size-3" aria-hidden="true" />
              {errors.root.message}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creando…" : "Crear mi concesionaria"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/**
 * The label, the control, the hint and the error slot.
 *
 * A local composition rather than a shared form primitive: the sign-up form
 * spells the same thing out inline, and inventing a `Field` component here would
 * give the product two form grammars that drift apart.
 */
function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>

      {children}

      {hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-sm">
          {hint}
        </p>
      ) : null}

      <div className="flex min-h-5 items-center">
        {error ? (
          <p
            id={`${id}-error`}
            className="text-destructive animate-in fade-in flex items-center gap-1 text-sm"
          >
            <AlertCircle className="size-3" aria-hidden="true" />
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
