import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/events/PageHero";
import CompetitionsListing from "@/components/events/CompetitionsListing";
import { publicApi, safe } from "@/lib/api";
import { CIRCUIT_GUIDES } from "@/lib/seo";

export const metadata: Metadata = {
  title: "UTI Competitions 2026 — Best Dance Competition in Assam, Bokajan & India",
  description:
    "Explore and register for active 2026 & December 2026 dance competitions including Nrityashastra (নৃত্যশাস্ত্র) in Bokajan, Guwahati, Assam, Kolkata, West Bengal & all India. Verified judging & cash prizes.",
  alternates: { canonical: "/competitions" },
  openGraph: {
    title: "UTI Dance Competitions 2026 — Assam, Bokajan, Guwahati & Kolkata",
    description:
      "Join Nrityashastra 2026 (নৃত্যশাস্ত্র) & official dance competitions across Bokajan, Guwahati, Assam, Kolkata, West Bengal & pan-India.",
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

      <section aria-label="Regional competition circuits" className="container-x pb-16">
        <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <h2 className="font-display text-xl sm:text-2xl font-bold">
            2026 Regional Dance Competitions Across Assam, West Bengal &amp; India
          </h2>
          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[var(--fg-muted)]">
            Explore dedicated competition pages for <strong className="text-[var(--fg)]">Bokajan (Assam)</strong>, <strong className="text-[var(--fg)]">Guwahati</strong>, <strong className="text-[var(--fg)]">Assam</strong>, <strong className="text-[var(--fg)]">Kolkata &amp; West Bengal</strong>, and pan-India 2026 UTI championships:
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {CIRCUIT_GUIDES.map((c) => (
              <Link
                key={c.slug}
                href={`/dance-competition/${c.slug}`}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-[var(--fg)] transition-colors hover:border-[var(--accent)]"
              >
                Competition in {c.cityLabel} (2026)
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
