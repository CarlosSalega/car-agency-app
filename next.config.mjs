/** @type {import('next').NextConfig} */

const nextConfig = {
  /**
   * `SITE_SLUG` is read at module scope by `src/site/active.ts`, and that module
   * reaches the browser through client components. Next only inlines
   * `NEXT_PUBLIC_*` into the client bundle on its own, so without this the
   * browser reads `undefined`, the resolver throws, and a build that passed
   * fails at hydration instead. Listing it under `env` inlines it on both sides
   * from the deployment's own environment: it is a slug, not a secret, and the
   * value still comes from whoever builds.
   */
  env: {
    SITE_SLUG: process.env.SITE_SLUG,
  },

  /**
   * No `redirects()` any more, and that is the decision (T7).
   *
   * This config used to redirect `/autos` -> `/catalogo`, which was right when a
   * deployment served one dealership at the domain root. Since S3/S7 a catalog
   * only exists under a dealership's own segment (`/{tenant}/catalogo`), so the
   * old destination is a 404 and a bare `/autos` has no tenant to resolve: any
   * target this file picked would be a guess, and redirecting a stranger's
   * bookmark to `/` (the product's landing) is not the page they asked for
   * either.
   *
   * Removal is honest because those URLs were never a published contract: the
   * route restructure to `/{tenant}/…` is part of this pivot, and the repo is
   * public without ever having advertised `/autos` as a stable API. If a real
   * deployment turns out to have indexed URLs, the fix is a per-deployment
   * redirect at the host, where the old slug is known.
   */
  async headers() {
    return [
      // No rule for `/_next/static/:path*`, and that is a measured decision.
      //
      // This config had one for a long time and it never did anything:
      // `headers()` does not apply to `/_next/static`, because Next serves those
      // files from a static handler that bypasses config headers. Measured
      // against `next start` with the old rule in place, a hashed chunk came
      // back as `max-age=3600`, which is the CSS/JS rule below matching it, not
      // this one. The Next.js warning that flagged it was correct.
      //
      // Chunks are content-hashed, so `immutable` would be the right cache for
      // them. It has to come from the host or CDN, not from here.
      {
        source: "/:path*\\.(jpg|jpeg|png|webp|avif|svg|gif|ico|woff|woff2|ttf)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/:path*\\.(css|js)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },

  // `eslint: { ignoreDuringBuilds: true }` was removed. Next.js 16 dropped the
  // `eslint` config key and no longer lints during `next build`, so the option
  // had no effect and only produced an "unrecognized key" warning. Linting is
  // enforced by `pnpm lint` and by the Husky `pre-commit` hook instead.
  //
  // `typescript.ignoreBuildErrors` is still supported and is kept deliberately:
  // `next build` does not typecheck in this project, so
  // `pnpm exec tsc --noEmit` is a required separate step.
  typescript: {
    ignoreBuildErrors: true,
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;
