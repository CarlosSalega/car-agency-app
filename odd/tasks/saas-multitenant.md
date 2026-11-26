# SaaS multi-tenant pivot

Convert the product from one-deployment-per-dealership into a SaaS: a lead lands
on a product landing page, sees simply what the platform does, and is invited to
create their own digital car dealership where they publish cars and share a link.

Header: the pivot reverses the central white-label constraint ("client =
configuration shipped with code, no tenantId"); client data moves into the
database and the `src/site/` seam changes role from deployment config to the
theme/skin layer of the runtime tenant.

## Specs

- **S1** — "convertir esta base del proyecto a un SaaS donde un lead llega a una landing page y ve que q nos dedicamos de forma simple, se lo invita a crear su concesionaria de autos digital donde publica sus autos y puede compartir su link" (L2).
- **S2** — "La idea es hacerlo multi tenant, pero para no complicarlo podemos empezar en single tenant y luego escalar" (L2).
- **S3** — Link of each dealership site: same domain, `/{slug-concesionaria}` (user: "comenzamos por la opcion 1 que planteas, de el mismo dominio + /slug-consecionaria"); scaling to subdomains is recorded as future work, not built now (L3).
- **S4** — Signup is self-serve complete: the lead registers with email and password and creates their dealership on their own (L4). Today every account is admin-provisioned (`src/lib/auth/server.ts:53-55`).
- **S5** — Phase 1 scope is end-to-end: product landing, signup, dealership created, car publishing working per tenant, and the shareable link functional (L5).
- **S6** — The schema is multi-tenant ready from day one: tenant/slug model in the schema now, even though only one dealership exists at first ("Sí, tenantId desde ya", L6).
- **S7** — The domain home (`/`) is the product landing; each dealership's site lives under its slug (L3, accepted option description).
- **S8** — "cuando lleguemos a la fase de crear la UI lo vamos a hacer utilizando los skills dentro de .agents": every UI task (T4, T5, T7) loads the relevant `.agents/skills` first — frontend-design / ui-ux / shadcn / tailwind-4 / react-19 per what the surface needs — before writing components (L3).

## Tasks

| ID  | Specs  | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Route  | Commit |
| --- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| T1  | S6     | Tenant model in Prisma: `Tenant` (id, slug unique, name, status, identity fields: phone, email, whatsapp, address, geo, instagram; theme: brand colours; status/published flag). Add `tenantId` to every client-data model: Car, Brand, Model, Seller, Lead, Review, LinkTreeLink, ImageUpload, Log, Visit. Convert global uniques that must be per-tenant (`Car.slug`, `Car.patent`, `Seller.phone`, `Seller.email`, `Brand.name`), keeping the ones that stay global. Product/auth data (Job, CategoryAttributeCache, better-auth tables) stays tenant-free; `User` gets a tenant link. `db:push` per the MVP rule; seed reworked to bootstrap a demo tenant | inline | —      |
| T2  | S3, S7 | Runtime tenant resolution: resolve tenant from the URL path (`/{slug}/...`), compose the site definition per request from the tenant row, move public routes under `/{tenant}/...` (landing, catalogo, autos/[slug], leads, not-found), and make `/` the product landing. `activeSite` stops being a build-time constant for public pages; `src/site/` keeps theme tokens and the demo fallback                                                                                                                                                                                                                                                                | inline | —      |
| T3  | S4     | Self-serve signup: public sign-up with email + password through better-auth, role fixed server-side, creating the user and their dealership in one transaction. Email verification for new signups; admin-provisioned flow keeps working for existing roles                                                                                                                                                                                                                                                                                                                                                                                                    | inline | —      |
| T4  | S1, S7 | Product landing: simple copy of what the platform does (publish your cars online, share one link, get leads), CTA to signup, demo dealership link                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | inline | —      |
| T5  | S1, S5 | Dealership creation wizard: after signup, form for name, phone/WhatsApp, brand colour; slug generated and editable; ends on the admin with the shareable link                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | inline | —      |
| T6  | S5     | Tenant-scoped admin: every admin query and route filters by the session's tenant; car publishing per tenant; the shareable link surface (LinkTree page under `/{tenant}`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | inline | —      |
| T7  | S5     | Public site per tenant works end-to-end: catalogue, car detail, leads with consent, WhatsApp float, JSON-LD and sitemap scoped per tenant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | inline | —      |
| T8  | S6     | Seed bootstrap for the demo tenant; `brand-leak.test.ts` redesigned (it is filesystem-based and cannot see DB data — it guards literals in shipped code, and identity now lives in data); `data-integrity.test.ts` updated; full suite green, `tsc` clean, build passes                                                                                                                                                                                                                                                                                                                                                                                        | inline | —      |

Exit criteria: a visitor lands on `/`, reads what the platform does, signs up,
creates a dealership, publishes a car, and shares `/{slug}` which shows the
dealership's public site — all with one tenant in the database but a schema
ready for many; `pnpm test`, `tsc --noEmit` and `pnpm build` green.

## Decisions taken, with the reason

- **Same domain + `/slug` first (S3).** No wildcard DNS or domain config on day
  one; subdomains are a recorded future step. Route restructure (`/autos/[slug]`
  → `/{tenant}/autos/[slug]`) is a public-URL contract change owned by this
  pivot; the repo is public and the URLs were never published as a stable API.
- **`src/site/` survives with a new role.** It stops being the deployment seam
  for identity/copy/seed and keeps the theme layer (`theme.css`, neutral ramp)
  plus `compose.ts` for env overrides. `SITE_SLUG` as a build-time identity
  selector becomes obsolete for public pages; the fail-the-build guarantee
  moves to "a request without a known tenant 404s".
- **`sync:deployment` is deprecated by this pivot**, not removed in this
  feature: it served the one-deployment-per-client model that S3/S6 replace.
  Its removal (and the four seam files' retirement) is follow-up cleanup once
  tenants live in the DB.
- **User model**: a user belongs to one tenant in this pivot (an owner's email
  is per-tenancy); global `email @unique` stays for auth correctness. Collab
  accounts across tenants are out of scope.

## Log

- **L1** — (2026-11-26, original request) "deja anotado en memoria y en documentacion lo que falte para no olvidarnos, ahora cambiemos el foco a lo siguiente: convertir esta base del proyecto a un SaaS donde un lead llega a una landing page y ve que q nos dedicamos de forma simple, se lo invita a crear su concesionaria de autos digital donde publica sus autos y puede compartir su link. La idea es hacerlo multi tenant, pero para no complicarlo podemos empezar en single tenant y luego escalar"
- **L2** — Decision round (2026-11-26): link = "comenzamos por la opcion 1 que planteas, de el mismo dominio + /slug-consecionaria pero anotando para escalar a subdominio en el futuro"; signup = "Self-serve completo"; phase 1 scope = "End-to-end completo"; schema = "Sí, tenantId desde ya".
- **L3** — (2026-11-26) "cuando lleguemos a la fase de crear la UI lo vamos a hacer utilizando los skills dentro de .agents" — added S8; it constrains T4, T5 and T7.
