import type { AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { backgroundDone } from "./lib/background.js";
import { assertUtc } from "./lib/db.js";

export { cleanUp } from "./lib/clean-up.js";

/** Starts the API once per function instance, on a port only this process can reach. */
const ready = (async () => {
  await assertUtc();
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
})();
ready.catch(() => {}); // reported by the first request instead

const HOP_BY_HOP = ["connection", "content-length", "host", "keep-alive", "transfer-encoding", "expect", "upgrade"];

export async function handle(req: Request, prefix: string, waitUntil: (p: Promise<unknown>) => void) {
  const url = new URL(req.url);
  const headers = new Headers(req.headers);
  for (const h of HOP_BY_HOP) headers.delete(h);
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
  const res = await fetch(`${await ready}${url.pathname.slice(prefix.length) || "/"}${url.search}`, {
    method: req.method,
    headers,
    redirect: "manual",
    ...(body?.byteLength && { body }),
  });
  waitUntil(backgroundDone());
  const out = new Headers(res.headers);
  for (const h of HOP_BY_HOP) out.delete(h);
  return new Response(res.status === 204 || res.status === 304 ? null : await res.arrayBuffer(), { status: res.status, headers: out });
}
