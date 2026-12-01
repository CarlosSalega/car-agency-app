import Link from "next/link";

import { CarImage } from "@/components/cars/car-image";
import {
  PAYMENT_METHOD_OPTIONS,
  fuelLabels,
  transmissionLabels,
} from "@/lib/constants";
import { formatKm, formatPrice } from "@/lib/utils";
import type { SiteDefinition } from "@/site/contract";
import { sitePath } from "@/site/paths";

/**
 * The row of three offer cards (T8, S6).
 *
 * The artboard prints three cards of identical shape, and the shape is the point:
 * a row the eye can compare without hunting for the figure. Each card is the same
 * seven parts — photograph, name, small label, price, payment line, filled
 * action — and every part but the action comes from the car's row.
 *
 * Three decisions worth keeping:
 *
 * 1. **The artboard's "Lease for $199/mo" is the price plus the payment methods
 *    the car accepts.** `Car` has no installments column, so a monthly figure
 *    would be invented proof; the methods are the honest version of the same
 *    question ("how do I pay for this?").
 * 2. **The action is `--primary`, not `--brand`.** `--brand` is the tenant's
 *    identity and this surface states it in the header's glyphs; a filled button
 *    that carries an action label is what `--primary` exists for, and keeping the
 *    two apart is what lets any dealership's brand colour land on this page
 *    without repainting its buttons.
 * 3. **Nothing is stated that the row does not hold.** A car with no payment
 *    methods renders no payment line instead of a promised one.
 */

/** What a card reads from a published car, and nothing more. */
export interface ShowroomOfferCar {
  id: string;
  slug: string;
  title: string;
  kilometers: number;
  fuelType: string;
  transmission: string;
  price: number;
  currency: string;
  images: string[];
  paymentMethods: string[];
}

interface ShowroomCardsProps {
  site: SiteDefinition;
  cars: ShowroomOfferCar[];
}

/** `["a"]` → "a"; `["a","b"]` → "a y b"; `["a","b","c"]` → "a, b y c". */
function inSpanish(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

/**
 * The label maps are written to stand alone (`Contado`, `BNA+`), and these names
 * land mid-sentence after "Aceptamos". Downcase the first letter of the ordinary
 * words and leave the acronyms alone: "contado, BNA+ y tarjeta de crédito" is
 * Spanish, "bNA+" is not.
 */
function midSentence(label: string): string {
  return /^[A-Z]{2,}/.test(label)
    ? label
    : label.charAt(0).toLowerCase() + label.slice(1);
}

export function ShowroomCards({ site, cars }: ShowroomCardsProps) {
  if (cars.length === 0) return null;

  return (
    <section
      id="ofertas"
      aria-label="Ofertas de 0 km"
      className="pt-5"
      // No heading in the artboard: the three cards are the block, and the label
      // above names the region for a screen reader without adding a title the
      // page does not print.
    >
      <ul className="grid gap-5 sm:grid-cols-3">
        {cars.map((car) => {
          const distance =
            car.kilometers === 0 ? "0 km" : `${formatKm(car.kilometers)} km`;
          const label = [
            distance,
            fuelLabels[car.fuelType] ?? car.fuelType,
            transmissionLabels[car.transmission] ?? car.transmission,
          ].join(" · ");

          // Only the values this product has a label for name a payment method a
          // visitor can act on. An enum value with no label — a newer one, or a
          // bad row — contributes nothing instead of printing its raw name, and a
          // car with none left prints no line at all.
          const methods = (car.paymentMethods ?? []).flatMap((method) => {
            const label = PAYMENT_METHOD_OPTIONS.find(
              (option) => option.value === method,
            )?.label;

            return label ? [midSentence(label)] : [];
          });

          return (
            <li key={car.id} className="bg-card flex flex-col">
              {/* `skipSkeleton` is what keeps the photo painted without
                  script: the skeleton path holds the image at `opacity-0` until
                  its `load` listener runs, and the hero and the column already
                  opt out for the same reason. */}
              <CarImage
                imageKey={car.images[0] ?? null}
                alt={car.title}
                sizes="(max-width: 640px) 100vw, 33vw"
                skipSkeleton
                className="aspect-3/2"
              />

              <div className="flex flex-1 flex-col gap-1.5 p-3.5 sm:p-4">
                <h3 className="text-base leading-tight font-bold">
                  {car.title}
                </h3>
                <p className="text-muted-foreground text-xs leading-snug">
                  {label}
                </p>
                <p className="font-mono text-2xl leading-tight font-bold tracking-[-0.02em] tabular-nums">
                  {formatPrice(Number(car.price), car.currency)}
                </p>
                {methods.length > 0 ? (
                  <p className="text-muted-foreground text-xs leading-snug">
                    {`Aceptamos ${inSpanish(methods)}.`}
                  </p>
                ) : null}

                <Link
                  href={sitePath(site, `/autos/${car.slug}`)}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 mt-auto block px-3.5 py-3 text-center text-xs font-bold transition-colors"
                >
                  Ver la unidad
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
