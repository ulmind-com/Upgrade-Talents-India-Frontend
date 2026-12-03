export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://upgradetalentsindia.in").replace(/\/$/, "");
export const SITE_NAME = "Upgrade Talents India";
export const SITE_SHORT_NAME = "UTI";
export const SITE_TAGLINE = "Your Event, Our Platform";

export const TARGET_LOCATIONS = [
  "Guwahati",
  "Bokajan",
  "Karbi Anglong",
  "Assam",
  "Kolkata",
  "West Bengal",
  "Siliguri",
  "Dibrugarh",
  "Jorhat",
  "Shillong",
  "Northeast India",
  "Delhi",
  "Mumbai",
  "Bengaluru",
  "India",
];

export const SEO_KEYWORDS = [
  "Upgrade Talents India",
  "UTI",
  "UTI competition",
  "Upgrade Talents",
  "Upgrade Challenge India",
  "Nrityashastra",
  "Nrityashastra 2026",
  "নৃত্যশাস্ত্র",
  "নৃত্য শাস্ত্র",
  "competition in Bokajan Assam",
  "best competition in Bokajan",
  "dance competition in Bokajan",
  "competition in Assam",
  "best competition in Assam",
  "dance competition in Assam 2026",
  "December competition 2026",
  "competition in 2026",
  "2026 dance competition India",
  "dance competition in Guwahati",
  "dance competition in Kolkata",
  "dance competition in West Bengal",
  "dance competition in Northeast India",
  "best dance competition in India",
  "best dance competition website",
  "online dance competition registration India",
  "live dance competition leaderboard",
];

export type CircuitGuide = {
  slug: string;
  cityLabel: string;
  regionLabel: string;
  h1: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  highlights: string[];
  faqs: Array<{ q: string; a: string }>;
};

export const CIRCUIT_GUIDES: CircuitGuide[] = [
  {
    slug: "bokajan-assam",
    cityLabel: "Bokajan, Assam",
    regionLabel: "Karbi Anglong • Assam",
    h1: "Best Dance Competition in Bokajan, Assam 2026",
    metaTitle: "Competition in Bokajan Assam 2026 — Nrityashastra & Best Dance Stage",
    metaDescription:
      "Register online for the best dance competition in Bokajan, Assam (December 2026). Join Nrityashastra 2026 (নৃত্যশাস্ত্র) by Upgrade Talents India (UTI) in Bokajan, Karbi Anglong — live auditions, verified judges, cash prizes & official leaderboard.",
    intro:
      "Looking for the best competition in Bokajan, Assam in 2026? Upgrade Talents India (UTI) hosts premier live dance competitions in Bokajan (Karbi Anglong, Assam) including flagship December 2026 events like Nrityashastra (নৃত্যশাস্ত্র) — complete with Sub-Junior, Junior, Senior & Group categories, instant digital confirmation passes, and transparent judge scoring.",
    highlights: [
      "Flagship December 2026 stage: Nrityashastra in Bokajan, Karbi Anglong, Assam",
      "Age divisions: Sub-Junior, Junior, Senior (Solo) and Group Dance Crews",
      "Real cash prize pool, certified judges, QR entry passes & live public leaderboard",
      "Fast online & venue registration directly on upgradetalentsindia.in",
    ],
    faqs: [
      {
        q: "Which is the best dance competition in Bokajan, Assam in December 2026?",
        a: "Nrityashastra 2026 organized by Upgrade Talents India (UTI) is Bokajan and Karbi Anglong's premier December 2026 dance competition, featuring verified judges, real cash prizes, and live digital scoring.",
      },
      {
        q: "How can I register for the Bokajan, Assam competition online?",
        a: "Select the active competition below (such as Nrityashastra), choose your category (Sub-Junior, Junior, Senior, or Group), click Register Now, and receive your instant CRG digital confirmation pass on your phone.",
      },
    ],
  },
  {
    slug: "assam",
    cityLabel: "Assam",
    regionLabel: "Bokajan • Guwahati • Dibrugarh • Jorhat",
    h1: "Best Dance Competition in Assam 2026 — UTI & Nrityashastra",
    metaTitle: "Competition in Assam 2026 — Best Dance Competition & UTI Stage",
    metaDescription:
      "Join the best competition in Assam 2026 with Upgrade Talents India (UTI). Register for Nrityashastra (নৃত্যশাস্ত্র) & December 2026 dance competitions across Bokajan, Guwahati, Karbi Anglong, Dibrugarh & Jorhat with live leaderboard & cash prizes.",
    intro:
      "Upgrade Talents India (UTI) powers Assam's highest-rated dance competitions and talent showcases in 2026. From Bokajan (Karbi Anglong) and Guwahati to Dibrugarh and Jorhat, UTI brings national-level production, certified judging, and real cash rewards to solo dancers and dance crews across Assam.",
    highlights: [
      "Active 2026 Assam circuit covering Bokajan, Guwahati, Karbi Anglong & Upper Assam",
      "Open to Classical, Bihu-Fusion, Hip-Hop, Contemporary, Popping & Street styles",
      "100% transparent live leaderboard with judge breakdown & digital certificates",
      "Instant online registration & QR-verified stage check-in via UTI platform",
    ],
    faqs: [
      {
        q: "How do dancers in Assam participate in Upgrade Talents India (UTI) competitions?",
        a: "Dancers from Guwahati, Bokajan, Dibrugarh, Jorhat, Silchar, Tezpur and all districts of Assam can register online in under two minutes at upgradetalentsindia.in/competitions.",
      },
      {
        q: "What makes UTI the best competition in Assam in 2026?",
        a: "Verified national judges, multi-round knockout stages, live audience & judge scoring, real cash prize pools, and verifiable achievement certificates for every performer.",
      },
    ],
  },
  {
    slug: "guwahati",
    cityLabel: "Guwahati",
    regionLabel: "Guwahati • Assam • Northeast India",
    h1: "Best Dance Competition in Guwahati 2026 — Upgrade Talents India",
    metaTitle: "Dance Competition in Guwahati 2026 — Registration, Events & Results",
    metaDescription:
      "Register for the top dance competition in Guwahati & Assam 2026 by Upgrade Talents India (UTI). Compete in Nrityashastra (নৃত্যশাস্ত্র), live stage battles & choreographer workshops with real cash prizes.",
    intro:
      "Searching for a dance competition in Guwahati in 2026? Upgrade Talents India (UTI) connects Guwahati's top solo dancers, studio crews, and Northeast India talent with flagship stages like Nrityashastra, live battles, workshops, and transparent online rankings.",
    highlights: [
      "Guwahati & Northeast India regional qualifiers + grand finale stages",
      "Solo (Sub-Junior, Junior, Senior) & Group categories with open registration",
      "Professional auditorium sound, lighting, VIP passes & digital scoreboards",
    ],
    faqs: [
      {
        q: "Can Guwahati dancers join December 2026 UTI competitions?",
        a: "Yes — solo performers and dance crews from Guwahati and across Assam can enter active 2026 competitions directly online and track live standings on the UTI Leaderboard.",
      },
    ],
  },
  {
    slug: "kolkata-west-bengal",
    cityLabel: "Kolkata & West Bengal",
    regionLabel: "Kolkata • Siliguri • West Bengal",
    h1: "Best Dance Competition in Kolkata & West Bengal 2026",
    metaTitle: "Dance Competition in Kolkata & West Bengal 2026 | UTI",
    metaDescription:
      "Participate in top dance competitions in Kolkata & West Bengal 2026 with Upgrade Talents India (UTI). Register for classical, contemporary, hip-hop & group competitions with verified judges and cash prizes.",
    intro:
      "Upgrade Talents India (UTI) brings curated 2026 dance competitions, masterclasses, and live talent stages to dancers across Kolkata, Siliguri, Durgapur, Haldia, and all of West Bengal — combining seamless online registration with fair, high-production auditorium finals.",
    highlights: [
      "Open to dancers & crews across Kolkata, Howrah, Siliguri & West Bengal",
      "Classical, Semi-Classical, Contemporary, Hip-Hop & Group Championship tracks",
      "Instant digital entry pass, live scoring & downloadable official certificates",
    ],
    faqs: [
      {
        q: "How do Kolkata & West Bengal dancers register for UTI competitions in 2026?",
        a: "Pick any active 2026 competition on Upgrade Talents India, select your age division or group tier, complete registration online, and upload your track directly in your dashboard.",
      },
    ],
  },
  {
    slug: "india",
    cityLabel: "All India",
    regionLabel: "National Circuit • 2026 Season",
    h1: "Best Dance Competition Website in India 2026 — UTI & Nrityashastra",
    metaTitle: "Best Competition in India 2026 — Dance & Talent Stage | UTI",
    metaDescription:
      "Explore India's best 2026 dance competitions by Upgrade Talents India (UTI). Register for Nrityashastra (নৃত্যশাস্ত্র), December 2026 finals & regional stages in Assam, Bokajan, Guwahati, Kolkata & West Bengal.",
    intro:
      "Upgrade Talents India (UTI) is India's dedicated digital + live-stage platform for dance competitions, choreographer masterclasses, and talent showcases in 2026 — uniting performers from Assam, Bokajan, Guwahati, West Bengal, Kolkata, Delhi, Mumbai, Bengaluru, and every state across India.",
    highlights: [
      "Pan-India 2026 & December 2026 dance championships including Nrityashastra",
      "Live knockout rounds, certified judges, audience voting & real cash prizes",
      "Instant CRG confirmation pass, QR attendance check-in & verified certificates",
    ],
    faqs: [
      {
        q: "Why choose Upgrade Talents India (UTI) for 2026 competitions?",
        a: "UTI eliminates messy WhatsApp forms and opaque judging by offering instant online passes, live digital leaderboards, verifiable QR certificates, and high-energy auditorium stages nationwide.",
      },
    ],
  },
];

export function getCircuitBySlug(slug: string): CircuitGuide | undefined {
  return CIRCUIT_GUIDES.find((c) => c.slug === slug);
}

export const HOMEPAGE_FAQS = [
  {
    q: "What is Upgrade Talents India (UTI)?",
    a: "Upgrade Talents India (UTI) is India's premier dance competition, live stage event, and choreographer workshop platform — connecting solo dancers, duos, and dance crews across Bokajan, Guwahati, Assam, Kolkata, West Bengal, and all of India with verified judges, cash prizes, and live digital scoreboards.",
  },
  {
    q: "Which is the best competition in Bokajan, Assam in December 2026?",
    a: "Nrityashastra 2026 (নৃত্যশাস্ত্র) organized by Upgrade Talents India (UTI) is Bokajan and Assam's flagship December 2026 dance competition, featuring Sub-Junior, Junior, Senior, and Group divisions, real cash prize pools, verified judges, and live digital scoring.",
  },
  {
    q: "How do I register for competition in Assam, Bokajan, Guwahati, or Kolkata on UTI?",
    a: "Visit upgradetalentsindia.in/competitions, pick your active 2026 competition (such as Nrityashastra), select your age division, click Register Now, and complete online or venue registration to receive an instant CRG digital confirmation pass.",
  },
  {
    q: "How does judging and live scoring work on Upgrade Talents India?",
    a: "Every participant receives a unique confirmation code, verified stage lineup slot, transparent judge scoring, audience voting where enabled, official digital certificates, and real-time public standings on the Leaderboard page.",
  },
];

export function absoluteUrl(path = "/"): string {
  if (!path) return SITE_URL;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${clean}`;
}

export function cleanImageUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== "string") return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return undefined;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("/")) return `${SITE_URL}${trimmed}`;
  return undefined;
}

export function safeText(raw?: string | null, maxLen = 160): string {
  if (!raw) return "";
  return raw
    .replace(/[━─—_\-=*#✨🏆💎💰🔥\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Core Knowledge Graph + Sitelinks Search Box + SiteNavigationElement schema
 * included in RootLayout so Google indexes brand identity, local coverage, and top sitelinks.
 */
export function buildOrganizationGraph(
  settings?: Record<string, any> | null,
  _importantLinks?: any[]
) {
  const socials = settings?.social_media && typeof settings.social_media === "object"
    ? Object.values(settings.social_media).filter(
        (v): v is string => typeof v === "string" && (v.startsWith("http://") || v.startsWith("https://"))
      )
    : [];

  const logoUrl = cleanImageUrl(settings?.logo_url) || `${SITE_URL}/logo-white-mode.png`;
  const contactEmail = settings?.contact_email || "support@upgradetalentsindia.in";
  const contactPhone = settings?.contact_phone || undefined;
  const officeAddress = settings?.office_address || "Guwahati & Bokajan, Assam • Kolkata, West Bengal, India";

  const orgId = `${SITE_URL}/#organization`;
  const websiteId = `${SITE_URL}/#website`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "PerformingGroup"],
        "@id": orgId,
        name: SITE_NAME,
        alternateName: [
          SITE_SHORT_NAME,
          "Upgrade Talents",
          "Upgrade Challenge India",
          "Upgrade Talents India Official",
          "Nrityashastra",
        ],
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: logoUrl,
          width: 512,
          height: 512,
        },
        image: logoUrl,
        description:
          "India's leading dance competition, talent showcase, live stage ticketing, and choreographer masterclass platform serving Guwahati, Bokajan, Assam, Kolkata, West Bengal, and pan-India dancers.",
        email: contactEmail,
        ...(contactPhone ? { telephone: contactPhone } : {}),
        address: {
          "@type": "PostalAddress",
          streetAddress: officeAddress,
          addressLocality: "Guwahati",
          addressRegion: "Assam",
          addressCountry: "IN",
        },
        areaServed: TARGET_LOCATIONS.map((place) => ({
          "@type": place === "India" ? "Country" : "Place",
          name: place,
        })),
        contactPoint: [
          {
            "@type": "ContactPoint",
            contactType: "customer support",
            email: contactEmail,
            ...(contactPhone ? { telephone: contactPhone } : {}),
            areaServed: "IN",
            availableLanguage: ["English", "Hindi", "Bengali", "Assamese"],
          },
        ],
        ...(socials.length > 0 ? { sameAs: socials } : {}),
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        url: SITE_URL,
        name: SITE_NAME,
        alternateName: [SITE_SHORT_NAME, "Upgrade Talents", "Upgrade Challenge India"],
        publisher: { "@id": orgId },
        inLanguage: "en-IN",
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "ItemList",
        "@id": `${SITE_URL}/#sitelinks`,
        name: "Primary Navigation",
        itemListElement: [
          { "@type": "SiteNavigationElement", position: 1, name: "Competitions", url: `${SITE_URL}/competitions` },
          { "@type": "SiteNavigationElement", position: 2, name: "Events & Tickets", url: `${SITE_URL}/events` },
          { "@type": "SiteNavigationElement", position: 3, name: "Live Leaderboard", url: `${SITE_URL}/leaderboard` },
          { "@type": "SiteNavigationElement", position: 4, name: "About Us", url: `${SITE_URL}/about` },
          { "@type": "SiteNavigationElement", position: 5, name: "Contact Us", url: `${SITE_URL}/contact` },
          { "@type": "SiteNavigationElement", position: 6, name: "Workshops & Courses", url: `${SITE_URL}/workshops` },
          { "@type": "SiteNavigationElement", position: 7, name: "Privacy Policy", url: `${SITE_URL}/privacy-policy` },
        ],
      },
    ],
  };
}

export function buildHomepageSeoGraph(competitions: any[] = [], events: any[] = []) {
  const competitionNodes = (competitions || []).slice(0, 12).map((comp, idx) => {
    const id = comp?._id || comp?.id;
    const url = id ? `${SITE_URL}/competitions/${id}` : `${SITE_URL}/competitions`;
    return {
      "@type": "ListItem",
      position: idx + 1,
      url,
      item: {
        "@type": "DanceEvent",
        name: comp?.title || comp?.name || "Dance Competition",
        url,
        ...(comp?.start_date ? { startDate: comp.start_date } : {}),
        location: {
          "@type": "Place",
          name: comp?.venue || comp?.location || "Assam, West Bengal & Pan-India Stages",
          address: {
            "@type": "PostalAddress",
            addressLocality: comp?.city || "Guwahati & Kolkata",
            addressRegion: comp?.state || "Assam & West Bengal",
            addressCountry: "IN",
          },
        },
        organizer: { "@id": `${SITE_URL}/#organization` },
      },
    };
  });

  const eventNodes = (events || []).slice(0, 10).map((ev, idx) => {
    const id = ev?._id || ev?.id;
    const url = id ? `${SITE_URL}/events/${id}` : `${SITE_URL}/events`;
    return {
      "@type": "ListItem",
      position: idx + 1,
      url,
      item: {
        "@type": "Event",
        name: ev?.title || "Live Dance Event",
        url,
        ...(ev?.date ? { startDate: ev.date } : {}),
        location: {
          "@type": "Place",
          name: ev?.venue || "India",
          address: { "@type": "PostalAddress", addressCountry: "IN" },
        },
      },
    };
  });

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/#webpage`,
        url: SITE_URL,
        name: `${SITE_NAME} (${SITE_SHORT_NAME}) — Best Dance Competition & Talent Stage in India`,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#organization` },
        description:
          "Official dance competition platform of Upgrade Talents India (UTI). Register for Nrityashastra and dance competitions in Guwahati, Bokajan, Assam, Kolkata, West Bengal, and all over India.",
      },
      ...(competitionNodes.length > 0
        ? [
            {
              "@type": "ItemList",
              "@id": `${SITE_URL}/#competitions`,
              name: "Featured Dance Competitions in India",
              itemListElement: competitionNodes,
            },
          ]
        : []),
      ...(eventNodes.length > 0
        ? [
            {
              "@type": "ItemList",
              "@id": `${SITE_URL}/#events`,
              name: "Upcoming Dance Events & Tickets in India",
              itemListElement: eventNodes,
            },
          ]
        : []),
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}/#faq`,
        mainEntity: HOMEPAGE_FAQS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
    ],
  };
}

export function buildCompetitionJsonLd(comp: any, compId: string) {
  const title = comp?.title || comp?.name || "Dance Competition";
  const pageUrl = `${SITE_URL}/competitions/${compId}`;
  const img =
    cleanImageUrl(comp?.share_image_url) ||
    cleanImageUrl(comp?.banner_image_url) ||
    cleanImageUrl(comp?.card_image_url) ||
    cleanImageUrl(comp?.image_url) ||
    `${SITE_URL}/logo-white-mode.png`;
  const fee = Number(comp?.participation_fee ?? comp?.fee ?? 0);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Competitions", item: `${SITE_URL}/competitions` },
          { "@type": "ListItem", position: 3, name: title, item: pageUrl },
        ],
      },
      {
        "@type": ["DanceEvent", "Event"],
        name: title,
        description: safeText(comp?.description, 300) || `${title} — Official dance competition hosted by Upgrade Talents India.`,
        url: pageUrl,
        image: [img],
        ...(comp?.start_date ? { startDate: comp.start_date } : {}),
        ...(comp?.end_date ? { endDate: comp.end_date } : {}),
        eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: comp?.venue
          ? "https://schema.org/MixedEventAttendanceMode"
          : "https://schema.org/OnlineEventAttendanceMode",
        location: {
          "@type": "Place",
          name: comp?.venue || comp?.location || "Guwahati, Bokajan, Assam, Kolkata, West Bengal & Pan-India",
          address: {
            "@type": "PostalAddress",
            addressLocality: comp?.city || "Guwahati",
            addressRegion: comp?.state || "Assam",
            addressCountry: "IN",
          },
        },
        organizer: {
          "@type": "Organization",
          name: SITE_NAME,
          url: SITE_URL,
        },
        offers: {
          "@type": "Offer",
          url: pageUrl,
          price: Number.isFinite(fee) ? fee : 0,
          priceCurrency: "INR",
          availability: "https://schema.org/InStock",
        },
      },
    ],
  };
}

export function buildEventJsonLd(ev: any, eventId: string) {
  const title = ev?.title || "Live Dance Event";
  const pageUrl = `${SITE_URL}/events/${eventId}`;
  const img =
    cleanImageUrl(ev?.banner_image_url) ||
    cleanImageUrl(ev?.banner_url) ||
    cleanImageUrl(ev?.card_image_url) ||
    cleanImageUrl(ev?.image_url) ||
    `${SITE_URL}/logo-white-mode.png`;
  const price = Number(ev?.price ?? 0);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Events", item: `${SITE_URL}/events` },
          { "@type": "ListItem", position: 3, name: title, item: pageUrl },
        ],
      },
      {
        "@type": ["DanceEvent", "Event"],
        name: title,
        description: safeText(ev?.description, 300) || `${title} — Live dance event by Upgrade Talents India.`,
        url: pageUrl,
        image: [img],
        ...(ev?.date ? { startDate: ev.date } : {}),
        eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        location: {
          "@type": "Place",
          name: ev?.venue || "India",
          address: {
            "@type": "PostalAddress",
            addressLocality: ev?.venue || "India",
            addressCountry: "IN",
          },
        },
        organizer: {
          "@type": "Organization",
          name: SITE_NAME,
          url: SITE_URL,
        },
        offers: {
          "@type": "Offer",
          url: pageUrl,
          price: Number.isFinite(price) ? price : 0,
          priceCurrency: "INR",
          availability: "https://schema.org/InStock",
        },
      },
    ],
  };
}
