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
  "Upgrade Talents",
  "Upgrade Challenge India",
  "Nrityashastra",
  "Nrityashastra 2026",
  "Nrityashastra dance competition",
  "best dance competition in India",
  "best dance competition website",
  "dance competition in Guwahati",
  "dance competition in Bokajan",
  "dance competition in Assam",
  "dance competition in Kolkata",
  "dance competition in West Bengal",
  "dance competition in Northeast India",
  "dance competition in India",
  "online dance competition registration India",
  "live dance competition leaderboard",
  "dance events and workshops India",
  "Upgrade Talents India registration",
];

export const HOMEPAGE_FAQS = [
  {
    q: "What is Upgrade Talents India (UTI)?",
    a: "Upgrade Talents India (UTI) is India's premier dance competition, live stage event, and choreographer workshop platform — connecting solo dancers, duos, and dance crews across Guwahati, Bokajan, Assam, Kolkata, West Bengal, and all of India with verified judges, cash prizes, and live digital scoreboards.",
  },
  {
    q: "How do I register for Nrityashastra and dance competitions in Guwahati, Bokajan, Assam, Kolkata, or India?",
    a: "Visit upgradetalentsindia.in/competitions, pick your active competition (such as Nrityashastra), select your age division (Sub-Junior, Junior, Senior, or Group), click Register Now, and complete online or venue registration to receive an instant digital confirmation pass.",
  },
  {
    q: "Does Upgrade Talents India host dance competitions locally in Assam and West Bengal?",
    a: "Yes. Upgrade Talents India organizes and powers regional and national dance competitions across Bokajan, Guwahati, Assam, Northeast India, Kolkata, West Bengal, and major Indian cities, along with pan-India digital auditions and live stage finals.",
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
