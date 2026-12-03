import type { Metadata } from "next";
import PageHero from "@/components/events/PageHero";
import CompetitionsListing from "@/components/events/CompetitionsListing";
import { publicApi, safe } from "@/lib/api";

export const metadata: Metadata = {
  title: "Dance Competitions in India — Register Online",
  description:
    "Explore and register for active dance competitions including Nrityashastra across Guwahati, Bokajan, Assam, Kolkata, West Bengal & all India. Verified judging & cash prizes.",
  alternates: { canonical: "/competitions" },
  openGraph: {
    title: "Dance Competitions | Upgrade Talents India",
    description:
      "Join Nrityashastra & official dance competitions across Guwahati, Bokajan, Assam, Kolkata, West Bengal & pan-India.",
  },
};
export const revalidate = 15;

export default async function CompetitionsPage() {
  const items = await safe(publicApi.competitions({ limit: 200 }), []);
  return (
    <>
      <PageHero
        title="Competitions"
        subtitle="Register, perform, submit — and climb the leaderboard."
        image={items?.[0]?.image_url}
        seed={6}
        compact
        titleClassName="text-[clamp(1.9rem,4.8vw,3.6rem)]"
      />
      <CompetitionsListing items={items || []} />
    </>
  );
}
