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

/**
 * Edge caching wrapper around OpenNext so concurrent traffic spikes hit
 * Cloudflare Cache API in sub-millisecond CPU time instead of invoking SSR.
 */
const worker = {
  async fetch(request: Request, env: CfEnv, ctx: CfExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const cacheable = isPublicCacheableGet(request, url);

    if (cacheable && typeof caches !== "undefined") {
      try {
        const edgeCache = (caches as unknown as { default: Cache }).default;
        const cacheKey = buildEdgeCacheRequest(request, url);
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

        const originResp = await openNextWorker.fetch(request, env, ctx);
        const hasSetCookie = originResp.headers.has("Set-Cookie");

        /* Every route reaching here passed `isPublicCacheableGet` (unpersonalized public shell;
           auth/personalized state hydrates client-side from localStorage). Cache 200 responses
           even if Next.js emitted `private, no-store` from `searchParams` or dynamic `[id]`. */
        if (originResp.status === 200 && !hasSetCookie) {
          const [clientBody, cacheBody] = originResp.body ? originResp.body.tee() : [null, null];
          const headers = new Headers(originResp.headers);
          headers.set("Cache-Control", "public, max-age=10, s-maxage=30, stale-while-revalidate=120");
          headers.set("CDN-Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
          headers.set("Vary", "Accept-Encoding");
          headers.set("X-UTI-Edge-Cache", "MISS");

          if (cacheBody) {
            const toStore = new Response(cacheBody, {
              status: originResp.status,
              statusText: originResp.statusText,
              headers,
            });
            ctx.waitUntil(edgeCache.put(cacheKey, toStore).catch(() => {}));
          }

          return new Response(clientBody, {
            status: originResp.status,
            statusText: originResp.statusText,
            headers,
          });
        }
        return originResp;
      } catch {
        return openNextWorker.fetch(request, env, ctx);
      }
    }

    return openNextWorker.fetch(request, env, ctx);
  },
};

export default worker;
