// On Netlify the API shares the website's settings, so fill in what the API would otherwise ask for.
if (process.env.NETLIFY) {
  process.env.WEB_URL ??= process.env.SITE_URL;
  process.env.NODE_ENV = "production";
}
await import("./seed.js");
