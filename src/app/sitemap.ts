import type { MetadataRoute } from "next";
import { activitiesApi, publicApi, safe } from "@/lib/api";
import { cleanImageUrl, CIRCUIT_GUIDES, SITE_URL } from "@/lib/seo";

export const revalidate = 1800;

function toValidDate(val?: string | null): Date {
  if (!val) return new Date();
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "hourly", priority: 1.0 },
    { url: `${SITE_URL}/competitions`, lastModified: now, changeFrequency: "hourly", priority: 0.95 },
    { url: `${SITE_URL}/events`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/leaderboard`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/about`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${SITE_URL}/courses`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/workshops`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/vip`, lastModified: now, changeFrequency: "weekly", priority: 0.75 },
    { url: `${SITE_URL}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.75 },
    { url: `${SITE_URL}/gallery`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/privacy-policy`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/terms-and-conditions`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
    ...CIRCUIT_GUIDES.map((c) => ({
      url: `${SITE_URL}/dance-competition/${c.slug}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.93,
      images: [`${SITE_URL}/images/uti-dance-stage-cover.jpg`],
    })),
  ];

  const [competitions, events, courses, workshops, merch] = await Promise.all([
    safe(publicApi.competitions({ limit: 250 }), [] as any[]),
    safe(publicApi.upcomingEvents({ limit: 250 }), [] as any[]),
    safe(publicApi.courses({ limit: 200 }), [] as any[]),
    safe(publicApi.workshops({ limit: 200 }), [] as any[]),
    safe(activitiesApi.merchandise({ limit: 200 }), [] as any[]),
  ]);

  const dynamicRoutes: MetadataRoute.Sitemap = [];

  for (const comp of Array.isArray(competitions) ? competitions : []) {
    const id = comp?._id || comp?.id;
    if (!id) continue;
    const img = cleanImageUrl(comp?.share_image_url || comp?.banner_image_url || comp?.card_image_url || comp?.image_url);
    const mod = toValidDate(comp?.updated_at || comp?.created_at || comp?.start_date);
    dynamicRoutes.push({
      url: `${SITE_URL}/competitions/${id}`,
      lastModified: mod,
      changeFrequency: "hourly",
      priority: 0.95,
      ...(img ? { images: [img] } : {}),
    });
    dynamicRoutes.push({
      url: `${SITE_URL}/competitions/${id}/results`,
      lastModified: mod,
      changeFrequency: "daily",
      priority: 0.8,
    });
  }

  for (const ev of Array.isArray(events) ? events : []) {
    const id = ev?._id || ev?.id;
    if (!id) continue;
    const img = cleanImageUrl(ev?.banner_image_url || ev?.banner_url || ev?.card_image_url || ev?.image_url);
    const mod = toValidDate(ev?.updated_at || ev?.created_at || ev?.date);
    dynamicRoutes.push({
      url: `${SITE_URL}/events/${id}`,
      lastModified: mod,
      changeFrequency: "daily",
      priority: 0.88,
      ...(img ? { images: [img] } : {}),
    });
  }

  for (const item of Array.isArray(courses) ? courses : []) {
    const id = item?._id || item?.id;
    if (!id) continue;
    const img = cleanImageUrl(item?.image_url);
    dynamicRoutes.push({
      url: `${SITE_URL}/courses/${id}`,
      lastModified: toValidDate(item?.updated_at || item?.created_at),
      changeFrequency: "weekly",
      priority: 0.72,
      ...(img ? { images: [img] } : {}),
    });
  }

  for (const item of Array.isArray(workshops) ? workshops : []) {
    const id = item?._id || item?.id;
    if (!id) continue;
    const img = cleanImageUrl(item?.image_url);
    dynamicRoutes.push({
      url: `${SITE_URL}/workshops/${id}`,
      lastModified: toValidDate(item?.updated_at || item?.created_at),
      changeFrequency: "weekly",
      priority: 0.72,
      ...(img ? { images: [img] } : {}),
    });
  }

  for (const item of Array.isArray(merch) ? merch : []) {
    const id = item?._id || item?.id;
    if (!id) continue;
    const img = cleanImageUrl(item?.image_url);
    dynamicRoutes.push({
      url: `${SITE_URL}/shop/${id}`,
      lastModified: toValidDate(item?.updated_at || item?.created_at),
      changeFrequency: "weekly",
      priority: 0.65,
      ...(img ? { images: [img] } : {}),
    });
  }

  return [...staticRoutes, ...dynamicRoutes];
}
