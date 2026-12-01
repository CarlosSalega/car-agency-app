import Link from "next/link";

import { CarImage } from "@/components/cars/car-image";
import type { SiteDefinition } from "@/site/contract";
import { sitePath } from "@/site/paths";

/**
 * The six-vehicle column (T8, S6).
 *
 * The artboard's right column is an index: six photographs with the car's name
 * centred under each, one hairline between them. It is the one part of the
 * composition the earlier direction lacked, and it is worth keeping because the
 * volume of the stock is what a visitor is buying into — a single featured car
 * says "a car", six names say "a dealer".
 *
 * Two decisions worth keeping:
 *
 * 1. **The name is the link.** The artboard prints the name as a caption; a
 *    caption is not a dead end here, because every one of these units has a page
 *    and an index that cannot be walked is a shelf behind glass. The target is
 *    the car's own URL under the dealership (`sitePath`), and the hairline
 *    between rows is the same `--border` the rest of the public surface uses.
 * 2. **The read is scoped and the six are chosen, not sliced off whatever came
 *    back.** The page passes the six most recent `AVAILABLE` units; the column
 *    prints exactly what it is given and renders nothing when it is empty.
 */

/** What the column reads from a published car. */
export interface ShowroomStockCar {
  id: string;
  slug: string;
  title: string;
  images: string[];
}

interface ShowroomStockProps {
  site: SiteDefinition;
  cars: ShowroomStockCar[];
}

export function ShowroomStock({ site, cars }: ShowroomStockProps) {
  if (cars.length === 0) return null;

  return (
    <aside id="playon" aria-label="Los seis autos del playón">
      <ul className="grid">
        {cars.map((car) => (
          <li key={car.id} className="border-border border-t first:border-t-0">
            <Link href={sitePath(site, `/autos/${car.slug}`)}>
              <figure className="py-2">
                <CarImage
                  imageKey={car.images[0] ?? null}
                  alt={car.title}
                  variant="thumbnail"
                  sizes="(max-width: 1024px) 50vw, 25vw"
                  skipSkeleton
                  className="aspect-video"
                />
                <figcaption className="pt-1.5 text-center text-sm leading-tight font-bold">
                  {car.title}
                </figcaption>
              </figure>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
