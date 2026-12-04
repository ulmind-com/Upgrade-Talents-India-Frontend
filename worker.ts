/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-ignore — `.open-next/worker.js` is generated during `opennextjs-cloudflare build`.
import { default as openNextWorker, DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge };

const PUBLIC_CACHEABLE_PREFIXES = [
  "/",
  "/competitions",
  "/dance-competition",
  "/events",
  "/leaderboard",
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

const PRIVATE_PREFIXES = [
  "/api/",
  "/_next/",
  "/dashboard",
  "/login",
  "/register",
  "/complete-profile",
  "/forgot-password",
  "/verify",
  "/judge",
  "/volunteer",
  "/rewards",
  "/search",
];

function fnv1a32(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function isPublicCacheableGet(request: Request, url: URL): boolean {
  if (request.method !== "GET") return false;
  if (request.headers.get("next-action")) return false;
  if (request.headers.get("authorization")) return false;

  const p = url.pathname;
  if (p.endsWith("/book") || p.startsWith("/shop/orders") || p.startsWith("/merchandise/orders")) {
    return false;
  }
  for (const priv of PRIVATE_PREFIXES) {
    if (p.startsWith(priv)) return false;
  }
  if (p === "/" || p === "/sitemap.xml" || p === "/robots.txt") return true;
  return PUBLIC_CACHEABLE_PREFIXES.some(
    (prefix) => prefix !== "/" && (p === prefix || p.startsWith(`${prefix}/`))
  );
}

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

function buildEdgeCacheRequest(request: Request, url: URL): Request {
  const cacheUrl = new URL(url.toString());
  for (const param of TRACKING_QUERY_PARAMS) {
    cacheUrl.searchParams.delete(param);
  }
  cacheUrl.searchParams.sort();
  if (request.headers.get("rsc") === "1") {
    cacheUrl.searchParams.set("__cf_rsc", "1");
  }
  if (request.headers.get("next-router-prefetch") === "1") {
    cacheUrl.searchParams.set("__cf_prefetch", "1");
  }
  const tree = request.headers.get("next-router-state-tree");
  if (tree) {
    cacheUrl.searchParams.set("__cf_tree", fnv1a32(tree));
  }
  return new Request(cacheUrl.toString(), { method: "GET" });
}

interface CfEnv {
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
  [key: string]: unknown;
}

interface CfExecutionContext {
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException?: () => void;
}

function buildStaleCacheRequest(cacheKey: Request): Request {
  const staleUrl = new URL(cacheKey.url);
  staleUrl.searchParams.set("__cf_stale", "1");
  return new Request(staleUrl.toString(), { method: "GET" });
}

function transientRecoveryHtml(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reconnecting | Upgrade Talents India</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05060d;color:#fff;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}.card{max-width:420px;padding:32px;border-radius:24px;border:1px solid rgba(255,255,255,.12);background:#0d1021}button{margin-top:16px;padding:12px 24px;border-radius:999px;border:0;background:#bfff2e;color:#000;font-weight:700;cursor:pointer}</style></head><body><div class="card"><h2>Refreshing Connection...</h2><p style="color:#a1a1aa;font-size:14px">Our server is updating or experiencing high traffic. Automatically retrying in 2 seconds.</p><button onclick="location.reload()">Try Again Now</button></div><script>setTimeout(function(){location.reload()},2000)</script></body></html>`;
  return new Response(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": "2",
    },
  });
}

async function fetchOriginWithRetry(
  request: Request,
  env: CfEnv,
  ctx: CfExecutionContext
): Promise<Response> {
  const canRetry = request.method === "GET" || request.method === "HEAD";
  const retryReq = canRetry ? request.clone() : null;
  try {
    const resp = await openNextWorker.fetch(request, env, ctx);
    if (resp.status >= 500 && retryReq) {
      return await openNextWorker.fetch(retryReq, env, ctx);
    }
    return resp;
  } catch (err) {
    if (retryReq) {
      return await openNextWorker.fetch(retryReq, env, ctx);
    }
    throw err;
  }
}

/**
 * Edge caching wrapper around OpenNext so concurrent traffic spikes hit
 * Cloudflare Cache API in sub-millisecond CPU time instead of invoking SSR,
 * with stale-if-error protection against transient deploy/origin blips.
 */
const worker = {
  async fetch(request: Request, env: CfEnv, ctx: CfExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const cacheable = isPublicCacheableGet(request, url);
    const acceptsHtml = (request.headers.get("accept") || "").includes("text/html");

    if (cacheable && typeof caches !== "undefined") {
      const edgeCache = (caches as unknown as { default: Cache }).default;
      const cacheKey = buildEdgeCacheRequest(request, url);
      const staleKey = buildStaleCacheRequest(cacheKey);
      try {
        const cached = await edgeCache.match(cacheKey);
        if (cached) {
          const hitHeaders = new Headers(cached.headers);
          hitHeaders.set("X-UTI-Edge-Cache", "HIT");
          return new Response(cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers: hitHeaders,
          });
        }

        const originResp = await fetchOriginWithRetry(request, env, ctx);
        const hasSetCookie = originResp.headers.has("Set-Cookie");

        /* Every route reaching here passed `isPublicCacheableGet` (unpersonalized public shell;
           auth/personalized state hydrates client-side from localStorage). Cache 200 responses
           even if Next.js emitted `private, no-store` from `searchParams` or dynamic `[id]`. */
        if (originResp.status === 200 && !hasSetCookie) {
          const [clientBody, cacheBody] = originResp.body ? originResp.body.tee() : [null, null];
          const [freshBody, staleBody] = cacheBody ? cacheBody.tee() : [null, null];
          const headers = new Headers(originResp.headers);
          headers.set("Cache-Control", "public, max-age=15, s-maxage=60, stale-while-revalidate=600, stale-if-error=86400");
          headers.set("CDN-Cache-Control", "public, s-maxage=60, stale-while-revalidate=600, stale-if-error=86400");
          headers.set("Vary", "Accept-Encoding");
          headers.set("X-UTI-Edge-Cache", "MISS");

          if (freshBody) {
            const toStore = new Response(freshBody, {
              status: originResp.status,
              statusText: originResp.statusText,
              headers,
            });
            ctx.waitUntil(edgeCache.put(cacheKey, toStore).catch(() => {}));
          }
          if (staleBody) {
            const staleHeaders = new Headers(headers);
            staleHeaders.set("Cache-Control", "public, max-age=86400");
            staleHeaders.set("CDN-Cache-Control", "public, max-age=86400");
            const toStoreStale = new Response(staleBody, {
              status: originResp.status,
              statusText: originResp.statusText,
              headers: staleHeaders,
            });
            ctx.waitUntil(edgeCache.put(staleKey, toStoreStale).catch(() => {}));
          }

          return new Response(clientBody, {
            status: originResp.status,
            statusText: originResp.statusText,
            headers,
          });
        }

        if (originResp.status >= 500) {
          const stale = await edgeCache.match(staleKey).catch(() => undefined);
          if (stale) {
            const staleHeaders = new Headers(stale.headers);
            staleHeaders.set("X-UTI-Edge-Cache", "STALE-IF-ERROR");
            staleHeaders.set("Cache-Control", "no-store");
            return new Response(stale.body, {
              status: 200,
              headers: staleHeaders,
            });
          }
          if (acceptsHtml) return transientRecoveryHtml();
        }
        return originResp;
      } catch {
        const stale = await edgeCache.match(staleKey).catch(() => undefined);
        if (stale) {
          const staleHeaders = new Headers(stale.headers);
          staleHeaders.set("X-UTI-Edge-Cache", "STALE-IF-ERROR");
          staleHeaders.set("Cache-Control", "no-store");
          return new Response(stale.body, { status: 200, headers: staleHeaders });
        }
        if (acceptsHtml) return transientRecoveryHtml();
      }
    }

    try {
      const resp = await fetchOriginWithRetry(request, env, ctx);
      if (resp.status >= 500 && acceptsHtml && request.method === "GET") {
        return transientRecoveryHtml();
      }
      return resp;
    } catch {
      if (acceptsHtml && request.method === "GET") {
        return transientRecoveryHtml();
      }
      return new Response(JSON.stringify({ detail: "Temporary gateway error, please retry." }), {
        status: 503,
        headers: { "Content-Type": "application/json", "Retry-After": "2" },
      });
    }
  },
};

export default worker;
