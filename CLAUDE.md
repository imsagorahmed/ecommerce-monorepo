# TopRich shop: guide for Claude Code

Online menswear shop for Bangladesh, called TopRich (`STORE_NAME` in `packages/shared/src/constants.ts`). pnpm workspaces + Turborepo.
The owner is not a developer: explain in plain language, give exact steps, and do the technical work yourself.

This repository is **public**. Never commit passwords, connection strings, tokens or `.env` files, and never ask the owner to paste them into chat.

## Layout

- `packages/shared`: Zod schemas, types, constants, money helpers. Used by both apps. Rebuild it after editing (`pnpm --filter @repo/shared build`).
- `apps/api`: Express 5, Prisma 7, PostgreSQL, optional Redis. Runs as a normal server (`src/server.ts`) or inside a Netlify function (`src/netlify.ts`).
- `apps/web`: Next.js 16.5 App Router, React 19, Tailwind 4, TanStack Query, Zustand. Shop and `/admin`.
- `apps/web/netlify/functions`: the API as `shop-api`, plus a daily `shop-clean-up`.

## Commands

```bash
pnpm install
pnpm db:up                                   # PostgreSQL and Redis in Docker
pnpm db:deploy && pnpm db:seed               # tables, then sample data; prints the admin password
pnpm dev                                     # shop on :3000, API on :4000, docs on :4000/api/docs
pnpm typecheck && pnpm lint && pnpm test && pnpm build   # run all four before every push
pnpm --filter @repo/web test:e2e             # browser tests; the shop must be running on fresh demo data
```

First-time setup, including `.env` files and the `shop_test` database, is in `README.md`. API tests wipe `shop_test`. Set `TEST_REDIS_URL=none` to run them without Redis.

## Rules that must not be broken

- **Endpoints** are declared only with `route()` (`apps/api/src/lib/http.ts`). It applies access, rate limit, validation and API docs together.
- **Ownership**: every query for a person's data filters by their `userId`. Someone else's record is a 404.
- **Never trust the browser** for prices, stock, discounts or totals. `priceCart()` in `modules/pricing.ts` is the only place totals are worked out.
- **Money** is whole paisa (integers). ৳1,450 is `145000`. Percent-off rounding must stay the same in `applyPercentOff()` and the SQL in `modules/catalog.ts`.
- **Tokens**: the access token stays in a JavaScript variable, the refresh token in an HttpOnly cookie. Never use localStorage for either.
- **Schemas** use `z.strictObject`, so unknown fields are refused. Admin writes copy fields one by one.
- **Lock order** in transactions is coupon, then variants, then products. Changing it can cause deadlocks.
- **Emails** and other late work go through `inBackground()`; otherwise Netlify freezes the function before they finish.
- **Database time zone is UTC**; the first migration sets it. Prisma's driver assumes it.
- **Migrations**: never edit one that has been deployed. Add a new one with `pnpm db:migrate --name what_changed`.
- `apps/web/src/proxy.ts` sets a strict Content-Security-Policy with a nonce. No inline scripts or outside script hosts.

## Decisions already made

- Refresh tokens rotate on every use. A repeat within 5 seconds from the same browser is allowed, because a quick double reload would otherwise sign people out everywhere. `REFRESH_GRACE_SECONDS=0` turns that off.
- Website and API share one address, so cookies are first-party.
- On Netlify, `apps/api/settings.mjs` works out the JWT, CSRF and proxy secrets from `APP_SECRET`, or from the database password if that isn't set.
- Redis is optional. Without it nothing is cached and rate limits are counted per server.
- Sample reviews and orders are never created in production.
- Look and feel: menswear, photos first. Black on white with bottle green, Archivo in a wide cut, square corners. The one ornament is the sewn collar label (`.sewn`) on the logo and homepage headline. The owner's reference is richmanbd.com for structure and mood only: never copy its photos, logo, names or text.
- The catalog is sample data with free Unsplash photos, hotlinked. `RETIRED` in `prisma/seed.ts` lists the first homeware samples, which it removes on deploy. The `check-shirt-*.svg` files stay because an early order shows one.

## Status on 27 December 2026

Done: storefront, cart, checkout, accounts, admin, security, tests, CI. 42 API tests and 9 browser tests pass, and a trial with Netlify's build tool worked.

**Live since 27 December 2026** at https://toprich.netlify.app (Netlify project `toprich`, first called `moyna-shop`; Neon database `moyna-shop` in Ohio). The owner agreed to make it public.

- Checked live: home, product list, product page, guest cart, and that checkout and `/admin` ask for sign-in. Not checked live: signing in, placing an order.
- If the address changes, update `SITE_URL` in Netlify and deploy again, or sign-in is refused.
- **The site must stay public.** The website calls the API over the site's own address, so Netlify's team-only or password lock answers those calls with 401 and every page says "The shop didn't answer".
- Pushing to GitHub does not deploy; deploys are uploaded by hand. Deploy from a clean clone so local `.env` files aren't uploaded.
- The Netlify team also hosts other live sites on a free plan with a monthly credit limit. Keep production deploys few, and don't touch the other projects.

`docs/DEPLOY.md` has the full guide.

## Still open

- **Spec cut off**: the owner's original brief ended mid-sentence at "NEVER trust prices". Ask for the rest before designing new checkout features.
- **Online payment**: only cash on delivery works. SSLCommerz or bKash need the owner's choice and a merchant account.
- **Email**: works through Brevo since 27 December 2026 (a password-reset email was delivered). The API key expires 27 December 2027. The sender is a Gmail address, which Brevo swaps for one of its own, so emails may land in spam; move to the shop's own domain before real customers.
- **Product pictures** are added by web address. There is no upload.
- Replace the sample products and stock photos with real ones, and check coupons and the delivery fee.
- Before real customers: Redis (Upstash), database backups, a paid hosting plan, legal pages and an independent security review.
