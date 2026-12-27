# Put the shop online for free

The website and API both run on Netlify. PostgreSQL is on Neon and Redis on Upstash.
Limits were read from each company's own pages in December 2026; check them before relying on them.

| Part | Service | Free limit that matters |
| --- | --- | --- |
| Website and API | [Netlify](https://www.netlify.com) | 300 credits a month, a hard stop. Each live deploy uses 15, each GB of traffic 20 |
| PostgreSQL | [Neon](https://neon.com) | 1 GB storage, 100 compute hours a month |
| Redis | [Upstash](https://upstash.com) | 500,000 commands a month |

Netlify runs free projects in Ohio, USA. **Put the database and Redis there too.** Every page makes several database calls, so keeping them close to Netlify matters more than keeping them close to shoppers.

## 1. Database: Neon

Create a project in **AWS US East 2 (Ohio)**. Press **Connect**, keep **Connection pooling** on, and copy the address: `DATABASE_URL`.

## 2. Redis: Upstash (can wait)

The shop runs without Redis: pages aren't cached and request limits are counted per server. Add it before real customers arrive.

Create a Redis database in the US East region nearest Ohio. Copy the address starting with `rediss://` (two s's): `REDIS_URL`.

## 3. Code: GitHub

Create an empty repository under your **personal** GitHub account; Netlify's free plan doesn't cover private repositories owned by an organization. In the project folder:

```bash
git init -b main
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
git push -u origin main
```

`.env` files are ignored by Git. Never upload them.

## 4. Netlify

1. **Add new project > Import an existing project**, and pick the repository.
2. Leave the build settings as they are; `netlify.toml` sets them.
3. Choose the project name. It becomes the address: `https://YOUR-NAME.netlify.app`.
4. Add these environment variables:

   | Name | Value |
   | --- | --- |
   | `SITE_URL` | `https://YOUR-NAME.netlify.app` |
   | `CLIENT_IP_HEADER` | `x-nf-client-connection-ip` |
   | `DATABASE_URL` | the pooled address from step 1 |
   | `REDIS_URL` | from step 2, if you did it |
   | `APP_SECRET` | optional: 40 random letters and numbers. Without it, secrets are derived from the database password |
   | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | your admin sign-in. At least 10 characters with upper case, lower case and a number |

5. Deploy. The first deploy creates the tables, your admin account and the sample products.
6. New projects may be visible to your team only, and the shop can't work that way: the lock also stops the website from reaching its own API ("The shop didn't answer"). Under **Project configuration > Access & security > Visitor access**, make the site public.
7. Open the site, sign in and go to `/admin`. Then delete `SEED_ADMIN_PASSWORD` from Netlify; it's only used once.

If sign-in says "Request blocked", `SITE_URL` doesn't exactly match the site's address.

## 5. Email

Until this is done, emails are only written to the function log (**Logs > Functions > shop-api**), so **new customers can't confirm their accounts by themselves**.

1. Create a [Brevo](https://www.brevo.com) account, verify a sender address or your domain, and create an API key.
2. On Netlify add `EMAIL_PROVIDER` = `brevo`, `BREVO_API_KEY`, and `EMAIL_FROM` (the verified address). Deploy again.

## Before you take real orders

- Watch the credits. At 300 the free plan stops until next month, so move to a paid plan before launch. Confirm the plan's terms suit a business.
- Replace the sample products, coupons and store name.
- Add your own domain, then update `SITE_URL`.
- Add privacy, returns and terms pages that fit your business.
- Set up database backups. Neon's free plan keeps only a short restore history.
- Have someone independent review security before you handle many customers' data.
