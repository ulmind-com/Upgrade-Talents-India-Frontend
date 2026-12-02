import type { Metadata } from "next";
import PageHero from "@/components/events/PageHero";
import CompetitionResults from "@/components/events/CompetitionResults";
import { publicApi, safe } from "@/lib/api";
import { getCompetition } from "@/lib/server-competition";

export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const comp = await getCompetition(id);
  return {
    title: `${comp?.title || comp?.name || "Competition"} — Official Results`,
    description: `Official leaderboard and final rankings for ${comp?.title || "Competition"}.`,
  };
}

export default async function CompetitionResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [compRaw, snapshot] = await Promise.all([
    getCompetition(id),
    safe(publicApi.results(id), null),
  ]);
  const comp = compRaw || { _id: id, title: "Competition" };

  return (
    <>
      <PageHero
        title={`${comp.title || comp.name || "Competition"} — Official Results`}
        subtitle="Certified rankings, scores and judge reviews."
        image={comp.image_url}
        seed={7}
        compact
      />
      <CompetitionResults compId={id} comp={comp} initialSnapshot={snapshot} />
    </>
  );
}
