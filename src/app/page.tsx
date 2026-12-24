import type { Metadata } from "next";
import Link from "next/link";
import Hero from "@/components/home/Hero";
import BannerSlider from "@/components/home/BannerSlider";
import GrandSponsorPopup from "@/components/home/GrandSponsorPopup";
import { ScrollCue, QuadTiles, FeaturedShow, PhotoStrip } from "@/components/home/Theater";
import {
  AppPromo, ContestBand, LearnGrid, LiveNow, Marquee,
  Sponsors, Stats, Testimonials, UpcomingCompetitions, UpcomingEvents,
} from "@/components/home/Sections";
import GalleryReveal from "@/components/home/GalleryReveal";
import ScrollMorphShowcase from "@/components/home/ScrollMorphShowcase";
import StudioShowcase from "@/components/home/StudioShowcase";
import ExploreSnowRow from "@/components/home/ExploreSnowRow";
import CustomSectionRenderer from "@/components/home/CustomSectionRenderer";
import { publicApi, safe, type HomepagePayload, type HomepageSectionItem } from "@/lib/api";
import { buildHomepageSeoGraph, CIRCUIT_GUIDES, HOMEPAGE_FAQS, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    absolute: "Upgrade Talents India (UTI) — Best Dance Competition in Assam, Bokajan, Guwahati & India 2026",
  },
  description:
    "Official Upgrade Talents India (UTI) platform. Register for Nrityashastra 2026 (নৃত্যশাস্ত্র) & best dance competitions in Bokajan Assam, Guwahati, Kolkata, West Bengal & India (December 2026) — verified judges, cash prizes & live leaderboard.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Upgrade Talents India (UTI) — Best Dance Competition in Assam, Bokajan & India 2026",
    description:
      "Register for Nrityashastra 2026 (নৃত্যশাস্ত্র) & live December 2026 dance competitions across Bokajan, Guwahati, Assam, Kolkata, West Bengal & all India.",
    url: SITE_URL,
    images: [{ url: `${SITE_URL}/images/uti-dance-stage-cover.jpg`, width: 1280, height: 720 }],
  },
};

export const revalidate = 60;

const DEFAULT_FALLBACK_SECTIONS: HomepageSectionItem[] = [
  { id: "sponsor_popup", name: "Grand Platinum Sponsor Pop-up", section_type: "builtin", is_enabled: true, display_order: 1 },
  { id: "hero_banner", name: "Hero Sponsor Banner Slider", section_type: "builtin", is_enabled: true, display_order: 2 },
  { id: "hero", name: "Interactive Hero Showcase", section_type: "builtin", is_enabled: true, display_order: 3 },
  { id: "scroll_cue", name: "Scroll Indicator Cue", section_type: "builtin", is_enabled: true, display_order: 4 },
  { id: "quad_tiles", name: "Featured 4 Action Tiles", section_type: "builtin", is_enabled: true, display_order: 5 },
  { id: "featured_show", name: "Featured Show Stage", section_type: "builtin", is_enabled: true, display_order: 6 },
  { id: "marquee", name: "Marquee Running Ticker", section_type: "builtin", is_enabled: true, display_order: 7 },
  { id: "gallery", name: "Gallery Reveal Section", section_type: "builtin", is_enabled: true, display_order: 8 },
  { id: "upcoming_competitions", name: "Upcoming Competitions", section_type: "builtin", is_enabled: true, display_order: 9 },
  { id: "studio_showcase", name: "3D Studio Cylinder Showcase", section_type: "builtin", is_enabled: true, display_order: 10 },
  { id: "stats", name: "Live Statistics Counter", section_type: "builtin", is_enabled: true, display_order: 11 },
  { id: "live_now", name: "Live Stage Streaming", section_type: "builtin", is_enabled: true, display_order: 12 },
  { id: "contest_band", name: "Contest Promotion Banner", section_type: "builtin", is_enabled: true, display_order: 13 },
  { id: "courses", name: "Masterclasses & Courses", section_type: "builtin", is_enabled: true, display_order: 14 },
  { id: "workshops", name: "Intensive Dance Workshops", section_type: "builtin", is_enabled: true, display_order: 15 },
  { id: "testimonials", name: "Dancer & Artist Testimonials", section_type: "builtin", is_enabled: true, display_order: 16 },
  { id: "stage_moments", name: "Stage Moments (3D Ring)", section_type: "builtin", is_enabled: true, display_order: 17 },
  { id: "spotlight", name: "Spotlight Posts & Social Strip", section_type: "builtin", is_enabled: true, display_order: 18 },
  { id: "sponsors", name: "Partners & Sponsors Wall", section_type: "builtin", is_enabled: true, display_order: 19 },
  { id: "app_promo", name: "Mobile App Promotion", section_type: "builtin", is_enabled: true, display_order: 20 },
];

const EMPTY: HomepagePayload = {
  brand: {},
  upcoming_events: [],
  upcoming_competitions: [],
  competitions_section: {
    title: "Upcoming Competitions",
    label: "What's next",
    view_all_url: "/competitions",
  },
  homepage_stats: [
    { label: "Live events", value: 12, suffix: "+", icon: "calendar" },
    { label: "Dancers on stage", value: 25000, suffix: "+", icon: "users" },
    { label: "Masterclasses", value: 40, suffix: "+", icon: "graduation" },
    { label: "Cities covered", value: 28, suffix: "", icon: "trophy" },
  ],
  live_stage_section: {
    title: "Live Stage",
    label: "Streaming right now",
  },
  live_events: [],
  sponsored_banners: [],
  testimonials: [],
  courses: [],
  workshops: [],
  contest_promotions: [],
  app_promotion: null,
  contact: null,
  important_links: [],
  featured_tiles: [],
};

export default async function HomePage() {
  const data = await safe(publicApi.homepage(), EMPTY);

  // Retrieve sections configuration from backend or fallback to defaults
  const rawSections: HomepageSectionItem[] =
    Array.isArray(data.homepage_sections) && data.homepage_sections.length > 0
      ? data.homepage_sections
      : DEFAULT_FALLBACK_SECTIONS;

  // Filter ONLY enabled sections and sort by display_order
  const activeSections = rawSections
    .filter((sec) => sec.is_enabled !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

  const homeSchema = buildHomepageSeoGraph(data.upcoming_competitions, data.upcoming_events);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeSchema) }}
      />
      {activeSections.map((sec) => {
        // Built-in Core Sections
        switch (sec.id) {
          case "sponsor_popup":
            return <GrandSponsorPopup key={sec.id} popup={data.sponsor_popup} />;

          case "hero_banner":
            return <BannerSlider key={sec.id} banners={data.sponsored_banners} isHero={true} />;

          case "hero":
            return (
              <Hero
                key={sec.id}
                events={data.upcoming_events}
                competitions={data.upcoming_competitions}
                brandTitle={data.brand?.title}
                brandTagline={data.brand?.tagline}
                brandBody={data.brand?.description}
              />
            );

          case "scroll_cue":
            return <ScrollCue key={sec.id} />;

          case "quad_tiles":
            return (
              <div key={sec.id}>
                <ExploreSnowRow />
                <QuadTiles events={data.upcoming_events} tiles={data.featured_tiles} />
              </div>
            );

          case "featured_show":
            return (
              <FeaturedShow
                key={sec.id}
                events={data.upcoming_events}
                competitions={data.upcoming_competitions}
                liveEvents={data.live_events}
              />
            );

          case "marquee":
            return (
              <Marquee
                key={sec.id}
                words={sec.config?.words || data.marquee_words || ["JOIN THE MOVEMENT", "BOOK YOUR STAGE", "DANCE LOUDER"]}
              />
            );

          case "gallery":
            return (
              <GalleryReveal
                key={sec.id}
                events={data.upcoming_events}
                gallerySection={data.gallery_section}
              />
            );

          case "upcoming_competitions":
            return (
              <UpcomingCompetitions
                key={sec.id}
                competitions={data.upcoming_competitions}
                events={data.upcoming_events}
                sectionConfig={{
                  ...data.competitions_section,
                  ...sec.config,
                }}
              />
            );

          case "studio_showcase":
            return <StudioShowcase key={sec.id} events={data.upcoming_events} />;

          case "stats":
            return (
              <Stats
                key={sec.id}
                eventCount={data.upcoming_events.length}
                courseCount={data.courses.length + data.workshops.length}
                stats={data.homepage_stats}
              />
            );

          case "live_now":
            return (
              <LiveNow
                key={sec.id}
                items={data.live_events}
                sectionConfig={{
                  ...data.live_stage_section,
                  ...sec.config,
                }}
              />
            );

          case "contest_band":
            return (
              <ContestBand
                key={sec.id}
                items={data.contest_promotions}
                competitions={data.upcoming_competitions}
              />
            );

          case "courses":
            return (
              <LearnGrid
                key={sec.id}
                title={sec.config?.title || "Masterclasses"}
                label={sec.config?.label || "Courses"}
                items={data.courses}
                href={sec.config?.view_all_url || "/courses"}
              />
            );

          case "workshops":
            return (
              <LearnGrid
                key={sec.id}
                title={sec.config?.title || "Workshops"}
                label={sec.config?.label || "Workshops"}
                items={data.workshops}
                href={sec.config?.view_all_url || "/workshops"}
              />
            );

          case "testimonials":
            return <Testimonials key={sec.id} items={data.testimonials} />;

          case "stage_moments":
            return (
              <ScrollMorphShowcase
                key={sec.id}
                images={data.stage_moments_section?.images?.map((i) => i.image_url).filter(Boolean)}
                title={data.stage_moments_section?.title}
                subtitle={data.stage_moments_section?.subtitle}
                introTitle={data.stage_moments_section?.intro_title}
              />
            );

          case "spotlight":
            return (
              <PhotoStrip
                key={sec.id}
                events={data.upcoming_events}
                banners={data.sponsored_banners}
                spotlightSection={data.spotlight_section}
              />
            );

          case "sponsors":
            return (
              <Sponsors
                key={sec.id}
                items={data.sponsored_banners}
                partnersSection={data.partners_section}
              />
            );

          case "app_promo":
            return <AppPromo key={sec.id} promo={data.app_promotion} />;

          default:
            // Custom Section types (custom_banner, custom_cards, custom_split_media, custom_cta, custom_rich_text, custom_video_embed)
            if (sec.section_type && sec.section_type !== "builtin") {
              return <CustomSectionRenderer key={sec.id} section={sec} />;
            }
            return null;
        }
      })}

      {/* ── Pan-India Dance Circuits & Helpful Quick FAQs (Clean Editorial SEO Section) ── */}
      <section aria-label="Dance competitions across India and FAQs" className="border-t border-[var(--border)] bg-[var(--surface)]/45 py-14 md:py-18">
        <div className="container-x grid gap-10 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
              Pan-India &amp; Regional Stages
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Best Dance Competitions in Bokajan, Guwahati, Assam, Kolkata &amp; India (2026)
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--fg-muted)]">
              <strong className="text-[var(--fg)]">Upgrade Talents India (UTI)</strong> brings verified 2026 &amp; December 2026 dance competitions — including flagship championships like <strong className="text-[var(--fg)]">Nrityashastra (নৃত্যশাস্ত্র)</strong> — to performers in <strong className="text-[var(--fg)]">Bokajan</strong> (Karbi Anglong), <strong className="text-[var(--fg)]">Guwahati</strong>, across <strong className="text-[var(--fg)]">Assam</strong>, <strong className="text-[var(--fg)]">Kolkata</strong>, <strong className="text-[var(--fg)]">West Bengal</strong>, Northeast India, and pan-India. Register online in Sub-Junior, Junior, Senior, and Group divisions with transparent judge scoring, digital CRG passes, and live scoreboards.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {CIRCUIT_GUIDES.map((c) => (
                <Link
                  key={c.slug}
                  href={`/dance-competition/${c.slug}`}
                  className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-bold text-[var(--fg)] transition-colors hover:border-[var(--accent)] hover:bg-amber-500/20"
                >
                  Competition in {c.cityLabel}
                </Link>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { label: "Dance Competitions", href: "/competitions" },
                { label: "Live Leaderboard", href: "/leaderboard" },
                { label: "Events & Tickets", href: "/events" },
                { label: "Workshops & Masterclasses", href: "/workshops" },
                { label: "About Upgrade Talents India", href: "/about" },
                { label: "Contact Support", href: "/contact" },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-1.5 text-xs font-semibold text-[var(--fg-muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--fg)]"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--fg-subtle)]">
              Frequently Asked Questions
            </h3>
            <div className="space-y-2.5">
              {HOMEPAGE_FAQS.map((faq) => (
                <details
                  key={faq.q}
                  className="group rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-4 py-3 text-sm"
                >
                  <summary className="cursor-pointer list-none font-semibold text-[var(--fg)] flex items-center justify-between gap-2">
                    <span>{faq.q}</span>
                    <span className="text-xs text-[var(--fg-subtle)] group-open:rotate-45 transition-transform">+</span>
                  </summary>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--fg-muted)]">
                    {faq.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
