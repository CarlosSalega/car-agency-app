"use client";

import { useState } from "react";

import { CarImage } from "@/components/cars/car-image";
import { cn } from "@/lib/utils";

/**
 * The showroom hero: one photograph, the claim printed on it, three dots.
 *
 * The artboard prints a two-line claim over a car and puts the carousel dots in
 * the lower right corner. Four decisions worth keeping:
 *
 * 1. **The photo is a real unit and the dots are the featured ones.** A visitor
 *    pressing the second dot sees the second cheapest `0 km` the dealership
 *    published — the same three units the offer cards below describe, so the page
 *    never shows two inventories.
 * 2. **This is the one client component of the home.** It is the only block whose
 *    behaviour is state: the active slide. Everything below it is rendered on the
 *    server, and the search, the header and the cards never need a browser.
 * 3. **The fallback is the paper.** With scripts off — or during hydration, which
 *    is the same HTML — the first featured unit, its photograph and its caption
 *    stay on screen, and `aria-pressed` already sits on the first dot. Nothing is
 *    hidden behind JavaScript.
 * 4. **The claim is read, not written.** The two oversized lines name the stock
 *    count the page queried, so the sentence cannot outlive the inventory the way
 *    a hand-typed "18 autos" would.
 *
 * The type sits on a flat plate instead of the artboard's gradient scrim: the
 * public house style bans gradients, and a solid step keeps the claim readable
 * over any photograph without inventing a colour.
 */

/** Everything the hero needs from a car, and nothing that needs the database. */
export interface ShowroomHeroCar {
  id: string;
  title: string;
  /** The `images[0]` key `CarImage` resolves; absent on a unit without photos. */
  imageKey: string | null;
}

interface ShowroomHeroProps {
  cars: ShowroomHeroCar[];
  /** The public stock count, for the claim. */
  totalCars: number;
}

export function ShowroomHero({ cars, totalCars }: ShowroomHeroProps) {
  const [active, setActive] = useState(0);
  const current = cars[active] ?? cars[0];

  // No car, no hero: an empty frame with an invented unit on it would be the
  // page telling a visitor something the row does not say.
  if (!current) return null;

  const claimFirst = `${totalCars} ${totalCars === 1 ? "auto" : "autos"}`;

  return (
    <section
      aria-labelledby="showroom-claim"
      className="bg-card relative aspect-4/3 overflow-hidden md:aspect-23/10"
    >
      <CarImage
        imageKey={current.imageKey}
        alt={current.title}
        variant="detail"
        priority
        skipSkeleton
        sizes="(max-width: 1024px) 100vw, 74vw"
        className="absolute inset-0 size-full"
      />

      <div className="bg-background/90 absolute top-4 left-4 z-10 max-w-[74%] px-3.5 py-3 sm:top-6 sm:left-7 sm:max-w-[60%] sm:px-5 sm:py-4">
        <p className="text-muted-foreground text-xs leading-tight">
          {current.title}
        </p>
        <h1
          id="showroom-claim"
          className="mt-2 text-[clamp(1.75rem,4.5vw,4rem)] leading-[0.94] font-bold tracking-[-0.035em]"
        >
          <span className="block">{claimFirst}</span>
          <span className="block">en el playón</span>
        </h1>
      </div>

      <div
        role="group"
        aria-label="Los 0 km destacados"
        className="absolute right-2 bottom-2 z-10 flex"
      >
        {cars.map((car, index) => (
          <button
            key={car.id}
            type="button"
            aria-pressed={index === active}
            aria-label={car.title}
            onClick={() => setActive(index)}
            className="grid size-8 cursor-pointer place-items-center"
          >
            <span
              className={cn(
                "block size-2.5 rounded-full transition-colors",
                index === active ? "bg-foreground" : "bg-foreground/50",
              )}
            />
          </button>
        ))}
      </div>
    </section>
  );
}
