# Pending work

A single place for everything that is still open, so a change of focus does not
lose it. Feature-level reasoning lives in the corresponding `odd/tasks/*.md`;
this file only tracks what is not done.

## MercadoLibre (in order — the first real publication can reorder the rest)

The code path is complete and green, but it has **never touched MercadoLibre**.
There is no sandbox: the first publication happens on the production site with
test users, and its payload decides the order of what follows.

1. **First real publication.** Set the four ML/encryption variables, link the
   account from `/admin/config/mercadolibre`, `pnpm publications publish
<carId>` (dry run), then `drain --confirm --limit=1` on a disposable car.
   A `400` lands in the publication's `lastError`.
2. **T3 — panel.** Per-vehicle, per-channel state. `DIVERGED` (remote price
   differs from the synced snapshot) needs both resolution buttons. Publishing
   is CLI-only today; states are invisible rows.
3. **T10 — actionable errors in Spanish.** Distinguish a failure from a
   transient state: `picture downloading pending` resolves itself and is not an
   error.
4. **T7 remainder — image derivatives for socials.** The ML `marketplace`
   variant is done; the social channels still need theirs.
5. **Small debts.** `readMeliConfig` still gates on `MELI_TOKEN_ENCRYPTION_KEY`,
   which nothing reads. `ChannelAccount` records neither the linker nor the
   granted scope.
6. **Phases 2–3, not started.** T11: Facebook Page / Instagram publishing.
   T12: generated content for TikTok / Reels (asset production, not a
   publishing API).

## Infra and configuration

- **Prisma.** The schema is applied with `db:push`; `prisma/migrations` was
  never applied to the development database. Before the project leaves the MVP
  phase, baseline the folder with `prisma migrate resolve --applied` per
  migration. `prisma migrate deploy` and `prisma migrate dev` both fail today
  because objects already exist.
- **Resend.** Real delivery reaches only the Resend account owner's inbox until
  a domain is verified at `resend.com/domains` and `RESEND_FROM_EMAIL` changes
  to an address on it. Configuration only; every auth email flow is built and
  tested.
- **Dependabot PRs open.** #37 (zod 4.3.6 → 4.6.6), #39 (fast-uri 3.1.8 →
  3.1.9), #40 (next 16.3.6 → 16.4.5 — the minor jump of Next, the riskiest of
  the three).

## SaaS pivot follow-ups (`feat/saas-multitenant` — odd/tasks/saas-multitenant.md)

The multi-tenant pivot shipped T1–T8; these are the debts it recorded, none of
them blocking the end-to-end flow with one tenant:

- **MercadoLibre channel accounts still cross tenants.**
  `src/lib/integrations/channel-accounts.ts` (`clearChannelAccounts`,
  `readConnectedAccount`) is not tenant-filtered — relinking or reading a
  channel account reaches every dealership's credentials. Needs the
  integration's own slice.
- **Tenant-aware public error surfaces.** A `/[tenant]/**` error boundary gets
  no params, so it renders the product's neutral chrome; showing the failed
  dealership's identity would need the slug via a client context from
  `[tenant]/layout.tsx`.
- **ADMIN dealership switcher.** Platform writes anchor to the row the request
  names, else the platform's only dealership, else 409; a switcher removes that
  last clause.
- **Platform uploads with 2+ dealerships** return success but write no
  `ImageUpload` row (the anchor rule has no parent row to name).
- **Deprecate `sync:deployment` and the `SITE_SLUG` build-time identity** once
  tenants are the only source: the command and the registry served the
  one-deployment-per-client model the pivot replaced.
- **Subdomain sites** (recorded decision, not built): same-domain `/{slug}`
  ships; `slug.domain` is the next step, and it wants wildcard DNS plus a
  host-based resolver next to the path one.
- **Differential checks** the pivot touched: `next.config.mjs` redirects, the
  admin export/import flows, and the root loading/404 chrome moved from client
  identity to product-neutral — worth one pass against the pre-pivot code on
  the next publish.
- **First real signup + wizard end-to-end** against the dev database (the
  flows are tested with mocks; one live run is still owed).

## Notes

## Notes

- Publishing is never retried: MercadoLibre has no idempotency key, and a
  retry risks a second live listing. Price divergence goes to a human
  (`DIVERGED`); marking a car sold closes the publication unconditionally.
- After any merge, verify it with
  `git merge-base --is-ancestor <sha> origin/main`, not the PR state.
