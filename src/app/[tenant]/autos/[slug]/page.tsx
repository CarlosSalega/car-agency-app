import type { Metadata } from "next";

import { notFound } from "next/navigation";

import { CarDetailGallery, CarDetailSpecs } from "@/components/cars";

import { FALLBACK_IMAGE } from "@/lib/constants";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getPublicCarBySlug, getPublicCarSlugs } from "@/lib/queries";
import { getTenantSite } from "@/lib/tenants/public-tenant";
import { siteBasePath, sitePath } from "@/site/paths";

import Footer from "@/app/(landing)/components/Footer";
import { SiteHeader } from "@/app/(landing)/components/SiteHeader";
import { MetaPixelViewContent } from "@/components/ui/meta-pixel-view-content";
import { LeadForm } from "@/components/leads";
import { buildCarJsonLd } from "@/lib/cars/json-ld";
import { WhatsAppButton } from "@/components/ui/whatsapp-button";
import { WhatsAppFloatButton } from "@/app/(landing)/components/ui/WhatsAppFloatButton";

export const revalidate = 600;

function extractWhatsAppPhone(href: string): string {
  const param = href.match(/[?&]phone=(\d+)/);
  if (param) return param[1];
  const short = href.match(/wa\.me\/(\d+)/);
  if (short) return short[1];
  return "";
}

/**
 * One car inside a dealership's public site (`/{slug}/autos/{car}`, S3/S7).
 *
 * Both segments are resolved per request: the tenant from the URL, then the car
 * *inside that tenant* from the `tenantId_slug` composite, so two dealerships
 * that happen to publish the same slug can never serve each other's unit.
 */
export async function generateStaticParams() {
  const slugs = await getPublicCarSlugs();
  return slugs.map((entry) => ({
    tenant: entry.tenant.slug,
    slug: entry.slug,
  }));
}

export async function generateMetadata({
  params,
}: Pick<PageProps<"/[tenant]/autos/[slug]">, "params">): Promise<Metadata> {
  const { tenant, slug } = await params;

  const [site, car] = await Promise.all([
    getTenantSite(tenant),
    getPublicCarBySlug(slug, tenant),
  ]);

  if (!site || !car || car.deletedAt) {
    return {
      title: "Auto no encontrado",
      description: "El vehículo que buscas no está disponible.",
    };
  }

  let images: string[] = [];

  try {
    images =
      typeof car.images === "string"
        ? JSON.parse(car.images)
        : car.images || [];
  } catch {
    images = [];
  }

  const firstImageKey = images[0];

  const firstImage = firstImageKey
    ? `${site.url}/api/images/${firstImageKey}`
    : `${site.url}${FALLBACK_IMAGE}`;

  const title = `${car.title} - ${car.brand.name} ${car.model.name}`;
  const description =
    `${car.title} ${car.year} - ${car.transmission} - ${car.fuelType} - ${car.kilometers.toLocaleString()} km. ${
      car.description || "Vehículo de calidad garantizada."
    }`.slice(0, 160);

  return {
    title,
    description,
    alternates: {
      canonical: `${site.url}${sitePath(site, `/autos/${slug}`)}`,
    },
    openGraph: {
      title,
      description,
      images: [
        {
          url: firstImage,
          width: 1200,
          height: 630,
          alt: car.title,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [firstImage],
    },
  };
}

export default async function CarDetailPage({
  params,
}: Pick<PageProps<"/[tenant]/autos/[slug]">, "params">) {
  const { tenant, slug } = await params;

  const site = await getTenantSite(tenant);

  if (!site) {
    notFound();
  }

  const car = await getPublicCarBySlug(slug, tenant);

  if (!car || car.deletedAt) {
    notFound();
  }

  let images: string[] = [];

  try {
    images =
      typeof car.images === "string"
        ? JSON.parse(car.images)
        : car.images || [];
  } catch {
    images = [];
  }

  const sellerPhoneRaw = car.seller?.phone;
  let sellerPhone = sellerPhoneRaw ? sellerPhoneRaw.replace(/\D/g, "") : "";

  if (!sellerPhone) {
    // The fallback link is this dealership's, not the first WhatsApp link in
    // the database: a page under this tenant must never surface another
    // dealership's contact number.
    const whatsappLink = await prisma.linkTreeLink.findFirst({
      where: {
        tenantId: car.tenantId,
        isActive: true,
        category: "CONTACT",
        iconKey: "whatsapp",
      },
      orderBy: { sortOrder: "asc" },
      select: { href: true },
    });
    // The tenant's own composed number is the last fallback.
    sellerPhone =
      extractWhatsAppPhone(whatsappLink?.href ?? "") || site.whatsapp.digits;
  }
  const carUrl = `${site.url}${sitePath(site, `/autos/${car.slug}`)}`;
  const whatsappMessage = encodeURIComponent(
    `Hola! Quiero consultar por el ${car.title}${carUrl ? `: ${carUrl}` : ""}`,
  );
  const whatsappHref = sellerPhone
    ? `https://wa.me/${sellerPhone}?text=${whatsappMessage}`
    : "";

  prisma.visit
    .create({
      data: {
        carId: car.id,
        tenantId: car.tenantId,
      },
    })
    .catch(() => {});

  // What Google's vehicle surfaces read: price, availability and mileage
  // attached to the item, not to the business. See `lib/cars/json-ld`.
  const carJsonLd = buildCarJsonLd(
    {
      id: car.id,
      title: car.title,
      slug: car.slug,
      images,
      year: car.year,
      kilometers: car.kilometers,
      type: car.type,
      fuelType: car.fuelType,
      transmission: car.transmission,
      currency: car.currency,
      price: car.price,
      status: car.status,
      color: car.color,
      version: car.version,
      description: car.description,
      brand: { name: car.brand.name },
      model: { name: car.model.name },
    },
    {
      siteUrl: site.url,
      // The item's URL is inside the dealership, not at the domain root.
      basePath: siteBasePath(site),
      dealerName: site.identity.name,
      imageUrl: (key) => `${site.url}/api/images/${key}`,
      fallbackImageUrl: `${site.url}${FALLBACK_IMAGE}`,
    },
  );

  return (
    <div className="bg-background min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(carJsonLd) }}
      />
      <SiteHeader site={site} />

      {/* Los inputs del formulario y el botón de WhatsApp son primitivas
          compartidas con el panel, así que acá se apagan por selector descendiente
          y no editando el componente: la superficie pública es de esquinas rectas. */}
      <div className="container mx-auto px-4 pt-8 pb-16 [&_a]:rounded-none [&_button]:rounded-none [&_input]:rounded-none [&_select]:rounded-none [&_textarea]:rounded-none">
        <div className="mb-12 grid gap-8 lg:grid-cols-2">
          <CarDetailGallery id={car.id} images={images} title={car.title} />
          <CarDetailSpecs car={car} site={site} />
        </div>

        <section className="border-border border-t pt-8">
          <div className="mx-auto max-w-xl">
            <LeadForm
              carSlug={car.slug}
              carTitle={car.title}
              tenantSlug={tenant}
            />
          </div>

          {whatsappHref ? (
            <div className="mt-6 flex flex-col items-center gap-2">
              <span className="text-muted-foreground text-sm">
                o si preferís
              </span>
              <WhatsAppButton
                href={whatsappHref}
                label="Consultar por WhatsApp"
                className="hover:bg-primary/90 h-14 w-full px-8 transition-transform duration-300 hover:scale-105 sm:w-fit"
              />
            </div>
          ) : null}
        </section>
      </div>

      <Footer site={site} session={(await getSession())?.user ?? null} />

      <WhatsAppFloatButton site={site} />

      <MetaPixelViewContent
        content_name={car.title}
        brand={car.brand.name}
        model={car.model.name}
        year={car.year}
        price={car.price}
      />
    </div>
  );
}
