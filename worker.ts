/* eslint-disable @typescript-eslint/ban-ts-comment */
import * as Sentry from "@sentry/nextjs/cloudflare";
// @ts-ignore — `.open-next/worker.js` is generated during `opennextjs-cloudflare build`.
import { default as openNextWorker, DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge };

/*
 * Edge shield in front of OpenNext.
 *
 * Error 1102 ("Worker exceeded resource limits") means an isolate ran out of CPU time
 * or crossed its 128 MB memory ceiling. A full Next.js SSR render is by far the most
 * expensive thing this Worker does, so under a registration rush the goal is simple:
 * almost no request should trigger a render.
 *
 *   1. Stale-while-revalidate. A cached page is ALWAYS answered from the colo cache;
 *      once it is older than FRESH_MS it is refreshed by one background render.
 *      There is no moment where the entry expires and a thousand users render at once.
 *   2. Single-flight. Concurrent misses for the same key inside an isolate share one
 *      render instead of each starting their own.
 *   3. No retry-on-5xx. Re-rendering a request that just failed doubles the load at
 *      exactly the moment the isolate is overloaded; the stale copy is served instead.
 *   4. Deployment-scoped keys. Cached HTML references hashed `/_next/static` chunks,
 *      so entries are keyed by Worker version and never outlive the build they belong to.
 *
 * Auth lives in localStorage and no server component reads cookies or headers, so every
 * SSR response — including the login/register/dashboard shells — is identical for all
 * users and safe to share from the edge.
 */

/* Unpersonalised public pages. */
const PUBLIC_CACHEABLE_PREFIXES = [
  "/competitions",
  "/dance-competition",
  "/events",
  "/courses",
  "/workshops",
  "/shop",
  "/vip",
  "/gallery",
  "/about",
  "/contact",
  "/terms",
  "/terms-and-conditions",
  "/privacy",
  "/privacy-policy",
];

/* Client-rendered app shells: the server output is a loader that hydrates from
   localStorage, so it is the same for every visitor. These are the pages a user
   lands on right after registering or logging in — the hottest paths in a rush. */
const APP_SHELL_PREFIXES = [
  "/register",
  "/login",
  "/dashboard",
  "/complete-profile",
  "/forgot-password",
  "/rewards",
  "/judge",
  "/volunteer",
];

/* Never cached: APIs, framework internals, one-off tokens, per-order pages, search, live leaderboard. */
const PRIVATE_PREFIXES = ["/api/", "/_next/", "/monitoring", "/verify", "/search", "/shop/orders", "/merchandise", "/leaderboard"];

/* Served from cache without a refresh for this long; after that a background render
   refreshes it while users keep receiving the cached copy. */
const FRESH_MS = 60_000;
/* How long the colo cache keeps an entry at all (it doubles as stale-if-error). */
const STORE_TTL_S = 86_400;
/* Responses larger than this are streamed straight through instead of buffered. */
const MAX_BUFFERED_BYTES = 4 * 1024 * 1024;
const NEXT_IMAGE_TTL_S = 7 * 86_400;

const CACHED_AT_HEADER = "X-UTI-Cached-At";
const CLIENT_CACHE_CONTROL = "public, max-age=15, s-maxage=60, stale-while-revalidate=600, stale-if-error=86400";
const CLIENT_VARY = "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding";

const TRACKING_QUERY_PARAMS = [
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "igshid",
  "si",
  "mc_cid",
  "mc_eid",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
];

interface CfEnv {
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
  CF_VERSION_METADATA?: { id?: string };
  [key: string]: unknown;
}

interface CfExecutionContext {
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException?: () => void;
}

type Snapshot = {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: ArrayBuffer;
};

/* Per-isolate coordination. Both maps only ever hold in-progress work, so they stay tiny. */
const inflightRenders = new Map<string, Promise<Snapshot | null>>();
const backgroundRefreshes = new Set<string>();

function fnv1a32(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function matchesPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`) || (prefix.endsWith("/") && path.startsWith(prefix));
}

function isCacheablePageGet(request: Request, url: URL): boolean {
  if (request.method !== "GET") return false;
  if (request.headers.get("next-action")) return false;
  if (request.headers.get("authorization")) return false;

  const p = url.pathname;
  if (p.endsWith("/book")) return false;
  if (PRIVATE_PREFIXES.some((prefix) => matchesPrefix(p, prefix))) return false;
  if (p === "/" || p === "/sitemap.xml" || p === "/robots.txt") return true;
  return (
    PUBLIC_CACHEABLE_PREFIXES.some((prefix) => matchesPrefix(p, prefix)) ||
    APP_SHELL_PREFIXES.some((prefix) => matchesPrefix(p, prefix))
  );
}

function deploymentId(env: CfEnv): string {
  return env.CF_VERSION_METADATA?.id || "local";
}

function buildPageCacheKey(request: Request, url: URL, env: CfEnv): Request {
  const cacheUrl = new URL(url.toString());
  for (const param of TRACKING_QUERY_PARAMS) {
    cacheUrl.searchParams.delete(param);
  }
  if (request.headers.get("rsc") === "1") {
    cacheUrl.searchParams.set("__cf_rsc", "1");
  }
  if (request.headers.get("next-router-prefetch") === "1") {
    cacheUrl.searchParams.set("__cf_prefetch", "1");
  }
  const segmentPrefetch = request.headers.get("next-router-segment-prefetch");
  if (segmentPrefetch) {
    cacheUrl.searchParams.set("__cf_seg", fnv1a32(segmentPrefetch));
  }
  const tree = request.headers.get("next-router-state-tree");
  if (tree) {
    cacheUrl.searchParams.set("__cf_tree", fnv1a32(tree));
  }
  cacheUrl.searchParams.set("__cf_v", deploymentId(env));
  cacheUrl.searchParams.sort();
  return new Request(cacheUrl.toString(), { method: "GET" });
}

function edgeCache(): Cache | null {
  if (typeof caches === "undefined") return null;
  return (caches as unknown as { default: Cache }).default;
}

function snapshotToResponse(snapshot: Snapshot, cacheStatus: string): Response {
  const headers = new Headers(snapshot.headers);
  headers.delete(CACHED_AT_HEADER);
  headers.set("Cache-Control", CLIENT_CACHE_CONTROL);
  headers.set("Vary", CLIENT_VARY);
  headers.set("X-UTI-Edge-Cache", cacheStatus);
  return new Response(snapshot.body, {
    status: snapshot.status,
    statusText: snapshot.statusText,
    headers,
  });
}

function cachedToClientResponse(cached: Response, cacheStatus: string): Response {
  const headers = new Headers(cached.headers);
  headers.delete(CACHED_AT_HEADER);
  headers.set("Cache-Control", CLIENT_CACHE_CONTROL);
  headers.set("Vary", CLIENT_VARY);
  headers.set("X-UTI-Edge-Cache", cacheStatus);
  return new Response(cached.body, {
    status: cached.status,
    statusText: cached.statusText,
    headers,
  });
}

function storeSnapshot(cache: Cache, cacheKey: Request, snapshot: Snapshot): Promise<void> {
  const headers = new Headers(snapshot.headers);
  headers.set("Cache-Control", `public, max-age=${STORE_TTL_S}`);
  headers.set("Vary", "Accept-Encoding");
  headers.set(CACHED_AT_HEADER, String(Date.now()));
  return cache
    .put(
      cacheKey,
      new Response(snapshot.body, {
        status: snapshot.status,
        statusText: snapshot.statusText,
        headers,
      })
    )
    .catch(() => {});
}

function cachedAgeMs(cached: Response): number {
  const at = Number(cached.headers.get(CACHED_AT_HEADER));
  return Number.isFinite(at) && at > 0 ? Date.now() - at : Number.POSITIVE_INFINITY;
}

/**
 * Renders through OpenNext and, if the result may be shared, buffers it once so the
 * cache and every coalesced waiter can be answered from the same bytes.
 * Returns `snapshot: null` together with the live `response` when it must not be shared.
 */
async function renderPage(
  request: Request,
  env: CfEnv,
  ctx: CfExecutionContext
): Promise<{ snapshot: Snapshot | null; response: Response | null }> {
  const resp: Response = await openNextWorker.fetch(request, env, ctx);
  const contentLength = Number(resp.headers.get("content-length") || "0");
  const shareable =
    resp.status === 200 &&
    !resp.headers.has("Set-Cookie") &&
    !(resp.headers.get("Vary") || "").includes("*") &&
    contentLength <= MAX_BUFFERED_BYTES;
  if (!shareable) return { snapshot: null, response: resp };

  const body = await resp.arrayBuffer();
  if (body.byteLength > MAX_BUFFERED_BYTES) {
    return { snapshot: null, response: new Response(body, resp) };
  }
  const headers: [string, string][] = [];
  resp.headers.forEach((value, key) => {
    if (key.toLowerCase() !== "set-cookie") headers.push([key, value]);
  });
  return {
    snapshot: { status: resp.status, statusText: resp.statusText, headers, body },
    response: null,
  };
}

/* Renders once per key per isolate and writes the result to the colo cache. */
function renderShared(
  key: string,
  cache: Cache,
  cacheKey: Request,
  request: Request,
  env: CfEnv,
  ctx: CfExecutionContext
): { promise: Promise<Snapshot | null>; leader: Promise<Response | null> | null } {
  const existing = inflightRenders.get(key);
  if (existing) return { promise: existing, leader: null };

  let resolveLeader: (r: Response | null) => void = () => {};
  const leader = new Promise<Response | null>((resolve) => {
    resolveLeader = resolve;
  });

  const promise = (async () => {
    try {
      const { snapshot, response } = await renderPage(request, env, ctx);
      resolveLeader(response);
      if (snapshot) ctx.waitUntil(storeSnapshot(cache, cacheKey, snapshot));
      return snapshot;
    } catch (err) {
      resolveLeader(null);
      throw err;
    } finally {
      inflightRenders.delete(key);
    }
  })();
  inflightRenders.set(key, promise);
  return { promise, leader };
}

function copyForBackground(request: Request): Request {
  return new Request(request.url, { method: "GET", headers: new Headers(request.headers) });
}

function transientRecoveryHtml(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reconnecting | Upgrade Talents India</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05060d;color:#fff;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}.card{max-width:420px;padding:32px;border-radius:24px;border:1px solid rgba(255,255,255,.12);background:#0d1021}button{margin-top:16px;padding:12px 24px;border-radius:999px;border:0;background:#bfff2e;color:#000;font-weight:700;cursor:pointer}</style></head><body><div class="card"><h2>Refreshing Connection...</h2><p style="color:#a1a1aa;font-size:14px">Our server is experiencing high traffic. Automatically retrying in a moment.</p><button onclick="location.reload()">Try Again Now</button></div><script>setTimeout(function(){location.reload()},2000+Math.floor(Math.random()*3000))</script></body></html>`;
  return new Response(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": "3",
    },
  });
}

function gatewayError(acceptsHtml: boolean, method: string): Response {
  if (acceptsHtml && method === "GET") return transientRecoveryHtml();
  return new Response(JSON.stringify({ detail: "Temporary gateway error, please retry." }), {
    status: 503,
    headers: { "Content-Type": "application/json", "Retry-After": "3", "Cache-Control": "no-store" },
  });
}

async function handleCacheablePage(
  request: Request,
  url: URL,
  env: CfEnv,
  ctx: CfExecutionContext,
  cache: Cache,
  acceptsHtml: boolean
): Promise<Response> {
  const cacheKey = buildPageCacheKey(request, url, env);
  const key = cacheKey.url;

  let cached: Response | undefined;
  try {
    cached = await cache.match(cacheKey);
  } catch {
    cached = undefined;
  }

  if (cached) {
    const stale = cachedAgeMs(cached) > FRESH_MS;
    if (stale && !backgroundRefreshes.has(key) && !inflightRenders.has(key)) {
      backgroundRefreshes.add(key);
      const bgRequest = copyForBackground(request);
      ctx.waitUntil(
        renderShared(key, cache, cacheKey, bgRequest, env, ctx)
          .promise.catch(() => null)
          .finally(() => backgroundRefreshes.delete(key))
      );
      return cachedToClientResponse(cached, "STALE");
    }
    return cachedToClientResponse(cached, stale ? "STALE" : "HIT");
  }

  try {
    const { promise, leader } = renderShared(key, cache, cacheKey, request, env, ctx);
    const snapshot = await promise;
    if (snapshot) return snapshotToResponse(snapshot, leader ? "MISS" : "COALESCED");

    // The render produced something that must not be shared (404, redirect, 5xx, ...).
    if (leader) {
      const own = await leader;
      if (own) {
        if (own.status >= 500 && acceptsHtml) return transientRecoveryHtml();
        return own;
      }
    }
    // A coalesced waiter whose leader got an unshareable answer renders for itself.
    const resp: Response = await openNextWorker.fetch(request, env, ctx);
    if (resp.status >= 500 && acceptsHtml) return transientRecoveryHtml();
    return resp;
  } catch {
    return gatewayError(acceptsHtml, request.method);
  }
}

/* Optimised images: every `/_next/image` URL is immutable for a given src+width+quality,
   so serve repeats from the colo cache instead of re-fetching the upstream image. */
async function handleNextImage(
  request: Request,
  url: URL,
  env: CfEnv,
  ctx: CfExecutionContext,
  cache: Cache
): Promise<Response> {
  const cacheKey = new Request(url.toString(), { method: "GET" });
  try {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  } catch {
    /* fall through to origin */
  }

  const resp: Response = await openNextWorker.fetch(request, env, ctx);
  if (resp.status !== 200 || !resp.body || resp.headers.has("Set-Cookie")) return resp;

  const [clientBody, cacheBody] = resp.body.tee();
  const headers = new Headers(resp.headers);
  headers.set("Cache-Control", `public, max-age=${NEXT_IMAGE_TTL_S}, immutable`);
  ctx.waitUntil(
    cache.put(cacheKey, new Response(cacheBody, { status: 200, headers })).catch(() => {})
  );
  return new Response(clientBody, { status: 200, headers });
}

const worker = {
  async fetch(request: Request, env: CfEnv, ctx: CfExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const acceptsHtml = (request.headers.get("accept") || "").includes("text/html");
    const cache = edgeCache();

    if (cache && request.method === "GET" && url.pathname === "/_next/image") {
      return handleNextImage(request, url, env, ctx, cache);
    }

    if (cache && isCacheablePageGet(request, url)) {
      return handleCacheablePage(request, url, env, ctx, cache, acceptsHtml);
    }

    try {
      const resp: Response = await openNextWorker.fetch(request, env, ctx);
      if (resp.status >= 500) {
        Sentry.captureMessage(`Website Worker HTTP ${resp.status} on ${url.pathname}`, "error");
        if (acceptsHtml && request.method === "GET") {
          return transientRecoveryHtml();
        }
      }
      if (matchesPrefix(url.pathname, "/leaderboard")) {
        const headers = new Headers(resp.headers);
        headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
        headers.set("X-UTI-Edge-Cache", "BYPASS");
        return new Response(resp.body, {
          status: resp.status,
          statusText: resp.statusText,
          headers,
        });
      }
      return resp;
    } catch (err) {
      Sentry.captureException(err);
      return gatewayError(acceptsHtml, request.method);
    }
  },
};

export default Sentry.withSentry(
  (env: CfEnv) => ({
    dsn:
      (typeof env?.NEXT_PUBLIC_SENTRY_DSN === "string" && env.NEXT_PUBLIC_SENTRY_DSN) ||
      "https://af9474985b06507ed393212e23eddac1@o4512550471401472.ingest.us.sentry.io/4512550516555776",
    environment: "production",
    tracesSampleRate: 0.1,
  }),
  worker
);
