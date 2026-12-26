import { fillSettings } from "../settings.mjs";

if (process.env.NETLIFY) {
  process.env.NODE_ENV = "production";
  fillSettings();
}
await import("./seed.js");
