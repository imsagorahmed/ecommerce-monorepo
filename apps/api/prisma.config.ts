import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";
import { fillSettings } from "./settings.mjs";

if (existsSync(".env")) process.loadEnvFile(".env");
if (process.env.NETLIFY) fillSettings();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed-entry.ts" },
  datasource: {
    // Migrations need a direct connection; Neon calls its other address "pooled".
    url: process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL ?? "",
  },
});
