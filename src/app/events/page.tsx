import type { Metadata } from "next";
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
  const [events, banners, settings] = await Promise.all([
    safe(publicApi.upcomingEvents({ limit: 100 }), []),
    safe(publicApi.banners(), []),
    safe(publicApi.settings(), {} as Record<string, any>),
  ]);

  return (
    <>
      <PageHero
        title="Events"
        subtitle={settings?.tagline || "Your Event, Our Platform"}
        image={events[0]?.image_url}
        seed={2}
        compact
        titleClassName="text-[clamp(1.9rem,4.8vw,3.6rem)]"
      />
      <EventsExplorer initial={events} banners={banners} />
    </>
  );
}
