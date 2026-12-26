/** Once a day, removes expired tokens and old sign-in counters. */
export default async function shopCleanUp() {
  process.env.WEB_URL ??= process.env.SITE_URL;
  process.env.NODE_ENV ??= "production";
  const { cleanUp } = await import("@repo/api/netlify");
  await cleanUp();
}
export const config = { schedule: "@daily" };
