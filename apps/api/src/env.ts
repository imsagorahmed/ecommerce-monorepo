import { z } from "zod";

const bool = (d: "true" | "false") => z.enum(["true", "false"]).default(d).transform((v) => v === "true");
const secret = z.string().min(32, "must be at least 32 characters");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().default(4000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    DATABASE_URL: z.string().min(1),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).default(10),
    /** Without it nothing is cached and request limits are counted per server, not across all of them. */
    REDIS_URL: z.string().min(1).optional(),
    /** Public address of the website, used in emails. */
    WEB_URL: z.url().transform((u) => u.replace(/\/$/, "")),
    /** Comma-separated extra origins allowed to call the API from a browser. */
    CORS_ORIGINS: z.string().default(""),
    JWT_ACCESS_SECRET: secret,
    CSRF_SECRET: secret,
    /** Shared with the website so the API can trust the visitor address it forwards. */
    PROXY_SECRET: secret,
    ACCESS_TOKEN_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    /**
     * Seconds in which a just-rotated refresh token may be presented again by the same browser.
     * Covers a page reloaded mid-refresh. 0 = treat every reuse as theft.
     */
    REFRESH_GRACE_SECONDS: z.coerce.number().int().min(0).max(30).default(5),
    COOKIE_SECURE: z.enum(["true", "false"]).optional(),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    /** Refuse API calls that did not come through the website. On when both share one host. */
    REQUIRE_PROXY_SECRET: bool("false"),
    RATE_LIMIT_ENABLED: bool("true"),
    API_DOCS_ENABLED: bool("true"),
    EMAIL_PROVIDER: z.enum(["console", "brevo"]).default("console"),
    BREVO_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
  })
  .superRefine((e, ctx) => {
    if (e.EMAIL_PROVIDER === "brevo" && (!e.BREVO_API_KEY || !e.EMAIL_FROM))
      ctx.addIssue({ code: "custom", message: "EMAIL_PROVIDER=brevo needs BREVO_API_KEY and EMAIL_FROM" });
    if (new Set([e.JWT_ACCESS_SECRET, e.CSRF_SECRET, e.PROXY_SECRET]).size < 3)
      ctx.addIssue({ code: "custom", message: "JWT_ACCESS_SECRET, CSRF_SECRET and PROXY_SECRET must all differ" });
    if (e.NODE_ENV === "production" && /change-me/.test(e.JWT_ACCESS_SECRET + e.CSRF_SECRET + e.PROXY_SECRET))
      ctx.addIssue({ code: "custom", message: "Replace the example secrets before running in production" });
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === "production",
  isTest: parsed.data.NODE_ENV === "test",
  cookieSecure: (parsed.data.COOKIE_SECURE ?? String(parsed.data.NODE_ENV === "production")) === "true",
  allowedOrigins: new Set(
    [new URL(parsed.data.WEB_URL).origin, ...parsed.data.CORS_ORIGINS.split(",")].map((s) => s.trim()).filter(Boolean),
  ),
};
