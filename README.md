# Car Agency App

A **multi-tenant SaaS for car dealerships**: a dealer signs up, creates their dealership
through a wizard, publishes their cars, and shares one link. The domain home `/` is the
product landing; each dealership's public site is served under `/{tenant-slug}`, with a
public catalogue, an admin panel and MercadoLibre publishing from a single place.

A dealership's identity — name, phone, address, colours, logo, catalogue — lives in the
`Tenant` table in the database. Shipped code carries no dealership identity, and there is
a test that proves it.

## What it includes

- **Public catalogue** with filters by make, model, year, price and fuel, a vehicle page with a gallery,
  and `AutoDealer` structured data for search engines.
- **Admin panel**: vehicles, brands and models, sellers, users with roles, inquiries with channel
  attribution, reviews, links and settings.
- **Image pipeline**: uploads with identity, validation and ownership guards; orphan sweeping; a module
  with no coupling to the product.
- **MercadoLibre publishing** (in progress): a durable job queue, encrypted tokens, and handlers to
  publish, update price, pause and close.

## Stack

|           |                                                                   |
| --------- | ----------------------------------------------------------------- |
| Framework | Next.js 16 (App Router, RSC)                                      |
| Data      | PostgreSQL + Prisma 7                                             |
| Auth      | better-auth (session, roles, 2FA)                                 |
| UI        | React 19, Tailwind CSS 4, Base UI                                 |
| Images    | Cloudinary, behind a port of its own                              |
| Tests     | Vitest — 995 tests, plus a live contract suite against Cloudinary |

## How it is built

Three decisions explain almost every file:

**The tenant is a database row, and the URL names it.** A dealership's public site is
served under the first path segment, resolved per request from the `Tenant` table
(`src/lib/tenants/public-tenant.ts`). A slug with no ACTIVE tenant is a **404, never a
fallback** — showing one dealership's name and phone under another's URL is the defect
the whole design exists to prevent. The theme and asset defaults live in `src/site/`;
identity and copy come from the row.

**Every read and write of tenant-owned data goes through one scope helper.**
`src/lib/tenants/context.ts` answers who the caller may act as: platform staff (ADMIN)
sees everything; an OWNER or COLLABORATOR is scoped to the tenant on their user row; a
dealership-less account can read or write nothing. The public lead form resolves its
tenant from a server-rendered field and binds the car association to it — the resolution
comment in `src/app/api/leads/route.ts` documents what a public endpoint can and cannot
promise.

**Modules are not packaged too early.** `MODULES.md` states the rule: extract inside the repository while
there is one consumer, and promote to a package the day a second project imports it.
`src/modules/image-uploads/` is the worked example — a three-method port, pure guards, thin adapters, and
a test that fails if it ever imports the application.

## Running it

You need PostgreSQL, a Cloudinary account, and a filled-in environment file. The repository ships an
example with every variable documented; copy it and fill in the values.

```bash
pnpm install
SITE_SLUG=demo pnpm db:push       # the schema, applied without migrations for now
pnpm db:seed                      # the demo dealership: catalogue, one fictional seller, no reviews
pnpm dev
```

Sign in at `/admin` with `admin@example.com` / `admin1234`. **That credential is for development**: a real
deployment has to create its own users and change it.

`SITE_SLUG` is required by the admin's build-time consumers: without it, `dev` and
`build` fail and explain what to do.

## Creating a dealership

1. Sign up at `/signup` (email + password). The account is created as an OWNER with no
   dealership yet.
2. The onboarding wizard at `/onboarding` collects the name, the phone/WhatsApp number,
   an optional logo, a brand colour and the URL slug — and creates the dealership in one
   transaction.
3. The shareable link is `/{slug}`, shown at `/onboarding/listo` and permanently in the
   admin sidebar.

The demo dealership (slug `demo`) is what the seed creates, and `/demo` is the example
the product landing points at.

## Other commands

|                                   |                                                         |
| --------------------------------- | ------------------------------------------------------- |
| `pnpm test` / `pnpm test:changed` | the full suite / only what uncommitted changes affect   |
| `pnpm publications <cmd>`         | publish, sync, pause or close a vehicle on MercadoLibre |
| `pnpm drain:jobs`                 | drain the job queue (dry run by default)                |
| `pnpm sweep:orphans`              | sweep orphan images (dry run by default)                |
| `pnpm rotate:tokens`              | re-seal credentials after rotating the key              |

Everything that mutates state defaults to a dry run and requires `--confirm`.

## Where to read

| File                                  | What is in it                                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `AGENTS.md`                           | the repository's rules: multi-tenant SaaS, the database during the MVP phase, what not to touch |
| `MODULES.md`                          | when to extract a module and when to package it                                                 |
| `src/modules/image-uploads/AGENTS.md` | the image module's 17 invariants                                                                |
| `odd/tasks/`                          | a record per decision: specs, discarded alternatives, and why                                   |

`odd/` is the least usual part of this repository. Every feature left a document with what was asked, what
was assumed, what third-party documentation actually said, and the occasions we were wrong. It reads
closer to an engineering diary than to a changelog.

## License

MIT — see [`LICENSE`](LICENSE). Use it, modify it, redistribute it, keeping the copyright notice.

The images under `public/autos/` are stock photographs and are **not** covered by this license: they keep
the terms they came with.
