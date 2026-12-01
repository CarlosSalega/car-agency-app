import type { Metadata } from "next";

import { notFound } from "next/navigation";

import Footer from "@/app/(landing)/components/Footer";
import { AppraisalSection } from "@/app/(landing)/components/AppraisalSection";
import { PaymentRoutes } from "@/app/(landing)/components/PaymentRoutes";
import { Salon } from "@/app/(landing)/components/Salon";
import { WhyUs } from "@/app/(landing)/components/WhyUs";
import { ShowroomCards } from "@/app/(landing)/components/ShowroomCards";
import { ShowroomHeader } from "@/app/(landing)/components/ShowroomHeader";
import { ShowroomHero } from "@/app/(landing)/components/ShowroomHero";
import { ShowroomStock } from "@/app/(landing)/components/ShowroomStock";
import Reviews from "@/app/(landing)/components/Reviews";
import { WhatsAppFloatButton } from "@/app/(landing)/components/ui/WhatsAppFloatButton";
import { getSession } from "@/lib/auth";
import {
  getPublicCarsCount,
  getPublicCarsList,
  getPublicLatestCars,
} from "@/lib/queries/cars";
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
 * What the showroom shows, and in which order (T8, S6).
 *
 * Three rules, each deterministic so two requests for the same inventory produce
 * the same page — and so the hero's dots and the cards below it always name the
 * same three cars:
 *
 * - the featured units are the `0 km` (`kilometers === 0`) `AVAILABLE` cars by
 *   price ascending, and fewer than three of them top up with the newest by year;
 * - the column is the six most recent `AVAILABLE` cars by `createdAt` descending;
 * - nothing is invented: an empty read renders nothing rather than a car the row
 *   does not hold.
 *
 * The windows exist because the public list reads cannot filter on `kilometers`
 * or on a single status: each fetch takes a bounded slice and the filters below
 * are the rule. A larger window only ever adds candidates, never changes the
 * order.
 *
 * **`createdAt` is not a `Date` here.** Both reads go through `unstable_cache`,
 * and a cache hit is `JSON.parse` of what was stored, so every date column comes
 * back as an ISO string. The column therefore takes the order the query already
 * returns (newest first) instead of re-sorting it, and the one comparison that
 * genuinely needs a date normalises it through `Date` — a `getTime()` call on the
 * asserted `Date` type is what threw `createdAt.getTime is not a function` on
 * every cached request.
 */
const FEATURED_COUNT = 3;
const STOCK_COUNT = 6;
const ZERO_KM_WINDOW = 12;
const LATEST_WINDOW = 12;

/**
 * A published car as this page reads it: `Date` from Prisma, ISO string once the
 * value has been through the data cache. The rest of what the selection touches
 * (price, year, kilometres, status) is a primitive in both worlds.
 */
type PublicCar = Omit<
  Awaited<ReturnType<typeof getPublicCarsList>>[number],
  "createdAt"
> & { createdAt: Date | string };

/** A cached row's date is a string; `new Date` reads both shapes. */
function timeOf(value: Date | string): number {
  return new Date(value).getTime();
}

function byPriceThenId(a: PublicCar, b: PublicCar) {
  return a.price - b.price || a.id.localeCompare(b.id);
}

function byNewestYearThenCreated(a: PublicCar, b: PublicCar) {
  return (
    b.year - a.year ||
    timeOf(b.createdAt) - timeOf(a.createdAt) ||
    a.id.localeCompare(b.id)
  );
}

function selectFeatured(
  zeroKmCandidates: PublicCar[],
  latestCandidates: PublicCar[],
): PublicCar[] {
  // `km-asc` puts the `0 km` units first but says nothing about their price, so
  // this one sort is genuinely ours — and it compares numbers, not dates.
  const zeroKm = zeroKmCandidates
    .filter((car) => car.status === "AVAILABLE" && car.kilometers === 0)
    .sort(byPriceThenId)
    .slice(0, FEATURED_COUNT);

  if (zeroKm.length === FEATURED_COUNT) return zeroKm;

  const chosen = new Set(zeroKm.map((car) => car.id));
  const newest = latestCandidates
    .filter((car) => car.status === "AVAILABLE" && !chosen.has(car.id))
    .sort(byNewestYearThenCreated);

  return [...zeroKm, ...newest].slice(0, FEATURED_COUNT);
}

function selectStock(latestCandidates: PublicCar[]): PublicCar[] {
  // `getPublicLatestCars` is already ordered `createdAt` descending, so the column
  // is the first six `AVAILABLE` rows in the order the query produced. Re-sorting
  // would add nothing but a date comparison on a value the cache hands back as a
  // string.
  return latestCandidates
    .filter((car) => car.status === "AVAILABLE")
    .slice(0, STOCK_COUNT);
}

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

  const [
    zeroKmCandidates,
    latestCars,
    totalCars,
    reviews,
    reviewSummary,
    session,
  ] = await Promise.all([
    // Every read carries the dealership the URL names (`site.id` is the tenant
    // slug): the inventory, the count and the testimonials are that
    // dealership's rows, and the cache keys carry the same tenant.
    //
    // The public list reads cannot filter on `kilometers = 0` or on a single
    // status, so each fetch is a bounded window and `selectFeatured` below is
    // what makes the answer deterministic: `km` ascending puts the `0 km` units
    // first, and the latest window is ordered `createdAt` descending already.
    getPublicCarsList(site.id, { sort: "km-asc" }, 0, ZERO_KM_WINDOW),
    getPublicLatestCars(site.id, LATEST_WINDOW),
    getPublicCarsCount(site.id, {}),
    getPublishedReviews(site.id),
    getPublishedReviewSummary(site.id),
    getSession(),
  ]);

  const featured = selectFeatured(zeroKmCandidates, latestCars);
  const stock = selectStock(latestCars);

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
        {/* The artboard's board: three quarters of showroom on the left, the
            index of six cars on the right. Below `lg` the two stack, because a
            quarter of a phone is not a column. */}
        <div className="mx-auto w-full max-w-[1320px] px-4 pt-6 sm:px-7">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] lg:items-start">
            <div>
              <ShowroomHero
                cars={featured.map((car) => ({
                  id: car.id,
                  title: car.title,
                  imageKey: car.images[0] ?? null,
                }))}
                totalCars={totalCars}
              />
              <ShowroomCards site={site} cars={featured} />
            </div>
            <ShowroomStock site={site} cars={stock} />
          </div>
        </div>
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
