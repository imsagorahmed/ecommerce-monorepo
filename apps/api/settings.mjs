import { hkdfSync } from "node:crypto";

/** A separate secret for each purpose, all worked out from one APP_SECRET. */
export function secretFor(name, env = process.env) {
  if (env[name]) return env[name];
  if (!env.APP_SECRET || env.APP_SECRET.length < 32) return undefined;
  return Buffer.from(hkdfSync("sha256", env.APP_SECRET, "shop", name, 32)).toString("base64url");
}

/** On Netlify the API and website share one address and one short list of settings. Fills in the rest. */
export function fillSettings(env = process.env) {
  env.NODE_ENV ??= "production";
  env.WEB_URL ??= env.SITE_URL;
  for (const name of ["JWT_ACCESS_SECRET", "CSRF_SECRET", "PROXY_SECRET"]) {
    const value = secretFor(name, env);
    if (value) env[name] = value;
  }
  // Neon's direct address is the pooled one without "-pooler".
  if (env.DATABASE_URL) env.DIRECT_DATABASE_URL ??= env.DATABASE_URL.replace(/-pooler(?=\.[^/]*\.neon\.tech)/, "");
}
