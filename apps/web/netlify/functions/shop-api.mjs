import { fillSettings } from "@repo/api/settings";

let api;
const load = () => {
  fillSettings();
  process.env.REQUIRE_PROXY_SECRET ??= "true";
  process.env.DATABASE_POOL_MAX ??= "3";
  return (api ??= import("@repo/api/netlify"));
};

/** The whole API as one function. Only the website, which knows PROXY_SECRET, can call it. */
export default async function shopApi(req, context) {
  const { handle } = await load();
  return handle(req, "/.netlify/functions/shop-api", (p) => context.waitUntil(p));
}
