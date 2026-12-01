import { Badge } from "@/components/ui/badge";

/**
 * What the product actually ships, four items and no more.
 *
 * Each one is checkable in the demo: the catalogue filters by type, fuel,
 * transmission, brand, model, year and price; a form inquiry is stored as a lead
 * with the car and the contact; the WhatsApp float opens the chat with the
 * message already written.
 *
 * The fourth is a teaser and says so. Publishing on Mercado Libre exists in the
 * code but is not reachable from the panel yet, so it is labelled "Próximamente"
 * instead of being written in the present tense the other three use. A landing
 * that sells what the product cannot do is the support ticket nobody can answer.
 *
 * Shape: a definition list in a four-column band, separated by a tone step and a
 * rule per item — a different composition from the ordered steps above it.
 */
const FEATURES = [
  {
    title: "Catálogo con filtros",
    body: "Marca, modelo, año, precio, combustible y caja. El visitante encuentra el auto que busca sin escribirte.",
    soon: false,
  },
  {
    title: "Consultas registradas",
    body: "Cada consulta guarda el auto, el nombre y el teléfono. Las ves en tu panel y no se pierden en el chat.",
    soon: false,
  },
  {
    title: "Botón de WhatsApp",
    body: "Flota en el catálogo y en la página de cada auto, con el mensaje ya escrito para que solo tenga que enviarlo.",
    soon: false,
  },
  {
    title: "Publicaciones",
    body: "El mismo auto que cargás acá se va a publicar también en Mercado Libre, con sus fotos y su precio, sin volver a escribirlo.",
    soon: true,
  },
] as const;

export function ProductFeatures() {
  return (
    <section
      aria-labelledby="funciones"
      className="border-border border-b py-20 sm:py-24"
    >
      <div className="mx-auto w-full max-w-[1320px] px-7">
        <h2
          id="funciones"
          className="max-w-[30ch] text-[clamp(28px,3.2vw,40px)] leading-[1.02] font-bold tracking-[-0.025em]"
        >
          Lo que tenés desde el primer día
        </h2>

        <dl className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="border-border border-t pt-5">
              <dt className="flex flex-wrap items-center gap-2 text-base font-bold">
                {feature.title}
                {feature.soon ? (
                  <Badge
                    variant="secondary"
                    className="font-mono text-[10px] tracking-[0.12em] uppercase"
                  >
                    Próximamente
                  </Badge>
                ) : null}
              </dt>
              <dd className="text-subtle-foreground mt-2 text-[15px] leading-relaxed">
                {feature.body}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
