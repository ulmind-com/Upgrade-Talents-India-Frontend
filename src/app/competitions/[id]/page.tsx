import type { Metadata } from "next";
import CompetitionHero from "@/components/events/CompetitionHero";
import CompetitionDetail from "@/components/events/CompetitionDetail";
import { publicApi, safe } from "@/lib/api";
import { getCompetition } from "@/lib/server-competition";
import { buildCompetitionJsonLd, SITE_URL } from "@/lib/seo";

export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const comp = await getCompetition(id);

  const title = comp?.title || comp?.name || "Official Talent Competition";
  const descRaw = comp?.description || "Join the official talent competition on Upgrade Talents India! Register now, showcase your talent on stage, and win exciting prizes.";
  const description = descRaw
    .replace(/[━─—_\-=*#✨🏆💎💰🔥\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);

  const siteUrl = SITE_URL;
  const pageUrl = `${siteUrl.replace(/\/$/, "")}/competitions/${id}`;
  
  // Prefer dedicated social share image, then mobile banner/poster, then card/cover image
  const rawImage =
    comp?.share_image_url ||
    comp?.banner_image_url ||
    comp?.card_image_url ||
    comp?.image_url;

  let imageUrl = rawImage;
  if (!imageUrl) {
    imageUrl = `${siteUrl.replace(/\/$/, "")}/assets/og-poster-fallback.jpg`;
  } else if (imageUrl.startsWith("/")) {
    imageUrl = `${siteUrl.replace(/\/$/, "")}${imageUrl}`;
  }

  const seoTitle = title.toLowerCase().includes("nrityashastra")
    ? `${title} 2026 (নৃত্যশাস্ত্র) — Best Dance Competition in Bokajan, Guwahati & Assam`
    : `${title} 2026 — Dance Competition & Registration`;

  const enrichedDescription =
    description ||
    `Register online for ${title} by Upgrade Talents India (UTI) — dance competition in Bokajan, Guwahati, Assam, Kolkata & across India.`;

  return {
    title: seoTitle,
    description: enrichedDescription,
    keywords: [
      title,
      `${title} 2026`,
      `${title} Bokajan Assam`,
      "competition in Bokajan Assam",
      "competition in Assam 2026",
      "December 2026 dance competition",
      "UTI competition",
      "Upgrade Talents India",
    ],
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title: `${seoTitle} | Upgrade Talents India (UTI)`,
      description: enrichedDescription,
      url: pageUrl,
      siteName: "Upgrade Talents India",
      locale: "en_IN",
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: title,
          type: "image/jpeg",
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — Upgrade Talents India`,
      description,
      images: [imageUrl],
      creator: "@UpgradeTalents",
    },
  };
}

export default async function CompetitionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Both calls start together: the leaderboard never waits on the competition.
  const [compRaw, lb] = await Promise.all([
    getCompetition(id),
    safe(publicApi.leaderboard(id), { leaderboard: [] }),
  ]);
  const comp = compRaw || { _id: id, title: "Competition" };
  const compSchema = buildCompetitionJsonLd(comp, id);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(compSchema) }}
      />
      <CompetitionHero comp={comp} />
      <CompetitionDetail comp={comp} initialLeaderboard={lb?.leaderboard || []} />
    </>
  );
}
