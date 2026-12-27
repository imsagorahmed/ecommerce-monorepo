# TopRich: an online menswear shop

A complete shop: storefront, checkout, customer accounts and an admin area.
The shop name is `STORE_NAME` in `packages/shared/src/constants.ts`; change it there and it updates everywhere.

| Folder | What it is |
| --- | --- |
| `apps/web` | Website and admin area. Next.js 16.5, React 19, Tailwind CSS |
| `apps/api` | API. Node.js 26, Express, Prisma, PostgreSQL, Redis |
| `packages/shared` | Types, validation rules and constants both sides use |

To put it online for free, follow [docs/DEPLOY.md](docs/DEPLOY.md).

## Run it on your computer

You need [Node.js 26](https://nodejs.org), pnpm (`npm install -g pnpm@10.28.0`) and [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm db:up                             # starts PostgreSQL and Redis
pnpm --filter @repo/shared build
pnpm db:deploy                         # creates the tables
pnpm db:seed                           # adds sample products; prints the admin password
pnpm dev
```

| Address | |
| --- | --- |
| http://localhost:3000 | Shop |
| http://localhost:3000/admin | Admin. Sign in with the account the seed step printed |
| http://localhost:4000/api/docs | API documentation |

Demo shopper: `shopper@example.com` / `Demo-Shopper-1`. Coupons: `WELCOME10`, `TAKA200`.
Emails aren't sent locally; they're printed in the terminal, links included.

## Commands

| | |
| --- | --- |
| `pnpm dev` | Run everything, reloading on change |
| `pnpm test` | API tests. They wipe the `shop_test` database (create it with `docker compose exec postgres createdb -U shop shop_test`) |
| `pnpm --filter @repo/web test:e2e` | Browser tests, with the shop running. First run `pnpm --filter @repo/web exec playwright install chromium` and set `E2E_ADMIN_PASSWORD` |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | Checks and production build |
| `pnpm db:migrate --name what_changed` | Create a migration after editing `schema.prisma` |

## How security works

- **Access token**: a 15-minute JWT, held only in a JavaScript variable. Role and account status are re-read from the database on every request, so blocking or demoting someone applies at once.
- **Refresh token**: 256 random bits in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie. The database holds only its hash. Every use replaces it.
- **Theft detection**: using a replaced token again ends all of that person's sessions and records a security alert (`securityAlert: true` in the logs, and Activity log in the admin).
  A repeat within 5 seconds from the same browser is allowed, because reloading a page mid-refresh causes exactly that. Set `REFRESH_GRACE_SECONDS=0` to allow none.
- **One address**: browsers only talk to the website, which passes `/api/v1/*` on to the API. On Netlify the API is a function beside the website and refuses calls from anywhere else. The cookie is therefore first-party and works in every browser.
- **CSRF**: foreign origins are refused on all writes. Endpoints that use the cookie also need a token tied to that sign-in.
- **Guessing passwords**: from the 5th failure an email address is locked for 1, 2, 4 ... 60 minutes. It behaves the same for addresses with no account.
- **Checkout**: the server works out prices, stock, coupons and delivery itself. If its total differs from what the shopper saw, nothing is ordered. Database constraints make negative stock impossible.
- **Endpoints** are declared with `route()` in `apps/api/src/lib/http.ts`, which applies access, rate limits, validation and documentation together. A test walks every admin endpoint as a guest and as a customer.

## Good to know

- Money is stored as whole paisa: ৳1,450 is `145000`.
- The database must run in UTC. The first migration sets this and the API checks it on start.
- Product pictures are web addresses. To upload files instead, add storage such as Cloudinary or Cloudflare R2.
- Delivery fees are in `packages/shared/src/constants.ts`.
- Sample photos are free stock photos loaded from Unsplash. Replace them with photos of the real products before selling. The homepage ones are in `apps/web/src/app/(shop)/page.tsx`.
