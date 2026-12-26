let api;
const load = () => {
  // The API and website share one address and one set of settings here.
  process.env.WEB_URL ??= process.env.SITE_URL;
  process.env.NODE_ENV ??= "production";
  process.env.REQUIRE_PROXY_SECRET ??= "true";
  process.env.DATABASE_POOL_MAX ??= "3";
  return (api ??= import("@repo/api/netlify"));
};

/** The whole API as one function. Only the website, which knows PROXY_SECRET, can call it. */
export default async function shopApi(req, context) {
  const { handle } = await load();
  return handle(req, "/.netlify/functions/shop-api", (p) => context.waitUntil(p));
}
