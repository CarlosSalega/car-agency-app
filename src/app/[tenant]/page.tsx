import type { Metadata } from "next";

import { notFound } from "next/navigation";

import Footer from "@/app/(landing)/components/Footer";
import { Hero } from "@/app/(landing)/components/Hero";
import { LatestArrivals } from "@/app/(landing)/components/LatestArrivals";
import { AppraisalSection } from "@/app/(landing)/components/AppraisalSection";
import { PaymentRoutes } from "@/app/(landing)/components/PaymentRoutes";
import { Salon } from "@/app/(landing)/components/Salon";
import { WhyUs } from "@/app/(landing)/components/WhyUs";
import { ShowroomHeader } from "@/app/(landing)/components/ShowroomHeader";
import Reviews from "@/app/(landing)/components/Reviews";
import { WhatsAppFloatButton } from "@/app/(landing)/components/ui/WhatsAppFloatButton";
import { getSession } from "@/lib/auth";
import { getPublicCarsCount, getPublicLatestCars } from "@/lib/queries/cars";
import {
  getPublishedReviewSummary,
  getPublishedReviews,
} from "@/lib/queries/reviews";
import { getTenantSite } from "@/lib/tenants/public-tenant";
import { withReviewStructuredData } from "@/lib/reviews";
import type { SiteDefinition } from "@/site/contract";
import { buildPageMetadata } from "@/site/contract";
import { siteBasePath } from "@/site/paths";

/**
 * A dealership's public home (`/{slug}`, S3/S7).
 *
 * The site is composed per request from the tenant row the URL names; a slug
 * that names no `ACTIVE` tenant is a 404, never a fallback. That is the runtime
 * replacement for the guarantee the seam used to give at build time: no request
 * can render one dealership's name, phone or address under another's URL.
 */
export async function generateMetadata({
  params,
}: Pick<PageProps<"/[tenant]">, "params">): Promise<Metadata> {
  const { tenant } = await params;
  const site = await getTenantSite(tenant);

  if (!site) return {};

  return buildPageMetadata(site, "home", siteBasePath(site));
}

/**
 * Everything but the reviews. The `aggregateRating` and the `review` list are
 * attached at request time from the published rows, so the markup can never drift
 * from what the section below it renders — and every dealer field comes from the
 * tenant's composed site, never from a literal in this file.
 */
function dealerJsonLd(site: SiteDefinition) {
  return {
    "@context": "https://schema.org",
    "@type": "AutoDealer",
    name: site.identity.name,
    url: `${site.url}${siteBasePath(site)}`,
    telephone: site.identity.contact.phoneRaw,
    description: site.identity.dealerDescription,
    address: {
      "@type": "PostalAddress",
      streetAddress: site.identity.address.street,
      addressLocality: site.identity.address.locality,
      addressRegion: site.identity.address.region,
      addressCountry: site.identity.address.country,
    },
    hasMap: site.identity.mapsUrl,
    geo: {
      "@type": "GeoCoordinates",
      latitude: site.identity.geo.latitude,
      longitude: site.identity.geo.longitude,
    },
    openingHoursSpecification: site.identity.hours.map((window) => ({
      "@type": "OpeningHoursSpecification",
      // One day stays a string, several are an array: both shapes were published
      // before this refactor and the markup is not the place to change them.
      dayOfWeek: window.days.length === 1 ? window.days[0] : window.days,
      opens: window.opens,
      closes: window.closes,
    })),
    // No `aggregateRating` and no `review` here: both are added by
    // `withReviewStructuredData` below, from the published rows only. Self-published
    // ratings for a LocalBusiness are not allowed by Google's structured data
    // policy, and the 4.9/249 that used to live here had no verifiable source.
  };
}

export default async function TenantLandingPage({
  params,
}: Pick<PageProps<"/[tenant]">, "params">) {
  const { tenant } = await params;
  const site = await getTenantSite(tenant);

  if (!site) {
    notFound();
  }

  const [cars, totalCars, reviews, reviewSummary, session] = await Promise.all([
    // Every read carries the dealership the URL names (`site.id` is the tenant
    // slug): the inventory, the count and the testimonials are that
    // dealership's rows, and the cache keys carry the same tenant.
    getPublicLatestCars(site.id, 9),
    getPublicCarsCount(site.id, {}),
    getPublishedReviews(site.id),
    getPublishedReviewSummary(site.id),
    getSession(),
  ]);

  const landingJsonLd = withReviewStructuredData(dealerJsonLd(site), {
    summary: reviewSummary,
    reviews,
  });

  return (
    <div className="bg-background text-foreground selection:bg-brand selection:text-brand-foreground antialiased">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(landingJsonLd),
        }}
      />
      <ShowroomHeader site={site} />
      <main id="main-content">
        <Hero site={site} totalCars={totalCars} />
        <LatestArrivals site={site} cars={cars} totalCars={totalCars} />
        <WhyUs />
        <PaymentRoutes />
        <AppraisalSection site={site} />
        <Reviews site={site} />
        <Salon site={site} />
      </main>
      <Footer site={site} session={session?.user ?? null} />
      <WhatsAppFloatButton site={site} />
    </div>
  );
}
