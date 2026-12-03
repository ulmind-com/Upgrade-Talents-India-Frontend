import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BookingFlow from "@/components/events/BookingFlow";
import { getEventById, getRelatedEvents } from "@/lib/events";
import { buildEventJsonLd, cleanImageUrl, safeText, SITE_URL } from "@/lib/seo";

export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const ev = await getEventById(id);
  const title = ev ? `${ev.title} — Dance Event & Tickets` : "Event Tickets";
  const description =
    safeText(ev?.description, 155) ||
    "Book verified passes and arena seats for Upgrade Talents India dance events across Guwahati, Bokajan, Assam, Kolkata, West Bengal & pan-India.";
  const img = cleanImageUrl(ev?.banner_image_url || ev?.banner_url || ev?.card_image_url || ev?.image_url);

  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/events/${id}` },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/events/${id}`,
      ...(img ? { images: [{ url: img }] } : {}),
    },
  };
}

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Both lookups start together instead of one after the other.
  const [ev, related] = await Promise.all([getEventById(id), getRelatedEvents(id)]);
  if (!ev) notFound();

  const eventSchema = buildEventJsonLd(ev, id);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(eventSchema) }}
      />
      <BookingFlow event={ev} related={related} />
    </>
  );
}
