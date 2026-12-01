/**
 * "Cómo funciona": the whole product in three steps.
 *
 * The steps are a real ordered list (`<ol>`), not three boxes: the order is the
 * information, and a numbered marker would only repeat what the reading order
 * already says. Each step is a heading with its body beside it on a wide screen,
 * so the section's shape is a list beside a heading — deliberately not the
 * four-column band the features strip below uses.
 *
 * The bodies describe what the wizard, the car form and the public site do today
 * (name, phone, logo and colour; photos, price and status; one link with
 * inquiries recorded), so nothing here promises a field the product lacks.
 */
const STEPS = [
  {
    title: "Creá tu concesionaria",
    body: "Te registrás con tu email y completás el nombre, el teléfono, el logo y el color de tu marca. El link de tu concesionaria queda armado solo.",
  },
  {
    title: "Publicá tus autos",
    body: "Cargás cada auto con sus fotos, el precio, el año y el estado. Entra a tu catálogo en el momento y lo editás cuando quieras.",
  },
  {
    title: "Compartí tu link",
    body: "Un solo link abre tu catálogo y la página de cada auto. Cada consulta que llega queda registrada en tu panel.",
  },
] as const;

export function ProductHowItWorks() {
  return (
    <section
      aria-labelledby="como-funciona"
      className="bg-card border-border border-b py-20 sm:py-24"
    >
      <div className="mx-auto grid w-full max-w-[1320px] gap-12 px-7 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-4">
          <h2
            id="como-funciona"
            className="text-[clamp(28px,3.2vw,40px)] leading-[1.02] font-bold tracking-[-0.025em]"
          >
            Cómo funciona
          </h2>
          <p className="text-subtle-foreground mt-4 max-w-[36ch] text-[15px] leading-relaxed">
            Tres pasos y tu concesionaria queda online, con el catálogo
            publicado y el link listo para compartir.
          </p>
        </div>

        <ol className="grid list-none gap-8 sm:gap-10 lg:col-span-8">
          {STEPS.map((step) => (
            <li
              key={step.title}
              className="border-border grid gap-3 border-t pt-6 sm:grid-cols-[minmax(0,13rem)_1fr] sm:gap-8"
            >
              <h3 className="text-xl leading-tight font-bold tracking-[-0.01em]">
                {step.title}
              </h3>
              <p className="text-subtle-foreground max-w-[52ch] text-[15px] leading-relaxed">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
