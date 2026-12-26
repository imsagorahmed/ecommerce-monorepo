import { API_PREFIX, ERROR_CODES, STORE_NAME } from "@repo/shared";
import { z } from "zod";
import { routeRegistry } from "./http.js";

type Json = Record<string, unknown>;
const toJson = (s: z.ZodType) => z.toJSONSchema(s, { target: "openapi-3.0", io: "input", unrepresentable: "any" }) as Json;

function parameters(schema: z.ZodType | undefined, where: "path" | "query") {
  if (!schema) return [];
  const json = toJson(schema) as { properties?: Record<string, Json>; required?: string[] };
  return Object.entries(json.properties ?? {}).map(([name, s]) => ({
    name,
    in: where,
    required: where === "path" || (json.required?.includes(name) ?? false),
    schema: s,
  }));
}
const error = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});

/** Built from the same definitions that run the API, so it can't fall out of date. */
export function openApiDocument() {
  const paths: Record<string, Json> = {};
  for (const r of routeRegistry) {
    const access = r.access as string | string[];
    const staff = Array.isArray(access);
    const path = r.path.replace(/:(\w+)/g, "{$1}");
    const status = String(r.status ?? 200);
    (paths[path] ??= {})[r.method] = {
      tags: [r.tag],
      summary: r.summary,
      ...(staff && { description: `Requires role: ${access.join(" or ")}` }),
      ...(access !== "public" ? { security: [{ bearer: [] }] } : r.cookieAuth ? { security: [{ refreshCookie: [], csrf: [] }] } : {}),
      parameters: [...parameters(r.params, "path"), ...parameters(r.query, "query")],
      ...(r.body && { requestBody: { required: true, content: { "application/json": { schema: toJson(r.body) } } } }),
      responses: {
        [status]: {
          description: r.returns ? `Returns ${r.returns} (see packages/shared/src/contracts.ts)` : "Success",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["data"],
                properties: {
                  data: r.returns ? { title: r.returns } : {},
                  ...(r.returns?.startsWith("ApiPage") && { meta: { $ref: "#/components/schemas/PageMeta" } }),
                },
              },
            },
          },
        },
        ...((r.body || r.query || r.params) && { "400": error("Invalid input") }),
        ...((access !== "public" || r.cookieAuth) && { "401": error("Not signed in") }),
        ...((staff || r.cookieAuth) && { "403": error("Not allowed") }),
        "429": error("Too many requests"),
      },
    };
  }
  return {
    openapi: "3.0.3",
    info: {
      title: `${STORE_NAME} API`,
      version: "1.0.0",
      description: "All money is in whole paisa (৳1 = 100). Successful responses are `{ data, meta? }`, failures are `{ error }`.",
    },
    servers: [{ url: API_PREFIX }],
    paths,
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        refreshCookie: { type: "apiKey", in: "cookie", name: "refresh_token" },
        csrf: { type: "apiKey", in: "header", name: "x-csrf-token" },
      },
      schemas: {
        PageMeta: {
          type: "object",
          properties: Object.fromEntries(["page", "pageSize", "total", "totalPages"].map((k) => [k, { type: "integer" }])),
        },
        Error: {
          type: "object",
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string", enum: ERROR_CODES },
                message: { type: "string" },
                fields: { type: "object", additionalProperties: { type: "string" } },
                details: {},
                requestId: { type: "string" },
              },
            },
          },
        },
      },
    },
  };
}
