"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Section navigation without hashes.
 *
 * The header links used to be plain anchors (`#pago`). On `/` they worked; on
 * `/catalogo` —or any other route— they did nothing and left a `#pago` in the URL
 * that points at an element the page does not have. Both halves of that are wrong.
 *
 * So the click is intercepted: on the dealership's home it scrolls, elsewhere it
 * navigates back to that home first and scrolls once the landing is mounted, and
 * **the hash never reaches the address bar**. The target travels in a module
 * variable, which is enough because there is exactly one of these pending at a
 * time.
 *
 * "Home" is `/{slug}` since S3, so the base path is a parameter: a hardcoded `/`
 * would take a visitor from a dealership's catalog to the product landing, where
 * none of these sections exist.
 *
 * `block: "start"` plus `scroll-mt` on the sections keeps the sticky header from
 * covering the heading, and the smooth behaviour is skipped for whoever asked the
 * system for reduced motion.
 */

let pendingTarget: string | null = null;

function scrollToSection(id: string) {
  const element = document.getElementById(id);
  if (!element) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({
    behavior: reduced ? "auto" : "smooth",
    block: "start",
  });
}

export function useSectionNavigation(basePath: string) {
  const router = useRouter();
  const pathname = usePathname();

  // Al volver a la landing desde otra ruta, scrollear al destino pendiente.
  //
  // Dos trampas que costaron este bug:
  // 1. **Strict Mode** monta, limpia y vuelve a montar los efectos en desarrollo.
  //    Si el destino se consumiera antes de scrollear, el primer montaje se lo
  //    queda, el cleanup cancela el frame y el segundo no encuentra nada. Por eso
  //    `pendingTarget` se borra **después** de scrollear.
  // 2. La landing puede tardar un frame en tener las secciones en el DOM después
  //    de la navegación, así que se reintenta por hasta ~1s antes de rendirse.
  useEffect(() => {
    if (!pendingTarget || pathname !== basePath) return;

    const id = pendingTarget;
    let attempts = 0;
    let frame = 0;

    const tryScroll = () => {
      if (document.getElementById(id)) {
        pendingTarget = null;
        scrollToSection(id);
        return;
      }

      // 60 frames ≈ 1 segundo; si el destino no aparece, se abandona sin romper.
      if (attempts++ >= 60) {
        pendingTarget = null;
        return;
      }

      frame = requestAnimationFrame(tryScroll);
    };

    frame = requestAnimationFrame(tryScroll);
    return () => cancelAnimationFrame(frame);
  }, [pathname, basePath]);

  return (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();

    if (pathname === basePath) {
      scrollToSection(id);
      return;
    }

    pendingTarget = id;
    router.push(basePath, { scroll: false });
  };
}

export function SiteNav({
  sections,
  basePath,
}: {
  sections: readonly { label: string; href: string }[];
  basePath: string;
}) {
  const onNavigate = useSectionNavigation(basePath);

  return (
    <nav aria-label="Secciones" className="hidden gap-6 xl:flex">
      {sections.map((section) => (
        <a
          key={section.href}
          href={`${basePath}/${section.href}`}
          onClick={(event) => onNavigate(event, section.href.slice(1))}
          /* Subrayado de marca: crece desde la izquierda en 200ms. Es la única
             animación del nav, y respeta `motion-reduce`. */
          className="text-muted-foreground hover:text-foreground after:bg-brand relative py-2 font-mono text-[11px] tracking-[0.14em] uppercase transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:transition-transform after:duration-200 after:ease-out hover:after:scale-x-100 motion-reduce:after:transition-none"
        >
          {section.label}
        </a>
      ))}
    </nav>
  );
}
