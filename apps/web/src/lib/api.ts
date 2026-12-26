import { type ApiErrorBody, type ApiPage, CSRF_COOKIE, CSRF_HEADER, type ErrorCode, type SessionDto } from "@repo/shared";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "NETWORK",
    message: string,
    readonly fields: Record<string, string> = {},
    readonly details?: unknown,
  ) {
    super(message);
  }
}
export const errorMessage = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again in a moment.");

/**
 * The access token lives in this variable and nowhere else. It disappears with the tab;
 * the HttpOnly refresh cookie, which scripts can't read, brings the session back.
 */
let accessToken: string | null = null;
let onSessionEnd: (reason: ErrorCode) => void = () => {};
export const setAccessToken = (t: string | null) => {
  accessToken = t;
};
export const setSessionEndHandler = (fn: typeof onSessionEnd) => {
  onSessionEnd = fn;
};

const csrfToken = () =>
  document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${CSRF_COOKIE}=`))
    ?.slice(CSRF_COOKIE.length + 1);
/** The CSRF cookie sits beside the refresh cookie, so it tells us whether refreshing is worth trying. */
export const mayHaveSession = () => csrfToken() !== undefined;

async function send(method: string, path: string, body?: unknown, extra: Record<string, string> = {}) {
  try {
    return await fetch(`/api/v1${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "content-type": "application/json" }),
        ...(accessToken && { authorization: `Bearer ${accessToken}` }),
        ...extra,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      credentials: "same-origin",
      // Lets a refresh finish even if the page is reloaded halfway through.
      keepalive: path === "/auth/refresh",
    });
  } catch {
    throw new ApiError(0, "NETWORK", "We couldn't reach the shop. Check your connection and try again.");
  }
}
async function toError(res: Response) {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  const e = body?.error;
  return new ApiError(res.status, e?.code ?? "INTERNAL_ERROR", e?.message ?? "Something went wrong. Try again in a moment.", e?.fields, e?.details);
}

let refreshing: Promise<SessionDto | null> | null = null;
/**
 * Gets a new token pair. However many requests fail at once they all wait for this one call,
 * and a browser-wide lock stops two tabs from spending the same refresh token.
 */
export function refreshSession(): Promise<SessionDto | null> {
  refreshing ??= (async () => {
    const run = async () => {
      const csrf = csrfToken();
      if (!csrf) return null;
      const res = await send("POST", "/auth/refresh", undefined, { [CSRF_HEADER]: csrf });
      if (res.ok) {
        const { data } = (await res.json()) as { data: SessionDto };
        accessToken = data.accessToken;
        return data;
      }
      const err = await toError(res);
      if (err.status !== 401 && err.status !== 403) throw err; // the server is unwell, the session may be fine
      accessToken = null;
      onSessionEnd(err.code as ErrorCode);
      return null;
    };
    return "locks" in navigator ? ((await navigator.locks.request("auth-refresh", run)) as SessionDto | null) : run();
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function request(method: string, path: string, body?: unknown) {
  const usedToken = accessToken;
  let res = await send(method, path, body);
  if (res.status === 401 && usedToken) {
    const err = await toError(res);
    if (err.code !== "UNAUTHENTICATED") throw err;
    // Another request may already have renewed the token while this one was in flight.
    const renewed = accessToken !== usedToken && accessToken !== null ? true : await refreshSession();
    if (!renewed) throw err;
    res = await send(method, path, body);
  }
  if (!res.ok) throw await toError(res);
  return res.status === 204 ? undefined : ((await res.json()) as unknown);
}
const data = async <T>(p: Promise<unknown>) => ((await p) as { data: T } | undefined)?.data as T;

export const api = {
  get: <T>(path: string) => data<T>(request("GET", path)),
  page: <T>(path: string) => request("GET", path) as Promise<ApiPage<T>>,
  post: <T = void>(path: string, body?: unknown) => data<T>(request("POST", path, body)),
  put: <T = void>(path: string, body: unknown) => data<T>(request("PUT", path, body)),
  patch: <T = void>(path: string, body: unknown) => data<T>(request("PATCH", path, body)),
  delete: <T = void>(path: string) => data<T>(request("DELETE", path)),
  logout: async () => {
    const res = await send("POST", "/auth/logout", undefined, { [CSRF_HEADER]: csrfToken() ?? "" });
    if (!res.ok) throw await toError(res);
  },
};
