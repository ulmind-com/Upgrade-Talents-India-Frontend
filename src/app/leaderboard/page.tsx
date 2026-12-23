import type { Metadata } from "next";
import { Suspense } from "react";
import PageHero from "@/components/events/PageHero";
import LeaderboardView from "@/components/events/LeaderboardView";
import { publicApi, safe } from "@/lib/api";

export const metadata: Metadata = {
  title: "Live Leaderboard & Certified Results",
  description:
    "Track live dance competition rankings, official judge scores, and audience votes for Nrityashastra and Upgrade Talents India events.",
  alternates: { canonical: "/leaderboard" },
};
export const dynamic = "force-dynamic";
export const revalidate = 0;

type Props = {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function LeaderboardPage({ searchParams }: Props) {
  const resolvedParams = searchParams ? await searchParams : {};
  const requestedCompId =
    (typeof resolvedParams?.competition === "string"
      ? resolvedParams.competition
      : typeof resolvedParams?.comp_id === "string"
      ? resolvedParams.comp_id
      : typeof resolvedParams?.id === "string"
      ? resolvedParams.id
      : "") || "";

  const comps = await safe(publicApi.competitions({ limit: 50 }), []);

  // Find if requested competition is already in the fetched list
  let targetComp = requestedCompId
    ? comps.find((c: any) => (c._id || c.id) === requestedCompId)
    : null;

  // If requested competition is not in the list (e.g. older/custom id), fetch directly
  if (!targetComp && requestedCompId) {
    const single = await safe(publicApi.competition(requestedCompId), null);
    if (single && (single._id || single.id)) {
      comps.unshift(single);
      targetComp = single;
    }
  }

  const selectedComp = targetComp || comps?.[0];
  const selectedId = selectedComp?._id || selectedComp?.id || requestedCompId || "";
  const [freshComp, initialRounds] = selectedId
    ? await Promise.all([
        safe(publicApi.competition(selectedId), null),
        safe(publicApi.rounds(selectedId), null),
      ])
    : [null, null];
  const mergedSelectedComp =
    freshComp && (freshComp._id || freshComp.id)
      ? { ...selectedComp, ...freshComp }
      : selectedComp;
  const enrichedComps =
    freshComp && selectedId
      ? comps.map((c: any) => ((c._id || c.id) === selectedId ? { ...c, ...freshComp } : c))
      : comps;
  const hasMultiRounds = Boolean(initialRounds && Array.isArray(initialRounds.rounds) && initialRounds.rounds.length > 1);
  const initialRoundNumber = initialRounds?.current_round ?? 1;
  const initial: any = selectedId
    ? await safe(
        hasMultiRounds
          ? publicApi.roundLeaderboard(selectedId, initialRoundNumber, {
              skip: 0,
              limit: 30,
              include_categories: false,
            })
          : publicApi.leaderboard(selectedId, {
              skip: 0,
              limit: 30,
              include_categories: false,
            }),
        { leaderboard: [] }
      )
    : { leaderboard: [] };
  const initialIsScorePublic =
    typeof initial?.score_visible_for_public === "boolean"
      ? initial.score_visible_for_public
      : typeof initial?.is_published === "boolean"
      ? initial.is_published
      : Boolean(
          mergedSelectedComp?.score_visible_for_public ??
            mergedSelectedComp?.results_published ??
            false
        );

  return (
    <>
      <PageHero
        title="Leaderboard"
        subtitle="Every vote, every score — ranked in real time."
        seed={3}
        compact
      />
      <Suspense fallback={<div className="container-x py-24 text-center text-sm text-[var(--fg-subtle)]">Loading competition standings…</div>}>
        <LeaderboardView
          competitions={enrichedComps || []}
          initialCompId={selectedId}
          initialRows={initialIsScorePublic ? initial?.leaderboard || [] : []}
          initialCategories={initial?.categories}
          initialCategoryLeaderboards={initialIsScorePublic ? initial?.category_leaderboards : {}}
          initialIsScorePublic={initialIsScorePublic}
          initialRounds={initialRounds}
          initialRoundNumber={hasMultiRounds ? initialRoundNumber : null}
          initialTotal={typeof initial?.total === "number" ? initial.total : undefined}
          initialHasMore={Boolean(initial?.has_more)}
        />
      </Suspense>
    </>
  );
}
