import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/events/PageHero";
import EventsExplorer from "@/components/events/EventsExplorer";
import { publicApi, safe } from "@/lib/api";

export const metadata: Metadata = {
  title: "Live Dance Events & Stage Tickets",
  description:
    "Browse and book tickets for upcoming dance events, stage battles and showcases across Guwahati, Assam, Kolkata, West Bengal and India.",
  alternates: { canonical: "/events" },
  openGraph: {
    title: "Events & Tickets | Upgrade Talents India",
    description: "Book verified stage passes and arena tickets across India.",
  },
};

export const revalidate = 15;

export default async function EventsPage() {
  const [events, competitions, banners, settings] = await Promise.all([
    safe(publicApi.upcomingEvents({ limit: 100 }), []),
    safe(publicApi.competitions({ limit: 12 }), []),
    safe(publicApi.banners(), []),
    safe(publicApi.settings(), {} as Record<string, any>),
  ]);

  return (
    <>
      <PageHero
        title="Events"
        subtitle={settings?.tagline || "Your Event, Our Platform"}
        image={events[0]?.image_url || competitions[0]?.card_image_url || competitions[0]?.image_url}
        seed={2}
        compact
        titleClassName="text-[clamp(1.9rem,4.8vw,3.6rem)]"
      />
      <EventsExplorer initial={events} banners={banners} fallbackCompetitions={competitions} />

      <section aria-label="About Upgrade Talents India Live Events" className="container-x pb-20">
        <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
            Live Stages &amp; Digital Passes
          </p>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold">
            Live Dance Showcases, Battles &amp; Arena Ticketing Across India
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--fg-muted)]">
            Upgrade Talents India (UTI) powers live auditorium finales, regional dance showcases, and curated spectator passes across <strong className="text-[var(--fg)]">Guwahati</strong>, <strong className="text-[var(--fg)]">Bokajan</strong>, <strong className="text-[var(--fg)]">Assam</strong>, <strong className="text-[var(--fg)]">Kolkata</strong>, <strong className="text-[var(--fg)]">West Bengal</strong>, and pan-India circuits. Spectators and dancers receive instant QR-verified entry tickets, VIP seating options, and live stage schedules.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/competitions"
              className="rounded-full px-5 py-2.5 text-xs font-bold text-[var(--on-accent)]"
              style={{ background: "var(--grad-brand)" }}
            >
              Explore Active Competitions
            </Link>
            <Link
              href="/workshops"
              className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-5 py-2.5 text-xs font-semibold text-[var(--fg)] hover:border-[var(--accent)]"
            >
              Browse Dance Workshops
            </Link>
            <Link
              href="/leaderboard"
              className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-5 py-2.5 text-xs font-semibold text-[var(--fg)] hover:border-[var(--accent)]"
            >
              View Live Leaderboard
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
