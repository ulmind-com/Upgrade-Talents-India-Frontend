import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, MapPin, Sparkles, Trophy, ArrowRight, CheckCircle2 } from "lucide-react";
import { publicApi, safe } from "@/lib/api";
import { cleanImageUrl, CIRCUIT_GUIDES, getCircuitBySlug, safeText, SITE_NAME, SITE_URL } from "@/lib/seo";
import { formatEventDate, formatINR, imageFor } from "@/lib/utils";

export const revalidate = 60;

export function generateStaticParams() {
  return CIRCUIT_GUIDES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const circuit = getCircuitBySlug(slug);
  if (!circuit) return { title: "Dance Competition" };

  const pageUrl = `${SITE_URL}/dance-competition/${circuit.slug}`;
  return {
    title: { absolute: `${circuit.metaTitle} | ${SITE_NAME}` },
    description: circuit.metaDescription,
    alternates: { canonical: pageUrl },
    openGraph: {
      title: `${circuit.metaTitle} | ${SITE_NAME}`,
      description: circuit.metaDescription,
      url: pageUrl,
      siteName: SITE_NAME,
      locale: "en_IN",
      type: "website",
      images: [{ url: `${SITE_URL}/images/uti-dance-stage-cover.jpg`, width: 1280, height: 720, alt: circuit.h1 }],
    },
  };
}

export default async function RegionalDanceCompetitionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const circuit = getCircuitBySlug(slug);
  if (!circuit) notFound();

  const competitions = await safe(publicApi.competitions({ limit: 50 }), [] as any[]);
  const activeComps = Array.isArray(competitions) ? competitions.slice(0, 12) : [];

  const pageUrl = `${SITE_URL}/dance-competition/${circuit.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Competitions", item: `${SITE_URL}/competitions` },
          { "@type": "ListItem", position: 3, name: circuit.cityLabel, item: pageUrl },
        ],
      },
      {
        "@type": "WebPage",
        "@id": pageUrl,
        url: pageUrl,
        name: circuit.h1,
        description: circuit.metaDescription,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#organization` },
      },
      ...(activeComps.length > 0
        ? [
            {
              "@type": "ItemList",
              name: `Active Dance Competitions in ${circuit.cityLabel} (2026)`,
              itemListElement: activeComps.slice(0, 8).map((c: any, idx: number) => {
                const cid = c?._id || c?.id;
                const url = cid ? `${SITE_URL}/competitions/${cid}` : `${SITE_URL}/competitions`;
                const img = cleanImageUrl(c?.card_image_url || c?.image_url) || `${SITE_URL}/images/uti-dance-stage-cover.jpg`;
                return {
                  "@type": "ListItem",
                  position: idx + 1,
                  url,
                  item: {
                    "@type": ["DanceEvent", "Event"],
                    name: c?.title || c?.name || "Dance Competition",
                    description: safeText(c?.description, 220) || circuit.metaDescription,
                    url,
                    image: [img],
                    ...(c?.start_date ? { startDate: c.start_date } : {}),
                    location: {
                      "@type": "Place",
                      name: c?.venue || circuit.cityLabel,
                      address: {
                        "@type": "PostalAddress",
                        addressLocality: circuit.cityLabel,
                        addressCountry: "IN",
                      },
                    },
                    organizer: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
                  },
                };
              }),
            },
          ]
        : []),
      {
        "@type": "FAQPage",
        mainEntity: circuit.faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className="relative overflow-hidden border-b border-[var(--border)] bg-black/95 pt-28 pb-14 sm:pb-20">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-30"
          style={{ background: "radial-gradient(circle at 20% 20%, rgba(249,115,22,0.35), transparent 55%)" }}
        />
        <div className="container-x">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <MapPin className="size-3.5" />
            <span>{circuit.regionLabel}</span>
          </div>

          <h1 className="mt-4 max-w-4xl font-display text-[clamp(2rem,5vw,3.6rem)] font-extrabold leading-[1.08] tracking-tight text-white">
            {circuit.h1}
          </h1>

          <p className="mt-4 max-w-3xl text-sm sm:text-base leading-relaxed text-neutral-300">
            {circuit.intro}
          </p>

          <div className="mt-6 grid gap-2.5 sm:grid-cols-2 max-w-3xl">
            {circuit.highlights.map((item) => (
              <div
                key={item}
                className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-neutral-200"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/competitions"
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-lg"
              style={{ background: "linear-gradient(135deg, #ff7a18 0%, #ff3d3d 55%, #e11d48 100%)" }}
            >
              <Sparkles className="size-4" /> Explore All Competitions
            </Link>
            <Link
              href="/leaderboard"
              className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/50 px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-white/10"
            >
              <Trophy className="size-4 text-amber-400" /> Live Leaderboard
            </Link>
          </div>
        </div>
      </section>

      <section className="container-x py-14 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
              2026 Live Competitions
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold">
              Active Competitions &amp; Registration ({circuit.cityLabel})
            </h2>
          </div>
          <Link href="/competitions" className="text-xs font-bold text-[var(--accent)] hover:underline">
            View full directory →
          </Link>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {activeComps.map((comp: any, idx: number) => {
            const cid = comp?._id || comp?.id;
            const cTitle = comp?.title || comp?.name || "Dance Competition";
            const img = comp?.card_image_url || comp?.banner_image_url || comp?.image_url;
            const fee = Number(comp?.participation_fee ?? comp?.fee ?? 0);
            return (
              <Link
                key={cid || idx}
                href={cid ? `/competitions/${cid}` : "/competitions"}
                className="group flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] transition-all hover:border-[var(--accent)]"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--surface-2)]">
                  <img
                    src={imageFor(img, idx)}
                    alt={`${cTitle} — Dance Competition in ${circuit.cityLabel}`}
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                    <span>{comp?.category || "Dance Competition"}</span>
                    <span>{fee > 0 ? formatINR(fee) : "Open Entry"}</span>
                  </div>
                  <h3 className="mt-1.5 font-display text-xl font-bold">{cTitle}</h3>
                  <p className="mt-1.5 line-clamp-2 text-xs text-[var(--fg-muted)]">
                    {safeText(comp?.description, 130) || `Register now for ${cTitle} on Upgrade Talents India.`}
                  </p>
                  {comp?.start_date && (
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--fg-subtle)]">
                      <Calendar className="size-3.5" />
                      <span>{formatEventDate(comp.start_date)}</span>
                    </div>
                  )}
                  <div className="mt-auto pt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--accent)]">
                    <span>Register Now</span>
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Regional FAQs + Other Stage Circuits */}
        <div className="mt-16 grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold">
              FAQs — Competition in {circuit.cityLabel}
            </h2>
            <div className="mt-4 space-y-3">
              {circuit.faqs.map((faq) => (
                <div key={faq.q} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <h3 className="text-sm font-bold text-[var(--fg)]">{faq.q}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--fg-muted)]">{faq.a}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold">
              Explore Other UTI Dance Circuits Across India
            </h2>
            <p className="mt-2 text-xs text-[var(--fg-muted)]">
              Browse regional dance stages, December 2026 showcases, and registration pages powered by Upgrade Talents India (UTI):
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {CIRCUIT_GUIDES.map((item) => (
                <Link
                  key={item.slug}
                  href={`/dance-competition/${item.slug}`}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                    item.slug === circuit.slug
                      ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--fg)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-[var(--accent)] hover:text-[var(--fg)]"
                  }`}
                >
                  Dance Competition in {item.cityLabel}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
