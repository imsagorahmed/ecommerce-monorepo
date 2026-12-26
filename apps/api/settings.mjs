import { hkdfSync } from "node:crypto";

/**
 * What the secrets are worked out from: APP_SECRET, or failing that the database password, which
 * the host made at random and which already guards everything. Changing either signs everyone out.
 */
function rootSecret(env) {
  if (env.APP_SECRET) return env.APP_SECRET.length >= 32 ? env.APP_SECRET : undefined;
  const password = URL.parse(env.DATABASE_URL ?? "")?.password ?? "";
  return password.length >= 12 ? password : undefined;
}

/** A separate secret for each purpose, all worked out from one. */
export function secretFor(name, env = process.env) {
  if (env[name]) return env[name];
  const root = rootSecret(env);
  return root && Buffer.from(hkdfSync("sha256", root, "shop", name, 32)).toString("base64url");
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
