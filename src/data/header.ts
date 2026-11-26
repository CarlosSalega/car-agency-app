import type { SiteDefinition } from "@/site/contract";

/**
 * The admin/auth header's content, built from the site it is given.
 *
 * It used to read `activeSite` at module scope. That is a build-time constant,
 * and since S3/S7 the public identity is a per-request fact; a module-scope read
 * here would keep the old assumption alive in the one file that is most likely
 * to be reused. The caller decides which site it is (the admin passes
 * `activeSite` until T6 gives it a session-scoped tenant).
 */
export function headerContent(site: SiteDefinition) {
  return {
    logo: {
      // Transparent wordmark, trimmed to the artwork. The full `logo.png` carries
      // the black field it was exported on, which reads as a pasted rectangle on
      // any surface that is not pure black.
      src: site.assets.wordmark.src,
      alt: site.identity.name,
      // 9.4:1 lockup: h-6 is 226px wide, which still leaves room for the
      // menu button on a 375px viewport.
      className: "h-6 w-auto shrink-0 sm:h-8",
      width: site.assets.wordmark.width,
      height: site.assets.wordmark.height,
    },
    brand: {
      text: site.identity.name,
      className: "font-bold text-foreground uppercase hidden md:block",
    },
    api: {
      authEndpoint: "/api/auth/get-session",
    },
  };
}
