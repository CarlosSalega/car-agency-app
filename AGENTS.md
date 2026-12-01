<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Multi-tenant SaaS architecture

The product is a SaaS: dealerships self-serve (signup → wizard → their own site with a
shareable link). Tenant data lives in the database; the domain home `/` is the product
landing, and each dealership's public site is served under `/{tenant-slug}`.

- **Tenant identity lives in the `Tenant` table** — name, phone, address, Instagram,
  brand colours, logo. Shipped code must carry no dealership literal outside `src/site/`;
  `src/site/__tests__/brand-leak.test.ts` fails when a client marker appears outside it
  (it guards code literals; the guarantee for data lives in the runtime rules:
  `getPublicTenantBySlug` never falls back and `tenantSite` never invents identity).
- **Every read and write of tenant-owned rows is scoped**: go through
  `src/lib/tenants/context.ts` (`getTenantScope`/`tenantWhere`/`writeTenantId`) — ADMIN is
  platform scope, OWNER/COLLABORATOR are their `User.tenantId`. Never stamp a tenant from
  a client-controlled field without reading the resolution comment in the route (leads is
  the reference case).
- The theme/skin layer stays in `src/site/` (`theme.css`, the neutral ramp in
  `src/app/globals.css`, the demo package as the product's default asset source).
  `@/site/active` still serves the admin surface's build-time consumers; public pages
  compose per request from the tenant row.
- A slug that names no ACTIVE tenant **must 404, never fall back** — showing one
  dealership's name, phone or address under another's URL is the defect the whole seam
  exists to prevent.

## Database in the MVP phase

The schema is applied with `pnpm db:push`. `prisma/migrations` exists but was never applied to the
development database, so `prisma migrate deploy` and `prisma migrate dev` both fail on objects that are
already there. Ignore the "run prisma migrate deploy" hint that `prisma migrate status` prints: it
assumes the migration history is the source of truth, and here it is not. Before the project leaves the
MVP phase, baseline the folder with `prisma migrate resolve --applied` for each migration.
