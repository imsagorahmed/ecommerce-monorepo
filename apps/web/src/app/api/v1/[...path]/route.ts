import type { NextRequest } from "next/server";
import type { ApiErrorBody } from "@repo/shared";
import { apiUrl } from "@/lib/api-url";

/**
 * Passes browser requests on to the API. Keeping both on one address means the refresh
 * cookie is first-party (SameSite=Strict works) and the API's own address stays private.
 */
const REQUEST_HEADERS = ["accept", "authorization", "content-type", "origin", "user-agent", "x-csrf-token"];
const RESPONSE_HEADERS = ["cache-control", "content-type", "ratelimit", "ratelimit-policy", "retry-after", "x-request-id"];
const COOKIES = ["refresh_token", "csrf_token"];

const unreachable = (status: number) =>
  Response.json(
    { error: { code: "INTERNAL_ERROR", message: "The shop is waking up. Try again in a few seconds." } } satisfies ApiErrorBody,
    { status, headers: { "retry-after": "5" } },
  );

function visitorAddress(req: NextRequest) {
  const named = process.env.CLIENT_IP_HEADER && req.headers.get(process.env.CLIENT_IP_HEADER);
  return named || req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}

async function forward(req: NextRequest) {
  const headers = new Headers();
  for (const h of REQUEST_HEADERS) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  const cookies = COOKIES.flatMap((n) => {
    const c = req.cookies.get(n);
    return c ? [`${n}=${c.value}`] : [];
  });
  if (cookies.length) headers.set("cookie", cookies.join("; "));
  headers.set("x-client-ip", visitorAddress(req));
  headers.set("x-proxy-secret", process.env.PROXY_SECRET ?? "");

  let body: ArrayBuffer | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    if (Number(req.headers.get("content-length") ?? 0) > 200_000)
      return Response.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "That request is too large." } } satisfies ApiErrorBody, { status: 413 });
    const buffer = await req.arrayBuffer();
    if (buffer.byteLength) body = buffer;
  }
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}${req.nextUrl.pathname}${req.nextUrl.search}`, {
      method: req.method,
      headers,
      ...(body && { body }),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return unreachable(504);
  }
  // A sleeping free-tier host answers with its own HTML page; never pass that on.
  if (res.status >= 502 && !res.headers.get("content-type")?.includes("json")) return unreachable(503);

  const out = new Headers();
  for (const h of RESPONSE_HEADERS) {
    const v = res.headers.get(h);
    if (v) out.set(h, v);
  }
  for (const c of res.headers.getSetCookie()) out.append("set-cookie", c);
  return new Response(res.status === 204 ? null : res.body, { status: res.status, headers: out });
}
export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
