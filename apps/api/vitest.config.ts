import { defineConfig } from "vitest/config";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://shop:shop@localhost:5432/shop_test";
if (!/test/.test(new URL(url).pathname)) throw new Error("TEST_DATABASE_URL must name a test database: it gets wiped.");

export default defineConfig({
  test: {
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    globalSetup: "./test/global-setup.ts",
    env: {
      NODE_ENV: "test",
      DATABASE_URL: url,
      DIRECT_DATABASE_URL: url,
      // TEST_REDIS_URL=none runs everything without Redis.
      ...(process.env.TEST_REDIS_URL !== "none" && { REDIS_URL: process.env.TEST_REDIS_URL ?? "redis://localhost:6379/15" }),
      WEB_URL: "http://shop.test",
      JWT_ACCESS_SECRET: "test-access-secret-0123456789abcdef0123",
      CSRF_SECRET: "test-csrf-secret-0123456789abcdef012345",
      PROXY_SECRET: "test-proxy-secret-0123456789abcdef01234",
      RATE_LIMIT_ENABLED: "true",
    },
  },
});
