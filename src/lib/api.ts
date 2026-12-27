/**
 * Upgrade Talents India API client
 * Mirrors the FastAPI backend exactly. No backend contract is modified here.
 */

const DEFAULT_PROD_API_BASE = "https://event-management-backend-wsnf.onrender.com";

export function sanitizePublicEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "[SENSITIVE]") return undefined;
  return trimmed;
}

function resolveApiBase(): string {
  const raw = sanitizePublicEnv(process.env.NEXT_PUBLIC_API_BASE_URL);
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/$/, "");
  }
  return process.env.NODE_ENV === "production" ? DEFAULT_PROD_API_BASE : "http://localhost:8000";
}

export const API_BASE = resolveApiBase();

const TOKEN_KEY = "uti_access_token";
const ROLE_KEY = "uti_user_role";
const REG_TOKEN_KEY = "uti_registration_token";

export const tokenStore = {
  get: () => {
    try {
      return typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t: string) => {
    try {
      if (typeof window !== "undefined") localStorage.setItem(TOKEN_KEY, t);
    } catch {}
  },
  clear: () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(ROLE_KEY);
        localStorage.removeItem(REG_TOKEN_KEY);
        sessionStorage.clear();
      } catch {}
    }
  },
  getRole: () => {
    try {
      return typeof window === "undefined" ? null : localStorage.getItem(ROLE_KEY);
    } catch {
      return null;
    }
  },
  setRole: (r: string) => {
    try {
      if (typeof window !== "undefined") localStorage.setItem(ROLE_KEY, r);
    } catch {}
  },
  clearRole: () => {
    try {
      if (typeof window !== "undefined") localStorage.removeItem(ROLE_KEY);
    } catch {}
  },
  getReg: () => {
    try {
      return typeof window === "undefined" ? null : localStorage.getItem(REG_TOKEN_KEY);
    } catch {
      return null;
    }
  },
  setReg: (t: string) => {
    try {
      if (typeof window !== "undefined") localStorage.setItem(REG_TOKEN_KEY, t);
    } catch {}
  },
  clearReg: () => {
    try {
      if (typeof window !== "undefined") localStorage.removeItem(REG_TOKEN_KEY);
    } catch {}
  },
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function extractDetail(data: any, fallback: string) {
  const d = data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d.length) return d[0]?.msg || fallback;
  return data?.message || fallback;
}

type Opts = {
  method?: string;
  body?: any;
  auth?: boolean;
  regAuth?: boolean;
  form?: FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
  cache?: RequestCache;
  revalidate?: number;
  headers?: Record<string, string>;
  idempotencyKey?: string;
};

/* Long enough for browser cold starts, tight on SSR so Worker isolates never pile up. */
const CLIENT_READ_TIMEOUT_MS = 35_000;
const SERVER_READ_TIMEOUT_MS = 8_000;
const MAX_CLIENT_CACHE_ENTRIES = 200;

/* High-speed client-side memory cache: makes button clicks and tab switching instant (< 1ms) */
type CacheEntry = { data: any; expiry: number };
const clientMemoryCache = new Map<string, CacheEntry>();

export function clearClientApiCache() {
  clientMemoryCache.clear();
}

/* ─────────────── SERVER-SIDE SHARED READS ───────────────
   On Cloudflare Workers one isolate serves many concurrent SSR renders, and the Next.js
   fetch cache is not persistent there. Without this, N simultaneous renders make N identical
   calls to the API and each holds its render (and memory) open until the API answers.
   Here identical public GETs share one in-flight request, successful answers are reused for
   a short TTL, and failures are remembered briefly so renders fall back to their empty state
   immediately instead of each waiting out the timeout against an API that is struggling. */
type SharedRead = { ok: boolean; status: number; data: any };
type SharedEntry = { expiry: number; promise: Promise<SharedRead> };

const SERVER_SHARED_MAX_ENTRIES = 300;
const SERVER_SHARED_MAX_TTL_MS = 30_000;
const SERVER_FAILURE_TTL_MS = 5_000;
const serverSharedReads = new Map<string, SharedEntry>();

function parseBody(text: string): any {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function serverSharedGet(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  ttlMs: number
): Promise<SharedRead> {
  const now = Date.now();
  const existing = serverSharedReads.get(url);
  if (existing && now < existing.expiry) {
    const shared = await existing.promise;
    // Each render gets its own copy, so one page mutating the data cannot affect another.
    return { ...shared, data: shared.data && typeof shared.data === "object" ? structuredClone(shared.data) : shared.data };
  }

  if (serverSharedReads.size >= SERVER_SHARED_MAX_ENTRIES) {
    for (const [key, entry] of serverSharedReads) {
      if (entry.expiry <= now) serverSharedReads.delete(key);
    }
    if (serverSharedReads.size >= SERVER_SHARED_MAX_ENTRIES) {
      const oldestKey = serverSharedReads.keys().next().value;
      if (oldestKey) serverSharedReads.delete(oldestKey);
    }
  }

  const successTtl = Math.min(ttlMs, SERVER_SHARED_MAX_TTL_MS);
  // The expiry first covers the in-flight window, then becomes the real TTL once the outcome is known.
  const entry = { expiry: now + timeoutMs + successTtl } as SharedEntry;
  entry.promise = (async (): Promise<SharedRead> => {
    try {
      const res = await fetch(url, {
        ...init,
        signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : init.signal,
      });
      const data = parseBody(await res.text());
      const cacheable = res.ok || res.status === 404;
      entry.expiry = Date.now() + (cacheable ? successTtl : SERVER_FAILURE_TTL_MS);
      return { ok: res.ok, status: res.status, data };
    } catch (e: any) {
      entry.expiry = Date.now() + SERVER_FAILURE_TTL_MS;
      const isTimeout = e?.name === "TimeoutError" || e?.name === "AbortError";
      return {
        ok: false,
        status: 0,
        data: { detail: isTimeout ? "The server took too long to respond. Please try again." : "Network connection unreachable." },
      };
    }
  })();
  serverSharedReads.set(url, entry);

  const shared = await entry.promise;
  return { ...shared, data: shared.data && typeof shared.data === "object" ? structuredClone(shared.data) : shared.data };
}

export async function apiFetch<T = any>(path: string, opts: Opts = {}): Promise<T> {
  const { method = "GET", body, auth, regAuth, form, query, cache, revalidate, headers: customHeaders, idempotencyKey } = opts;

  let url = `${API_BASE}${path}`;
  if (query) {
    const qs = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.append(k, String(v));
    });
    const s = qs.toString();
    if (s) url += `?${s}`;
  }

  const isPublicGet = method === "GET" && !auth && !regAuth && cache !== "no-store";
  const ttlMs = revalidate ? revalidate * 1000 : 25_000;

  // Serve instantly from client-side memory cache if valid (< 1ms response)
  if (typeof window !== "undefined" && isPublicGet) {
    const hit = clientMemoryCache.get(url);
    if (hit && Date.now() < hit.expiry) {
      return hit.data as T;
    }
  }

  const headers: Record<string, string> = { ...(customHeaders || {}) };
  // Only set Content-Type when a JSON body is actually sent — adding it to a
  // plain GET turns it into a preflighted request for no reason.
  if (!form && body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const t = tokenStore.get();
    if (t) headers["Authorization"] = `Bearer ${t}`;
  }
  if (regAuth) {
    const t = tokenStore.getReg();
    if (t) headers["Authorization"] = `Bearer ${t}`;
  }
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  // Next.js server caching: ensure Vercel Edge CDN caches public GETs for 30s
  const effectiveRevalidate = isPublicGet ? (revalidate ?? 30) : undefined;
  const init: RequestInit & { next?: { revalidate: number } } = {
    method,
    headers,
    body: form ? form : body ? JSON.stringify(body) : undefined,
    cache: cache || (effectiveRevalidate !== undefined ? undefined : "no-store"),
  };
  if (cache) init.cache = cache;
  if (effectiveRevalidate !== undefined) init.next = { revalidate: effectiveRevalidate };
  /* A sleeping API instance must not hold a page render hostage — reads give
     up so the caller can fall back to its empty state. Writes are untouched:
     an order must never be abandoned mid-flight. */
  const isServer = typeof window === "undefined";
  const readTimeoutMs =
    method === "GET" && typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
      ? isServer
        ? SERVER_READ_TIMEOUT_MS
        : CLIENT_READ_TIMEOUT_MS
      : 0;

  /* Server renders share public reads (see serverSharedGet) and never retry: during a
     rush every extra second a render waits on the API is memory the isolate holds. */
  if (isServer && isPublicGet) {
    const shared = await serverSharedGet(url, init, readTimeoutMs, ttlMs);
    if (!shared.ok) throw new ApiError(extractDetail(shared.data, `Request failed (${shared.status})`), shared.status);
    return shared.data as T;
  }

  let res: Response | null = null;
  let lastError: any = null;
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      // A fresh timeout per attempt: a signal that already fired would abort the retry instantly.
      if (readTimeoutMs) init.signal = AbortSignal.timeout(readTimeoutMs);
      res = await fetch(url, init);
      // Retry once on transient proxy/restart 502-504 for safe reads, idempotent writes,
      // or gateway-dropped requests that never reached FastAPI.
      const isTransientGatewayStatus = res.status === 502 || res.status === 503 || res.status === 504;
      const canRetryStatus = isTransientGatewayStatus && (method === "GET" || method === "HEAD" || Boolean(idempotencyKey));
      if (canRetryStatus && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      break;
    } catch (e: any) {
      lastError = e;
      const isTimeout = e?.name === "TimeoutError" || e?.name === "AbortError";
      const canRetryErr = (method === "GET" || method === "HEAD" || Boolean(idempotencyKey)) && attempt < maxAttempts;
      if (canRetryErr) {
        await new Promise((r) => setTimeout(r, isTimeout ? 250 : 500));
        continue;
      }
      if (isTimeout) {
        throw new ApiError("The server took too long to respond. Please try again.", 0);
      }
    }
  }

  if (!res) {
    throw new ApiError(
      lastError?.message && !lastError.message.includes("Failed to fetch")
        ? lastError.message
        : "Network connection unreachable. Check your internet connection and try again.",
      0
    );
  }

  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }

  if (!res.ok) throw new ApiError(extractDetail(data, `Request failed (${res.status})`), res.status);

  // Store in client-side memory cache for repeat fast retrieval
  if (typeof window !== "undefined" && isPublicGet && data) {
    if (clientMemoryCache.size >= MAX_CLIENT_CACHE_ENTRIES) {
      const oldestKey = clientMemoryCache.keys().next().value;
      if (oldestKey) clientMemoryCache.delete(oldestKey);
    }
    clientMemoryCache.set(url, { data, expiry: Date.now() + ttlMs });
  }

  // Invalidate client memory cache on mutations so user edits show up immediately
  if (
    typeof window !== "undefined" &&
    (method === "POST" || method === "PUT" || method === "DELETE" || method === "PATCH")
  ) {
    clientMemoryCache.clear();
  }

  return data as T;
}

/* ─────────────── TYPES (from backend schemas) ─────────────── */

export type EventCategoryTier = {
  name: string;
  price: number;
  capacity?: number;
  description?: string;
};

export type EventItem = {
  _id: string;
  title: string;
  description: string;
  image_url?: string;
  card_image_url?: string;
  banner_url?: string;
  banner_image_url?: string;
  date: string;
  time?: string;
  venue: string;
  capacity?: number;
  price?: number;
  category?: string;
  categories?: EventCategoryTier[];
  registration_deadline?: string;
  event_status?: "upcoming" | "live" | "completed" | "cancelled";
  registration_enabled?: boolean;
  ticket_enabled?: boolean;
  cash_on_venue_enabled?: boolean;
  you_should_know?: string | null;
  terms_and_conditions?: string | null;
  connect_with_us?: {
    facebook?: string | null;
    instagram?: string | null;
    twitter?: string | null;
    linkedin?: string | null;
  } | null;
  registered_count?: number;
  display_order?: number;
};

export type LiveEventItem = {
  _id: string;
  title: string;
  description?: string;
  public_url?: string;
  start_time: string;
  end_time?: string;
  image_url?: string;
};

export type BannerItem = {
  _id: string;
  title: string;
  image_url: string;
  image_url_desktop?: string;
  image_url_mobile?: string;
  mobile_image_url?: string;
  description?: string;
  sponsor_name?: string;
  target_url?: string;
  display_order?: number;
  is_published?: boolean;
};

export type TestimonialItem = {
  _id: string;
  person_name: string;
  role?: string;
  profile_image?: string;
  message: string;
};

export type CourseItem = {
  _id: string;
  title: string;
  description: string;
  thumbnail?: string;
  instructor_name: string;
  instructor_info?: string;
  start_date?: string;
  end_date?: string;
  price: number;
  available_seats?: number;
  course_type?: "course" | "workshop";
  registration_status?: "OPEN" | "CLOSED" | "UPCOMING";
  can_register?: boolean;
};

export type TicketTier = {
  _id: string;
  event_id: string;
  type: string;
  category?: string;
  description?: string;
  price: number;
  total_quantity: number;
  available: number;
  sale_start?: string;
  sale_end?: string;
  is_visible?: boolean;
  display_order?: number;
};

export type ContestPromotion = {
  _id: string;
  title: string;
  description?: string;
  image_url?: string;
  target_url?: string;
  competition_id?: string;
  cta_text?: string;
  voting_start?: string;
  voting_end?: string;
};

export type FeaturedTileItem = {
  id?: string;
  title: string;
  subtitle?: string;
  action_text?: string;
  image_url?: string;
  target_url: string;
  icon_name?: string;
  display_order?: number;
};

export type HomepageStatItem = {
  label: string;
  value: number;
  suffix?: string;
  icon?: string;
};

export interface HomepageSectionItem {
  id: string;
  name: string;
  description?: string;
  category?: string;
  section_type: string;
  is_enabled: boolean;
  display_order: number;
  badge?: string;
  config?: Record<string, any>;
}

export type HomepagePayload = {
  homepage_sections?: HomepageSectionItem[];
  marquee_words?: string[];
  brand: {
    name?: string; logo?: string; favicon?: string;
    tagline?: string; title?: string; description?: string;
  };
  upcoming_events: EventItem[];
  upcoming_competitions?: any[];
  competitions_section?: { title?: string; label?: string; view_all_url?: string };
  homepage_stats?: HomepageStatItem[];
  live_stage_section?: { title?: string; label?: string };
  live_events: LiveEventItem[];
  sponsored_banners: BannerItem[];
  testimonials: TestimonialItem[];
  courses: CourseItem[];
  workshops: CourseItem[];
  contest_promotions: ContestPromotion[];
  app_promotion: Record<string, any> | null;
  contact: {
    contact_email?: string; contact_phone?: string; office_address?: string;
    social_media?: { facebook?: string; instagram?: string; twitter?: string; youtube?: string; linkedin?: string };
  } | null;
  important_links: { _id: string; title?: string; label?: string; url?: string }[];
  featured_tiles?: FeaturedTileItem[];
  gallery_section?: {
    title?: string;
    label?: string;
    description?: string;
    view_all_url?: string;
    images?: { id?: string; image_url: string; caption?: string }[];
  };
  stage_moments_section?: {
    title?: string;
    subtitle?: string;
    intro_title?: string;
    images?: { id?: string; image_url: string; caption?: string }[];
  };
  spotlight_section?: SpotlightSectionConfig;
  partners_section?: PartnersSectionConfig;
  sponsor_popup?: GrandSponsorPopupConfig;
};

export type SponsorBannerCard = {
  id: string;
  sponsor_name?: string;
  badge_text?: string;
  title?: string;
  subtitle?: string;
  banner_image_url: string;
  mobile_image_url?: string;
  cta_text?: string;
  cta_link?: string;
  is_active?: boolean;
  display_order?: number;
};

export type GrandSponsorPopupConfig = {
  is_enabled: boolean;
  sponsor_name?: string;
  badge_text?: string;
  title?: string;
  subtitle?: string;
  banner_image_url?: string;
  mobile_image_url?: string;
  cta_text?: string;
  cta_link?: string;
  show_mode?: "always" | "once_per_session" | "once_per_day" | string;
  auto_close_seconds?: number;
  auto_scroll_enabled?: boolean;
  auto_scroll_interval?: number;
  banners?: SponsorBannerCard[];
};

export type PartnerItem = {
  id?: string;
  name: string;
  logo_url: string;
  website_url?: string;
  is_active?: boolean;
};

export type PartnersSectionConfig = {
  label?: string;
  title?: string;
  partners?: PartnerItem[];
};

export type SpotlightMomentItem = {
  id?: string;
  platform?: "instagram" | "youtube" | "facebook" | "x" | "linkedin" | "general" | string;
  title: string;
  category?: string;
  tag?: string;
  image_url: string;
  post_url?: string;
};

export type SpotlightSectionConfig = {
  label?: string;
  title?: string;
  subtitle?: string;
  handle?: string;
  follow_text?: string;
  follow_url?: string;
  items?: SpotlightMomentItem[];
};

export type MyTicket = {
  ticket_ref: string;
  booking_id: string;
  booking_ref?: string;
  event_id: string;
  ticket_type: string;
  category?: string;
  holder_name: string;
  holder_names?: string[];
  holder_email: string;
  quantity?: number;
  seats?: string[];
  seat?: string;
  admitted_count?: number;
  remaining_count?: number;
  is_checked_in: boolean;
  is_fully_used?: boolean;
  status?: string;
  status_display?: string;
  can_download?: boolean;
  check_in_time?: string | null;
  issued_at: string;
  event_title?: string;
  event_date?: string;
  event_time?: string;
  event_venue?: string;
  event_cover?: string;
  event_image?: string;
  price?: number;
  unit_price?: number;
  total_price?: number;
  total_amount?: number;
  base_price?: number;
  total_booking_amount?: number;
  payment_method?: string;
  payment_status?: string;
  qr_token?: string;
};

/* ─────────────── PUBLIC (/api/v1) ─────────────── */

/* Next.js App Router marks the whole route `no-store` if any SSR fetch passes `cache: "no-store"`.
   Use short ISR revalidation during SSR while keeping client browser calls uncached (`no-store`). */
const ssrRevalidateOpts = (revalidate = 20): Pick<Opts, "cache" | "revalidate"> =>
  typeof window === "undefined" ? { revalidate } : { cache: "no-store" };

export const publicApi = {
  homepage: () => apiFetch<HomepagePayload>("/api/v1/homepage", { revalidate: 60 }),
  settings: () => apiFetch<Record<string, any>>("/api/v1/website-settings", { revalidate: 120 }),
  upcomingEvents: (p: { skip?: number; limit?: number; search?: string } = {}) =>
    apiFetch<EventItem[]>("/api/v1/events/upcoming", { query: { limit: 24, ...p }, revalidate: 60 }),
  liveEvents: () => apiFetch<LiveEventItem[]>("/api/v1/events/live", { revalidate: 30 }),
  banners: () => apiFetch<BannerItem[]>("/api/v1/banners", { revalidate: 60 }),
  testimonials: () => apiFetch<TestimonialItem[]>("/api/v1/testimonials", { revalidate: 120 }),
  courses: (p: { skip?: number; limit?: number } = {}) =>
    apiFetch<CourseItem[]>("/api/v1/courses", { query: { limit: 24, ...p }, revalidate: 60 }),
  workshops: (p: { skip?: number; limit?: number } = {}) =>
    apiFetch<CourseItem[]>("/api/v1/workshops", { query: { limit: 24, ...p }, revalidate: 60 }),
  contestPromotions: () => apiFetch<ContestPromotion[]>("/api/v1/contest-promotions", { revalidate: 60 }),
  featuredTiles: () => apiFetch<FeaturedTileItem[]>("/api/v1/featured-tiles", { revalidate: 60 }),
  stageMoments: () => apiFetch<any>("/api/v1/stage-moments", { revalidate: 60 }),
  spotlightSection: () => apiFetch<SpotlightSectionConfig>("/api/v1/spotlight-section", { revalidate: 60 }),
  partnersSection: () => apiFetch<PartnersSectionConfig>("/api/v1/partners-section", { revalidate: 60 }),
  sponsorPopup: () => apiFetch<GrandSponsorPopupConfig>("/api/v1/sponsor-popup", { revalidate: 60 }),
  appPromotion: () => apiFetch<Record<string, any>>("/api/v1/app-promotion", { revalidate: 120 }),
  contactInfo: () => apiFetch<Record<string, any>>("/api/v1/contact-info", { revalidate: 120 }),
  importantLinks: () => apiFetch<any[]>("/api/v1/important-links", { revalidate: 120 }),
  competitions: (p: { skip?: number; limit?: number; search?: string } = {}) =>
    apiFetch<any[]>("/api/activities/competitions", { query: { limit: 24, ...p }, revalidate: 60 }).then(
      (list) =>
        Array.isArray(list)
          ? [...list].sort(
              (a, b) =>
                new Date(b.created_at || b.start_date || 0).getTime() -
                new Date(a.created_at || a.start_date || 0).getTime()
            )
          : []
    ),
  competition: (id: string) =>
    apiFetch<any>(`/api/activities/competitions/${id}`, ssrRevalidateOpts(5)).catch(() =>
      apiFetch<any>(`/api/v1/competitions/${id}`, ssrRevalidateOpts(5))
    ),
  results: (id: string, category?: string) =>
    apiFetch<any>(`/api/v1/competitions/${id}/results`, {
      query: category ? { category } : undefined,
      ...ssrRevalidateOpts(5),
    }),
  contestantFeedbacks: (compId: string, submissionId: string) =>
    apiFetch<any[]>(`/api/v1/competitions/${compId}/contestants/${submissionId}/feedbacks`, { revalidate: 10 }),
  liveVoting: () =>
    apiFetch<any[]>("/api/v1/users/me/home/live-voting", { auth: true, cache: "no-store" }).catch(() =>
      apiFetch<any[]>("/api/public/users/me/home/live-voting", ssrRevalidateOpts(15)).catch(() => [])
    ),
  leaderboard: (
    id: string,
    opts?: string | { category?: string; skip?: number; limit?: number; include_categories?: boolean }
  ) => {
    const query =
      typeof opts === "string"
        ? opts
          ? { category: opts }
          : undefined
        : opts
        ? {
            ...(opts.category ? { category: opts.category } : {}),
            ...(opts.skip !== undefined ? { skip: opts.skip } : {}),
            ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
            ...(opts.include_categories !== undefined ? { include_categories: opts.include_categories } : {}),
          }
        : undefined;
    return apiFetch<{
      ranking_mode?: string;
      leaderboard?: any[];
      categories?: string[];
      category_leaderboards?: Record<string, any[]>;
      category?: string;
      is_published?: boolean;
      score_visible_for_public?: boolean;
      total?: number;
      skip?: number;
      limit?: number;
      has_more?: boolean;
    }>(`/api/v1/competitions/${id}/leaderboard`, {
      query,
      ...ssrRevalidateOpts(5),
    }).catch(() =>
      apiFetch<{
        ranking_mode?: string;
        leaderboard?: any[];
        categories?: string[];
        category_leaderboards?: Record<string, any[]>;
        category?: string;
        is_published?: boolean;
        score_visible_for_public?: boolean;
        total?: number;
        skip?: number;
        limit?: number;
        has_more?: boolean;
      }>(`/api/public/competitions/${id}/leaderboard`, {
        query,
        ...ssrRevalidateOpts(5),
      })
    );
  },
  finalParticipants: (compId: string, category?: string) =>
    apiFetch<{
      competition_id?: string;
      competition_title?: string;
      total_registered?: number;
      present_count?: number;
      category?: string;
      final_participants?: any[];
      final_present_list?: any[];
    }>(`/api/public/competitions/${compId}/final-participants`, {
      query: category ? { category } : undefined,
      ...ssrRevalidateOpts(15),
    }),
  liveStage: (compId: string) =>
    apiFetch<any>(`/api/v1/competitions/${compId}/live-stage`, ssrRevalidateOpts(10)).catch(() =>
      apiFetch<any>(`/api/public/competitions/${compId}/live-stage`, ssrRevalidateOpts(10))
    ),
  rounds: (id: string) =>
    apiFetch<{
      competition_id?: string;
      current_round?: number;
      total_rounds?: number;
      rounds?: Array<{
        round_number: number;
        name: string;
        description?: string;
        status: string;
        advancing_count?: number;
        is_final_round?: boolean;
        qualified_contestants_count?: number;
      }>;
    }>(`/api/v1/competitions/${id}/rounds`, ssrRevalidateOpts(5)).catch(() =>
      apiFetch<any>(`/api/public/competitions/${id}/rounds`, ssrRevalidateOpts(5))
    ),
  roundLeaderboard: (
    id: string,
    roundNumber: number,
    opts?: string | { category?: string; skip?: number; limit?: number; include_categories?: boolean }
  ) => {
    const query =
      typeof opts === "string"
        ? opts
          ? { category: opts }
          : undefined
        : opts
        ? {
            ...(opts.category ? { category: opts.category } : {}),
            ...(opts.skip !== undefined ? { skip: opts.skip } : {}),
            ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
            ...(opts.include_categories !== undefined ? { include_categories: opts.include_categories } : {}),
          }
        : undefined;
    return apiFetch<{
      competition_id?: string;
      round_number?: number;
      round_name?: string;
      round_status?: string;
      is_final_round?: boolean;
      advancing_count?: number;
      current_active_round?: number;
      total_rounds?: number;
      rounds?: any[];
      category?: string;
      categories?: string[];
      leaderboard?: any[];
      category_leaderboards?: Record<string, any[]>;
      total?: number;
      skip?: number;
      limit?: number;
      has_more?: boolean;
    }>(`/api/v1/competitions/${id}/rounds/${roundNumber}/leaderboard`, {
      query,
      ...ssrRevalidateOpts(5),
    }).catch(() =>
      apiFetch<any>(`/api/public/competitions/${id}/rounds/${roundNumber}/leaderboard`, {
        query,
        ...ssrRevalidateOpts(5),
      })
    );
  },
  roundContestants: (id: string, roundNumber: number, category?: string) =>
    apiFetch<{
      competition_id?: string;
      round_number?: number;
      total_contestants?: number;
      category?: string;
      contestants?: any[];
    }>(`/api/v1/competitions/${id}/rounds/${roundNumber}/contestants`, {
      query: category ? { category } : undefined,
      ...ssrRevalidateOpts(15),
    }).catch(() =>
      apiFetch<any>(`/api/public/competitions/${id}/rounds/${roundNumber}/contestants`, {
        query: category ? { category } : undefined,
        ...ssrRevalidateOpts(15),
      })
    ),
  verifyCertificate: (token: string) =>
    apiFetch<any>(`/api/public/certificates/verify/${encodeURIComponent(token)}`, { revalidate: 30 }),
  submissionsGallery: (
    id: string,
    opts?: {
      category?: string;
      search?: string;
      sort_by?: "votes" | "recent" | "name";
      round_number?: number;
      skip?: number;
      limit?: number;
      auth?: boolean;
    }
  ) =>
    apiFetch<{
      competition_id?: string;
      competition_title?: string;
      round_number?: number;
      current_round?: number;
      total_rounds?: number;
      rounds?: Array<{
        round_number: number;
        name: string;
        status: string;
        qualified_contestant_count?: number;
      }>;
      qualified_contestant_count?: number;
      submissions_published?: boolean;
      can_view_gallery?: boolean;
      audience_voting_enabled?: boolean;
      judge_scoring_enabled?: boolean;
      voting_status?: string;
      can_vote?: boolean;
      can_user_vote?: boolean;
      total_submissions?: number;
      total_votes?: number;
      submissions?: any[];
      entries?: any[];
      contestants?: any[];
      message?: string;
    }>(`/api/public/competitions/${id}/submissions`, {
      query: {
        ...(opts?.category && opts.category !== "ALL" ? { category: opts.category } : {}),
        ...(opts?.search ? { search: opts.search } : {}),
        ...(opts?.sort_by ? { sort_by: opts.sort_by } : {}),
        ...(opts?.round_number != null ? { round_number: opts.round_number } : {}),
        ...(opts?.skip !== undefined ? { skip: opts.skip } : {}),
        ...(opts?.limit !== undefined ? { limit: opts.limit } : {}),
      },
      auth: opts?.auth ?? true,
      cache: "no-store",
    }),
  winners: (id: string, opts?: { top_n?: number; category?: string }) =>
    apiFetch<{
      competition_id?: string;
      is_published?: boolean;
      ranking_mode?: string;
      category?: string;
      winners?: any[];
      total_ranked?: number;
    }>(`/api/public/competitions/${id}/winners`, {
      query: {
        ...(opts?.top_n !== undefined ? { top_n: opts.top_n } : {}),
        ...(opts?.category ? { category: opts.category } : {}),
      },
      ...ssrRevalidateOpts(30),
    }),
};

/* ─────────────── COMPETE (register / submit / vote — auth) ─────────────── */

export const competeApi = {
  myRegistration: (id: string, round_number?: number) => {
    const qs = round_number != null ? `?round_number=${encodeURIComponent(String(round_number))}` : "";
    return apiFetch<{
      is_registered: boolean;
      is_confirmed: boolean;
      status: string;
      payment_status: string;
      payment_method?: string;
      cash_payment?: boolean;
      cash_status?: string;
      registration_reference?: string;
      current_round?: number;
      current_round_name?: string;
      round_number?: number;
      total_rounds?: number;
      rounds?: any[];
      qualified_rounds?: number[];
      round_status?: string;
      is_qualified_for_current_round?: boolean;
      can_submit?: boolean;
      has_submitted?: boolean;
      submission_id?: string;
      submission_files?: Record<string, string>;
      submission_url?: string | null;
      audio_url?: string | null;
      video_url?: string | null;
      title?: string | null;
      description?: string | null;
      submitted_at?: string | null;
      updated_at?: string | null;
      registered_at?: string;
    }>(`/api/v1/competitions/${id}/my-registration${qs}`, { auth: true, cache: "no-store" });
  },
  eligibility: (id: string, category?: string, date_of_birth?: string) =>
    apiFetch<{ eligible: boolean; status: string; reason: string; calculated_age?: number; date_of_birth?: string }>(
      `/api/v1/competitions/${id}/eligibility`,
      {
        auth: true,
        cache: "no-store",
        query: {
          ...(category ? { category } : {}),
          ...(date_of_birth ? { date_of_birth } : {}),
        },
      }
    ),
  register: (
    id: string,
    rules_accepted = true,
    payment_method: "ONLINE" | "CASH" = "ONLINE",
    category?: string,
    date_of_birth?: string,
    idempotency_key?: string
  ) =>
    apiFetch<any>(`/api/v1/competitions/${id}/register`, {
      method: "POST",
      auth: true,
      query: {
        rules_accepted,
        payment_method,
        ...(category ? { category } : {}),
        ...(date_of_birth ? { date_of_birth } : {}),
      },
      body: {
        rules_accepted,
        payment_method,
        ...(category ? { category } : {}),
        ...(date_of_birth ? { date_of_birth } : {}),
      },
      idempotencyKey: idempotency_key || `comp_reg_${id}_${category || "gen"}_${Date.now()}`,
    }),
  submit: (
    id: string,
    files: File[],
    fieldNames: string[],
    meta?: { title?: string; description?: string; round_number?: number }
  ) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    fd.append("field_names", JSON.stringify(fieldNames));
    if (meta?.title?.trim()) fd.append("title", meta.title.trim());
    if (meta?.description?.trim()) fd.append("description", meta.description.trim());
    if (meta?.round_number != null) fd.append("round_number", String(meta.round_number));
    return apiFetch<any>(`/api/v1/competitions/${id}/submissions`, { method: "POST", auth: true, form: fd });
  },
  verifyPayment: (compId: string, body: {
    registration_reference: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    idempotency_key?: string;
  }) => apiFetch<any>(`/api/v1/competitions/${compId}/verify-payment`, {
    method: "POST",
    auth: true,
    body,
    idempotencyKey: body.idempotency_key || `comp_verify_${body.registration_reference}_${body.razorpay_payment_id}`,
  }),
  vote: (
    id: string,
    participant_id: string,
    source: "WEBSITE" | "MOBILE_APP" = "WEBSITE",
    opts?: { toggle?: boolean; round_number?: number }
  ) =>
    apiFetch<any>(`/api/v1/competitions/${id}/vote`, {
      method: "POST",
      auth: true,
      body: {
        participant_id,
        source,
        ...(opts?.toggle ? { toggle: true } : {}),
        ...(opts?.round_number != null ? { round_number: opts.round_number } : {}),
      },
    }),
  unvote: (id: string, participant_id: string, round_number?: number) => {
    const qs = new URLSearchParams({ participant_id });
    if (round_number != null) qs.set("round_number", String(round_number));
    return apiFetch<any>(`/api/v1/competitions/${id}/vote?${qs.toString()}`, {
      method: "DELETE",
      auth: true,
    });
  },
  myVotes: (id: string, round_number?: number) => {
    const qs = round_number != null ? `?round_number=${encodeURIComponent(String(round_number))}` : "";
    return apiFetch<{
      competition_id: string;
      round_number: number;
      voting_status: string;
      can_vote: boolean;
      can_unvote: boolean;
      voted_participant_ids: string[];
      voted_submission_ids: string[];
      voted_ids: string[];
      votes: Array<{
        participant_id: string | null;
        submission_id: string | null;
        is_paid_pack: boolean;
        voting_power: number;
        round_number: number;
        can_unvote: boolean;
      }>;
    }>(`/api/v1/competitions/${id}/my-votes${qs}`, { auth: true, cache: "no-store" });
  },
  results: (id: string) =>
    apiFetch<any>(`/api/v1/competitions/${id}/results`, { cache: "no-store" }),
  feedbacks: (compId: string, submissionId: string) =>
    apiFetch<any[]>(`/api/v1/competitions/${compId}/contestants/${submissionId}/feedbacks`, { cache: "no-store" }),
  socketUrl: (compId: string) => {
    const wsProto = API_BASE.startsWith("https") ? "wss" : "ws";
    const host = API_BASE.replace(/^https?:\/\//, "");
    return `${wsProto}://${host}/ws/competitions/${compId}/public`;
  },
};

/* ─────────────── SHOP (merchandise) ─────────────── */

export const shopApi = {
  products: (p: { skip?: number; limit?: number; search?: string; category?: string } = {}) =>
    apiFetch<any>("/api/merchandise/products", { query: { limit: 24, ...p }, revalidate: 60 }).then(
      (d) => (Array.isArray(d) ? d : d?.products || []) as any[]
    ),
  product: (id: string) =>
    apiFetch<any>(`/api/merchandise/products/${id}`, { revalidate: 60 }).then((d) => d?.product ?? d),
  categories: () => apiFetch<any[]>("/api/merchandise/categories", { revalidate: 120 }),
  createOrder: (payload: { items: { product_id: string; variant_id?: string; quantity: number }[]; shipping_address: Record<string, string> }) =>
    apiFetch<any>("/api/merchandise/orders", { method: "POST", auth: true, body: payload }),
  verifyPayment: (body: {
    order_number: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => apiFetch<any>("/api/merchandise/orders/verify-payment", { method: "POST", auth: true, body }),
  myOrders: (p: { skip?: number; limit?: number } = {}) =>
    apiFetch<any>("/api/merchandise/orders", { auth: true, cache: "no-store", query: p }),
  orderDetail: (orderId: string) =>
    apiFetch<any>(`/api/merchandise/orders/${orderId}`, { auth: true, cache: "no-store" }),
  orderTracking: (orderId: string) =>
    apiFetch<any>(`/api/merchandise/orders/${orderId}/tracking`, { auth: true, cache: "no-store" }),
  cancelOrder: (orderId: string, reason: string) =>
    apiFetch<any>(`/api/merchandise/orders/${orderId}/cancel`, { method: "POST", auth: true, body: { reason } }),
};

/* ─────────────── VIP PASSES ─────────────── */

export const vipApi = {
  forEvent: (eventId: string) => apiFetch<any[]>(`/api/events/${eventId}/vip-passes`, { cache: "no-store" }),
  book: (eventId: string, configId: string, quantity = 1, holder_names?: string[]) =>
    apiFetch<any>(`/api/events/${eventId}/vip-passes/${configId}/book`, { method: "POST", auth: true, body: { quantity, holder_names } }),
  verifyPayment: (body: {
    booking_reference: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => apiFetch<any>("/api/vip/verify-payment", { method: "POST", body, auth: true }),
  myBookings: (p: { skip?: number; limit?: number } = {}) =>
    apiFetch<any>("/api/users/me/vip-bookings", { auth: true, cache: "no-store", query: p }),
  myPasses: (p: { skip?: number; limit?: number } = {}) =>
    apiFetch<any>("/api/users/me/vip-passes", { auth: true, cache: "no-store", query: p }),
  passQr: (passId: string) =>
    apiFetch<any>(`/api/users/me/vip-passes/${passId}/qr`, { auth: true, cache: "no-store" }),
};

/* ─────────────── ACTIVITIES (events + ticket tiers) ─────────────── */

export const activitiesApi = {
  events: (p: { skip?: number; limit?: number; search?: string } = {}) =>
    apiFetch<EventItem[]>("/api/activities/events", { query: p, ...ssrRevalidateOpts(20) }),
  eventById: (id: string) =>
    apiFetch<EventItem>(`/api/activities/events/${id}`, ssrRevalidateOpts(20)),
  tickets: (event_id: string, p: { skip?: number; limit?: number } = {}) =>
    apiFetch<TicketTier[]>("/api/activities/tickets", {
      query: { event_id, limit: p.limit ?? 20, skip: p.skip ?? 0 },
      ...ssrRevalidateOpts(15),
    }),
  eventBookedSeats: (eventId: string, holdToken?: string) =>
    apiFetch<{ event_id: string; booked_seats: string[]; count: number }>(
      `/api/activities/events/${eventId}/booked-seats`,
      { query: holdToken ? { hold_token: holdToken } : undefined, cache: "no-store" }
    ),
  holdSeats: (eventId: string, data: { seats: string[]; hold_token?: string; user_email?: string }) =>
    apiFetch<{ success: boolean; hold_token: string; held_seats: string[]; expires_in: number; expires_at: string }>(
      `/api/activities/events/${eventId}/hold-seats`,
      { method: "POST", body: data }
    ),
  releaseSeats: (eventId: string, data: { hold_token: string; seats?: string[] }) =>
    apiFetch<{ success: boolean; released_count: number }>(
      `/api/activities/events/${eventId}/release-seats`,
      { method: "POST", body: data }
    ),
  competitions: (p: { skip?: number; limit?: number; search?: string } = {}) =>
    apiFetch<any[]>("/api/activities/competitions", { query: p, ...ssrRevalidateOpts(20) }),
  merchandise: (p: { skip?: number; limit?: number; search?: string } = {}) =>
    apiFetch<any[]>("/api/activities/merchandise", { query: p, ...ssrRevalidateOpts(30) }),
};

/* ─────────────── PASSKEY (fingerprint / Face ID sign-in) ─────────────── */

export type PasskeyCredential = {
  id: string;
  label: string;
  created_at: string;
  last_used_at: string;
};

/** Same login payload the password login returns, so routing after either is identical. */
export type PasskeyLoginResult = {
  access_token: string;
  token_type: string;
  user_email?: string;
  role?: string;
  registration_complete?: boolean;
  is_profile_completed?: boolean;
  profile_completed?: boolean;
  requires_profile_completion?: boolean;
  prompt_profile_form?: boolean;
  first_time_login?: boolean;
  missing_fields?: string[];
  next_step?: string;
  redirect_url?: string;
  user?: any;
};

const pk = "/api/auth/passkey";

export const passkeyApi = {
  registerOptions: () => apiFetch<any>(`${pk}/register/options`, { method: "POST", auth: true }),

  registerVerify: (response: any, label?: string) =>
    apiFetch<{ message: string; credential_id: string; label: string }>(
      `${pk}/register/verify`,
      { method: "POST", body: { response, label }, auth: true }
    ),

  loginOptions: () =>
    apiFetch<{ challenge_id: string; options: any }>(`${pk}/login/options`, {
      method: "POST",
      body: {},
    }),

  loginVerify: (body: { challenge_id: string; response: any }) =>
    apiFetch<PasskeyLoginResult>(`${pk}/login/verify`, { method: "POST", body }),

  listCredentials: () =>
    apiFetch<{ credentials: PasskeyCredential[]; count: number }>(`${pk}/credentials`, {
      auth: true,
      cache: "no-store",
    }),

  deleteCredential: (id: string) =>
    apiFetch<{ message: string }>(`${pk}/credentials/${encodeURIComponent(id)}`, {
      method: "DELETE",
      auth: true,
    }),
};

/* ─────────────── AUTH ─────────────── */

export const authApi = {
  registerStep1: (email: string, referral_code?: string) =>
    apiFetch<any>("/api/auth/register/step1", { method: "POST", body: { email, referral_code } }),

  registerStep2: (email: string, otp: string) =>
    apiFetch<any>("/api/auth/register/step2", { method: "POST", body: { email, otp } }),

  registerStep3: (form: FormData) =>
    apiFetch<any>("/api/auth/register/step3", { method: "POST", form, regAuth: true }),

  login: (email: string, password: string) =>
    apiFetch<{
      access_token: string;
      token_type: string;
      user_email?: string;
      role?: string;
      registration_complete?: boolean;
      is_profile_completed?: boolean;
      profile_completed?: boolean;
      requires_profile_completion?: boolean;
      prompt_profile_form?: boolean;
      first_time_login?: boolean;
      missing_fields?: string[];
      next_step?: string;
      redirect_url?: string;
      user?: any;
    }>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    }),

  googleLogin: (id_token: string, referral_code?: string) =>
    apiFetch<{
      access_token: string;
      token_type: string;
      user_email?: string;
      role?: string;
      registration_complete?: boolean;
      is_profile_completed?: boolean;
      profile_completed?: boolean;
      requires_profile_completion?: boolean;
      prompt_profile_form?: boolean;
      first_time_login?: boolean;
      missing_fields?: string[];
      next_step?: string;
      redirect_url?: string;
      user?: any;
    }>("/api/auth/google-login", {
      method: "POST",
      body: { id_token, referral_code },
    }),

  me: () => apiFetch<any>("/api/auth/me", { auth: true, cache: "no-store" }),

  status: () => apiFetch<any>("/api/auth/status", { auth: true, cache: "no-store" }),

  completeProfile: (form: FormData) =>
    apiFetch<any>("/api/auth/complete-profile", { method: "POST", form, auth: true }),

  completeProfileJson: (body: any) =>
    apiFetch<any>("/api/auth/complete-profile-json", { method: "POST", body, auth: true }),

  /* ── User Password Reset (Forgot Password) ── */
  forgotPasswordRequest: (email: string) =>
    apiFetch<{ message: string; email: string; expires_in_minutes: number }>(
      "/api/auth/forgot-password/request",
      { method: "POST", body: { email } }
    ),

  forgotPasswordVerifyOtp: (email: string, otp: string) =>
    apiFetch<{
      message: string;
      email: string;
      reset_token: string;
      token_type: string;
      expires_in_minutes: number;
    }>("/api/auth/forgot-password/verify-otp", { method: "POST", body: { email, otp } }),

  forgotPasswordReset: (reset_token: string, new_password: string, confirm_password: string) =>
    apiFetch<{ message: string; email: string; success: boolean; redirect_url: string }>(
      "/api/auth/forgot-password/reset-password",
      { method: "POST", body: { reset_token, new_password, confirm_password } }
    ),

  forgotPasswordConfirm: (email: string, otp: string, new_password: string, confirm_password: string) =>
    apiFetch<{ message: string; email: string; success: boolean; redirect_url: string }>(
      "/api/auth/forgot-password/confirm",
      { method: "POST", body: { email, otp, new_password, confirm_password } }
    ),
};

/* ─────────────── PROFILE ─────────────── */

export const profileApi = {
  get: () => apiFetch<any>("/api/profile/me", { auth: true, cache: "no-store" }),
  update: (form: FormData) => apiFetch<any>("/api/profile/me", { method: "PUT", form, auth: true }),
  dashboard: () => apiFetch<any>("/api/profile/dashboard", { auth: true, cache: "no-store" }),
};

/* ─────────────── REWARDS & COINS ─────────────── */

export const rewardsApi = {
  coins: () => apiFetch<{ total_coins: number; total_earned_coins?: number; total_redeemed_coins?: number; history: any[] }>("/api/rewards/coins", { auth: true, cache: "no-store" }),
  wallet: () => apiFetch<any>("/api/rewards/wallet", { auth: true, cache: "no-store" }),
  referralProfile: () => apiFetch<any>("/api/rewards/referral-profile", { auth: true, cache: "no-store" }),
  transactions: (p: { limit?: number; skip?: number } = {}) =>
    apiFetch<any>("/api/rewards/transactions", { auth: true, cache: "no-store", query: { limit: 50, ...p } }),
  /** Un-expired coin lots, so the wallet can warn before coins lapse. */
  lots: () => apiFetch<any>("/api/rewards/lots", { auth: true, cache: "no-store" }),
  /** Public referral code check and preview for registration landing */
  validateReferral: (code: string) =>
    apiFetch<{
      valid: boolean;
      referral_code?: string;
      inviter_name?: string;
      inviter_full_name?: string;
      inviter_photo?: string | null;
      welcome_coins?: number;
      referrer_coins?: number;
      welcome_coins_value_inr?: number;
      coin_value_rate?: number;
      message?: string;
      reason?: string;
    }>("/api/rewards/referral/validate", { query: { code } }),
  calculateDiscount: (body: { item_id: string; item_type: "course" | "workshop"; coins_to_use?: number }) =>
    apiFetch<any>("/api/rewards/calculate-discount", { method: "POST", auth: true, body }),
  reserveDiscount: (body: { item_id: string; item_type: "course" | "workshop"; coins_to_reserve: number; order_reference: string }) =>
    apiFetch<any>("/api/rewards/reserve-discount", { method: "POST", auth: true, body }),
};

/* ─────────────── NOTIFICATIONS ─────────────── */

export type NotificationItem = {
  id: string;
  notification_type: string;
  title: string;
  message: string;
  action_url?: string | null;
  priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
  resource_type?: string | null;
  resource_id?: string | null;
  metadata?: Record<string, any> | null;
};

export type NotificationPrefs = {
  in_app_enabled?: boolean;
  email_enabled?: boolean;
  push_enabled?: boolean;
  web_push_enabled?: boolean;
  sound_enabled?: boolean;
  event_reminders?: boolean;
  voting_reminders?: boolean;
  leaderboard_updates?: boolean;
  competition_results?: boolean;
};

export const notificationsApi = {
  list: (p: { is_read?: boolean; notification_type?: string; page?: number; page_size?: number } = {}) =>
    apiFetch<{ items: NotificationItem[]; total: number; unread_count: number; page: number; page_size: number; has_next: boolean }>(
      "/api/notifications", { auth: true, cache: "no-store", query: { page: 1, page_size: 20, ...p } }
    ),
  unreadCount: () => apiFetch<{ unread_count: number }>("/api/notifications/unread-count", { auth: true, cache: "no-store" }),
  markRead: (id: string) => apiFetch<any>(`/api/notifications/${id}/read`, { method: "PATCH", auth: true }),
  markUnread: (id: string) => apiFetch<any>(`/api/notifications/${id}/unread`, { method: "PATCH", auth: true }),
  markAllRead: () => apiFetch<any>("/api/notifications/read-all", { method: "PATCH", auth: true }),
  preferences: () => apiFetch<NotificationPrefs>("/api/notifications/preferences", { auth: true, cache: "no-store" }),
  updatePreferences: (body: NotificationPrefs) =>
    apiFetch<NotificationPrefs>("/api/notifications/preferences", { method: "PATCH", auth: true, body }),
  /** Live stream; the backend reads the JWT off the query string. */
  socketUrl: (token: string) =>
    `${API_BASE.replace(/^http/, "ws")}/api/notifications/ws?token=${encodeURIComponent(token)}`,
};

/* ─────────────── CERTIFICATES & BADGES ─────────────── */

export const certificatesApi = {
  myCertificates: (p: { activity_id?: string; cert_type?: string; limit?: number; skip?: number } = {}) =>
    apiFetch<{ total: number; certificates: any[] }>("/api/users/me/certificates", { auth: true, query: p, cache: "no-store" }),
  myBadges: () => apiFetch<{ total: number; badges: any[] }>("/api/users/me/badges", { auth: true, cache: "no-store" }),
  downloadPdf: async (certId: string) => {
    const res = await fetch(`${API_BASE}/api/users/me/certificates/${certId}/download`, {
      headers: { Authorization: `Bearer ${tokenStore.get() || ""}` },
    });
    if (!res.ok) throw new Error("Could not download certificate");
    return res.blob();
  },
};

/* ─────────────── BOOKINGS + TICKETS ─────────────── */

export const bookingsApi = {
  create: (body: {
    event_id: string;
    ticket_id?: string;
    category?: string;
    quantity: number;
    holder_names?: string[];
    seats?: string[];
    payment_method?: string;
    idempotency_key?: string;
  }) => {
    const idemKey = body.idempotency_key || `bkg_${body.event_id}_${body.category || 'all'}_${Date.now()}`;
    return apiFetch<any>("/api/bookings/", {
      method: "POST",
      body,
      auth: true,
      idempotencyKey: idemKey
    });
  },
  my: () => apiFetch<any[]>("/api/bookings/my", { auth: true, cache: "no-store" }),
  cancel: (booking_id: string) =>
    apiFetch<any>(`/api/bookings/${booking_id}/cancel`, { method: "POST", auth: true }),
  cancelPending: (booking_id: string) =>
    apiFetch<any>(`/api/bookings/${booking_id}/cancel-pending`, { method: "POST", auth: true }),
  myTickets: () => apiFetch<MyTicket[]>("/api/bookings/my-tickets", { auth: true, cache: "no-store" }),
  ticketQr: (ticket_ref: string) =>
    apiFetch<any>(`/api/bookings/tickets/${ticket_ref}/qr`, { auth: true, cache: "no-store" }),
  sendTicketEmail: (ticket_ref: string) =>
    apiFetch<{ success: boolean; message: string; email: string; ticket_ref: string }>(
      `/api/bookings/tickets/${ticket_ref}/send-email`,
      { method: "POST", auth: true }
    ),
};

/* ─────────────── PAYMENTS (Razorpay) ─────────────── */

export const paymentsApi = {
  createOrder: (booking_id: string) =>
    apiFetch<any>(`/api/payments/create-order/${booking_id}`, { method: "POST", auth: true }),
  verifyRazorpay: (body: {
    booking_id: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    idempotency_key?: string;
  }) => {
    const idemKey = body.idempotency_key || `rzp_${body.razorpay_order_id}_${body.razorpay_payment_id}`;
    return apiFetch<any>("/api/payments/verify-razorpay", {
      method: "POST",
      body,
      auth: true,
      idempotencyKey: idemKey
    });
  },
  verifyMock: (booking_id: string) =>
    apiFetch<any>(`/api/payments/verify-mock/${booking_id}`, { method: "POST", auth: true }),
};

/* ─────────────── REGISTRATIONS (free events / courses) ─────────────── */

export const registrationsApi = {
  create: (body: any, idempotency_key?: string) => {
    const idemKey = idempotency_key || `reg_act_${body?.activity_id}_${Date.now()}`;
    return apiFetch<any>("/api/registrations/", {
      method: "POST",
      body,
      auth: true,
      idempotencyKey: idemKey
    });
  },
  remove: (id: string) => apiFetch<any>(`/api/registrations/${id}`, { method: "DELETE", auth: true }),
  verifyPayment: (body: any, idempotency_key?: string) => {
    const idemKey = idempotency_key || `reg_pay_${body?.order_reference}_${body?.razorpay_payment_id}`;
    return apiFetch<any>("/api/registrations/verify-payment", {
      method: "POST",
      body,
      auth: true,
      idempotencyKey: idemKey
    });
  },
};

/* ─────────────── WALLET & REWARDS ─────────────── */

export const walletApi = {
  wallet: () => apiFetch<any>("/api/rewards/wallet", { auth: true, cache: "no-store" }),
  coins: () => apiFetch<any>("/api/rewards/coins", { auth: true, cache: "no-store" }),
  calculateDiscount: (body: { item_id: string; item_type: string; coins_to_use?: number }) =>
    apiFetch<any>("/api/rewards/calculate-discount", { method: "POST", auth: true, body }),
  transactions: (p: { limit?: number; skip?: number } = {}) =>
    apiFetch<any>("/api/rewards/transactions", { query: p, auth: true, cache: "no-store" }),
  referralProfile: () => apiFetch<any>("/api/rewards/referral-profile", { auth: true, cache: "no-store" }),
};

/* ─────────────── AADHAAR IDENTITY KYC ─────────────── */

export type KycStatus = {
  email?: string;
  user_email?: string;
  status?: "NOT_SUBMITTED" | "PENDING" | "VERIFIED" | "REJECTED" | string;
  kyc_status?: "NOT_VERIFIED" | "VERIFIED" | "PENDING" | "REJECTED" | string;
  aadhaar_masked?: string | null;
  source?: string;
  verification_source?: string;
  verification_id?: string | null;
  doc_uri?: string | null;
  verified_at?: string | null;
  is_verified?: boolean;
  verified?: boolean;
  verified_name?: string | null;
  verified_dob?: string | null;
  verified_address?: string | null;
  message?: string;
};

export const kycApi = {
  status: () => apiFetch<KycStatus>("/api/kyc/status", { auth: true }),
  verifyDocument: (form: FormData) =>
    apiFetch<{
      message: string;
      kyc_status: string;
      aadhaar_masked?: string;
      source?: string;
    }>("/api/kyc/verify-document", { method: "POST", form, auth: true }),
};

/* ─────────────── JUDGE AUTH (Password & OTP) ─────────────── */

export const judgeAuthApi = {
  /** Step 1: Send OTP to judge's registered email */
  loginStep1: (email: string) =>
    apiFetch<{ message: string }>("/api/judge/auth/login/step1", { method: "POST", body: { email } }),

  /** Step 2: Verify OTP and receive access token (returns has_password status) */
  loginStep2: (email: string, otp: string) =>
    apiFetch<{ access_token: string; token_type: string; user_email: string; role: string; has_password?: boolean }>(
      "/api/judge/auth/login/step2", { method: "POST", body: { email, otp } }
    ),

  /** Direct Login with Email and Permanent Password */
  loginPassword: (email: string, password: string) =>
    apiFetch<{ access_token: string; token_type: string; user_email: string; role: string; has_password: boolean }>(
      "/api/judge/auth/login/password", { method: "POST", body: { email, password } }
    ),

  /** Set permanent password for Judge after first OTP login */
  setPassword: (password: string, confirm_password?: string) =>
    apiFetch<{ message: string; has_password: boolean }>("/api/judge/auth/set-password", {
      method: "POST",
      body: { password, confirm_password: confirm_password ?? password },
      auth: true,
    }),

  /** Change existing password */
  changePassword: (current_password: string, new_password: string, confirm_password?: string) =>
    apiFetch<{ message: string }>("/api/judge/auth/change-password", {
      method: "POST",
      body: { current_password, new_password, confirm_password: confirm_password ?? new_password },
      auth: true,
    }),
};

/* ─────────────── VOLUNTEER AUTH (Password & OTP) ─────────────── */

export const volunteerAuthApi = {
  /** Step 1: Send OTP to volunteer's registered email */
  loginStep1: (email: string) =>
    apiFetch<{ message: string }>("/api/volunteer/auth/login/step1", { method: "POST", body: { email } }),

  /** Step 2: Verify OTP and receive access token (returns has_password status) */
  loginStep2: (email: string, otp: string) =>
    apiFetch<{ access_token: string; token_type: string; user_email: string; role: string; has_password?: boolean }>(
      "/api/volunteer/auth/login/step2", { method: "POST", body: { email, otp } }
    ),

  /** Direct Login with Email and Permanent Password */
  loginPassword: (email: string, password: string) =>
    apiFetch<{ access_token: string; token_type: string; user_email: string; role: string; has_password: boolean }>(
      "/api/volunteer/auth/login/password", { method: "POST", body: { email, password } }
    ),

  /** Set permanent password for Volunteer after first OTP login */
  setPassword: (password: string, confirm_password?: string) =>
    apiFetch<{ message: string; has_password: boolean }>("/api/volunteer/auth/set-password", {
      method: "POST",
      body: { password, confirm_password: confirm_password ?? password },
      auth: true,
    }),

  /** Change existing password */
  changePassword: (current_password: string, new_password: string, confirm_password?: string) =>
    apiFetch<{ message: string }>("/api/volunteer/auth/change-password", {
      method: "POST",
      body: { current_password, new_password, confirm_password: confirm_password ?? new_password },
      auth: true,
    }),
};

/* ─────────────── JUDGE COMPETITIONS & SCORING ─────────────── */

export interface JudgingCriterion {
  name: string;
  max_score: number;
  weight?: number;
  description?: string;
}

export interface JudgeCompetition {
  _id: string;
  title: string;
  category: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  start_time?: string;
  time?: string;
  registration_start_date?: string;
  registration_deadline?: string;
  judge_scoring_enabled?: boolean;
  judging_status?: string;
  judging_criteria?: JudgingCriterion[];
  banner_url?: string;
}

export interface JudgeContestant {
  _id: string;
  competition_id: string;
  user_email: string;
  user_name?: string;
  full_name?: string;
  profile_photo?: string;
  avatar?: string;
  title?: string;
  submission_url?: string;
  media_url?: string;
  description?: string;
  status: string;
  submitted_at?: string;
  files?: Record<string, string>;
  parsed_files?: Array<{ label: string; url: string }>;
  registration_reference?: string;
  registration_number?: string;
  reg_no?: string;
  user_phone?: string;
  category?: string;
  is_present?: boolean;
  attendance_status?: string;
  attended_at?: string;
  attended_by?: string;
  rank?: number | null;
  is_scored?: boolean;
  has_scored?: boolean;
  is_locked?: boolean;
  is_current_performer?: boolean;
  on_stage?: boolean;
  stage_order?: number;
  total_score?: number;
  my_score?: number;
  my_scores?: Record<string, number>;
  scores?: Record<string, number>;
  my_comments?: string;
  comments?: string;
  scored_at?: string;
}

export interface JudgeScoreboardResponse {
  competition_id: string;
  competition_title: string;
  total_contestants: number;
  scored_count: number;
  pending_count: number;
  criteria: Array<{ name: string; max_score: number; weight?: number; description?: string }>;
  podium: {
    first: JudgeContestant | null;
    second: JudgeContestant | null;
    third: JudgeContestant | null;
  };
  standings: JudgeContestant[];
}

export const judgeCompetitionsApi = {
  /** List assigned competitions for current judge */
  listAssigned: () =>
    apiFetch<JudgeCompetition[]>("/api/judge/", { auth: true }),

  /** List competition multi-round knockout stages */
  rounds: (compId: string) =>
    apiFetch<{
      competition_id?: string;
      competition_title?: string;
      current_round?: number;
      total_rounds?: number;
      rounds?: Array<{
        round_number: number;
        name: string;
        description?: string;
        status: string;
        advancing_count?: number;
        is_final_round?: boolean;
        qualified_contestants_count?: number;
      }>;
    }>(`/api/judge/${compId}/rounds`, { auth: true, cache: "no-store" }),

  /** List round-specific leaderboard and standings for judge worksheet */
  roundLeaderboard: (compId: string, roundNumber: number) =>
    apiFetch<any>(`/api/judge/${compId}/rounds/${roundNumber}/leaderboard`, { auth: true, cache: "no-store" }),

  /** List scorable contestants/submissions for a competition (round-aware) */
  listContestants: (compId: string, p: { category?: string; only_present?: boolean; round_number?: number } = {}) =>
    apiFetch<JudgeContestant[]>(`/api/judge/${compId}/contestants`, { auth: true, query: p }),

  /** List only confirmed present participants from the final present list */
  listFinalContestants: (compId: string, category?: string) =>
    apiFetch<JudgeContestant[]>(`/api/judge/${compId}/final-contestants`, { auth: true, query: category ? { category } : undefined }),

  /** Verify live session PIN to unlock scoring */
  verifyPin: (compId: string, pin: string) =>
    apiFetch<{ message: string }>(`/api/judge/${compId}/verify-pin`, {
      method: "POST",
      body: { pin },
      auth: true,
    }),

  /** Auto-save partial draft score */
  saveDraft: (compId: string, subId: string, scores: Record<string, number>, comments?: string, round_number?: number) =>
    apiFetch<{ message: string }>(`/api/judge/${compId}/contestants/${subId}/draft`, {
      method: "POST",
      body: { scores, comments, ...(round_number ? { round_number } : {}) },
      auth: true,
    }),

  /** Retrieve saved draft score */
  getDraft: (compId: string, subId: string) =>
    apiFetch<{ scores?: Record<string, number>; comments?: string }>(
      `/api/judge/${compId}/contestants/${subId}/draft`,
      { auth: true }
    ),

  /** Declare Conflict of Interest (COI) and skip contestant */
  skipContestant: (compId: string, subId: string, reason: string) =>
    apiFetch<{ message: string }>(`/api/judge/${compId}/contestants/${subId}/skip`, {
      method: "POST",
      body: { reason },
      auth: true,
    }),

  /** Final score submission (round-aware) */
  submitScore: (subId: string, scores: Record<string, number>, comments?: string, round_number?: number) =>
    apiFetch<{ message: string; total_score?: number; is_locked?: boolean }>(`/api/judge/submissions/${subId}/scores`, {
      method: "POST",
      body: { scores, comments, ...(round_number ? { round_number } : {}) },
      auth: true,
    }),

  /** Real-time active stage performer card */
  currentPerformer: (compId: string) =>
    apiFetch<any>(`/api/judge/${compId}/current-performer`, { auth: true, cache: "no-store" }),

  /** 1-click live stage performance score submission */
  scoreStagePerformer: (compId: string, scores: Record<string, number>, comments?: string) =>
    apiFetch<any>(`/api/judge/${compId}/live-stage/score`, {
      method: "POST",
      body: { scores, comments },
      auth: true,
    }),
};

/* ─────────────── VOLUNTEER GATE CHECK-IN & SCANNER ─────────────── */

export interface TicketScanVerifyResult {
  is_valid: boolean;
  event_id?: string;
  is_cash?: boolean;
  is_cash_pending?: boolean;
  cash_status?: string;
  cash_collect_done?: boolean;
  cash_collected_display?: string;
  checked_in_by?: string;
  checked_in_by_name?: string;
  ticket: {
    ticket_ref: string;
    holder_name: string;
    holder_names?: string[];
    holder_email: string;
    user_phone?: string;
    ticket_type?: string;
    category?: string;
    quantity: number;
    seats?: string[];
    seat?: string;
    admitted_count: number;
    remaining_count: number;
    is_checked_in: boolean;
    is_fully_used: boolean;
    status: string;
    check_in_time: string | null;
    payment_method?: string;
    payment_status?: string;
    is_cash?: boolean;
    is_cash_pending?: boolean;
    cash_status?: string;
    cash_collected?: boolean;
    cash_collect_done?: boolean;
    cash_collected_display?: string;
    cash_collected_by?: string;
    cash_collected_by_name?: string;
    cash_collected_at?: string;
    checked_in_by?: string;
    checked_in_by_name?: string;
    checked_in_by_role?: string;
    total_amount?: number;
    unit_price?: number;
  };
  event_title?: string;
  event_date?: string;
  event_time?: string;
  event_venue?: string;
  event_cover?: string;
  booking_reference?: string;
  booking_status: string;
}

export interface VolunteerShiftStats {
  volunteer_email?: string;
  event_id?: string;
  total_tickets_scanned: number;
  total_checkins: number;
  online_checkins_count: number;
  cash_collected_count: number;
  total_cash_collected: number;
}

export const volunteerScannerApi = {
  /** Fetch events assigned to this volunteer (or all active events if admin) */
  getAssignedEvents: () =>
    apiFetch<any[]>("/api/volunteer/tickets/assigned-events", {
      auth: true,
      cache: "no-store",
    }),

  /** Fetch live shift statistics for current volunteer */
  getStats: (event_id?: string) =>
    apiFetch<VolunteerShiftStats>(
      event_id ? `/api/volunteer/tickets/stats?event_id=${encodeURIComponent(event_id)}` : "/api/volunteer/tickets/stats",
      {
        auth: true,
        cache: "no-store",
      }
    ),

  /** Scan or enter QR token to verify ticket validity */
  verifyTicket: (qr_token: string, event_id?: string) =>
    apiFetch<TicketScanVerifyResult>("/api/volunteer/tickets/verify", {
      method: "POST",
      body: { qr_token, event_id: event_id || undefined },
      auth: true,
    }),

  /** Atomically mark attendees on this ticket as checked in, with cash collection handling */
  checkInTicket: (
    qr_token: string,
    admit_count?: number,
    event_id?: string,
    collect_cash?: boolean
  ) =>
    apiFetch<{
      success?: boolean;
      message: string;
      ticket_ref: string;
      admitted_now: number;
      total_admitted: number;
      total_quantity: number;
      remaining: number;
      is_fully_used: boolean;
      checked_in_by?: string;
      checked_in_by_name?: string;
      cash_status?: string;
      cash_collect_done?: boolean;
      cash_collected_display?: string;
      cash_amount?: number;
      payment_status?: string;
    }>("/api/volunteer/tickets/check-in", {
      method: "POST",
      body: {
        qr_token,
        admit_count,
        event_id: event_id || undefined,
        collect_cash: collect_cash ?? undefined,
      },
      auth: true,
    }),

  /** Fetch recent check-ins */
  getHistory: (limit: number = 20, event_id?: string) =>
    apiFetch<any[]>(
      `/api/volunteer/tickets/checkin-history?limit=${limit}${event_id ? `&event_id=${encodeURIComponent(event_id)}` : ""}`,
      {
        auth: true,
        cache: "no-store",
      }
    ),
};

/* ─────────────── EXTRAS ─────────────── */

export const extrasApi = {
  notifications: () => apiFetch<any>("/api/notifications/", { auth: true, cache: "no-store" }),
  rewards: () => apiFetch<any>("/api/rewards/", { auth: true, cache: "no-store" }),
  myCertificates: () => apiFetch<any>("/api/users/me/certificates", { auth: true, cache: "no-store" }),
  publicCompetitions: () => apiFetch<any[]>("/api/v1/competitions", { cache: "no-store" }),
};

/** Safe fetch — returns fallback instead of throwing (for optional homepage sections). */
export async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try { return await p; } catch { return fallback; }
}
