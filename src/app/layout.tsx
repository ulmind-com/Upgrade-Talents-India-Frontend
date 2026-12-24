import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import { AuthProvider, SmoothScroll, ThemeProvider } from "@/components/motion/Providers";
import { CartProvider } from "@/components/shop/CartProvider";
import { NotificationProvider } from "@/components/notifications/NotificationProvider";
import Shell from "@/components/layout/Shell";
import SeasonalFx from "@/components/layout/SeasonalFx";
import TopProgressBar from "@/components/ui/TopProgressBar";
import { publicApi, safe } from "@/lib/api";
import { buildOrganizationGraph, SEO_KEYWORDS, SITE_NAME, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Upgrade Talents India (UTI) — Best Dance Competition in Assam, Bokajan & India 2026",
    template: "%s | Upgrade Talents India",
  },
  description:
    "Upgrade Talents India (UTI) is India's premier 2026 dance competition platform. Register for Nrityashastra (নৃত্যশাস্ত্র) & December 2026 competitions in Bokajan, Guwahati, Assam, Kolkata, West Bengal & across India — verified judges, cash prizes & live leaderboard.",
  applicationName: SITE_NAME,
  keywords: SEO_KEYWORDS,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "Dance Competitions & Performing Arts",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: "/icon-192.png",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: "Upgrade Talents India (UTI) — Best Dance Competition in Assam, Bokajan & India 2026",
    description:
      "Register for Nrityashastra (নৃত্যশাস্ত্র) & December 2026 dance competitions across Bokajan, Guwahati, Assam, Kolkata, West Bengal & all India. Live leaderboard, certified results, workshops & event tickets.",
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "/images/uti-dance-stage-cover.jpg",
        width: 1280,
        height: 720,
        alt: "Upgrade Talents India (UTI) — Best Dance Competition Platform in Assam, Bokajan & India",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Upgrade Talents India (UTI) — Best Competition in Assam, Bokajan & India 2026",
    description:
      "Join Nrityashastra (নৃত্যশাস্ত্র) & December 2026 dance competitions across Bokajan, Guwahati, Assam, Kolkata, West Bengal & pan-India.",
    images: ["/images/uti-dance-stage-cover.jpg"],
    creator: "@UpgradeTalents",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#05060d" },
    { media: "(prefers-color-scheme: light)", color: "#e8eeff" },
  ],
};

export const revalidate = 300;

const THEME_BOOT = `(function(){try{var t=localStorage.getItem('uti_theme');document.documentElement.setAttribute('data-theme',t==='blue'?'blue':'dark');}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  /* Both calls sit on every page render, so they go out together rather
     than one after the other. */
  const [settings, links] = await Promise.all([
    safe(publicApi.settings(), {} as Record<string, any>),
    safe(publicApi.importantLinks(), [] as Awaited<ReturnType<typeof publicApi.importantLinks>>),
  ]);
  const contact = {
    contact_email: settings?.contact_email,
    contact_phone: settings?.contact_phone,
    office_address: settings?.office_address,
    social_media: settings?.social_media,
  };

  const orgGraph = buildOrganizationGraph(settings, links);

  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgGraph) }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600&family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500&family=Anton&family=Oswald:wght@400;500;600;700&family=Permanent+Marker&family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap"
          rel="stylesheet"
        />
        <style>{`:root{--font-display:'Cormorant Garamond',Georgia,serif;--font-sans:'Inter',system-ui,sans-serif;--font-mono:'JetBrains Mono',ui-monospace,monospace;--font-hero:'Cormorant Garamond',Georgia,serif;--font-street:'Anton',system-ui,sans-serif;--font-cond:'Oswald','Inter',system-ui,sans-serif;--font-marker:'Permanent Marker',cursive;--font-serif:'Playfair Display',Georgia,serif;}`}</style>
      </head>
      <body>
        <Suspense fallback={null}>
          <TopProgressBar />
        </Suspense>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-[var(--accent)] focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-[var(--on-accent)]"
        >
          Skip to main content
        </a>
        <ThemeProvider>
          <AuthProvider>
            <NotificationProvider>
            <CartProvider>
            <SmoothScroll>
              <Shell
                brandName="UPGRADE TALENTS INDIA"
                logo={settings?.logo_url}
                tagline={settings?.tagline}
                contact={contact}
                links={links}
              >
                {children}
              </Shell>
              <SeasonalFx />
            </SmoothScroll>
            </CartProvider>
            </NotificationProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
