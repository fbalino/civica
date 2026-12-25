import type { Metadata } from "next";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AnalyticsConsentProvider } from "@/components/analytics/AnalyticsConsent";
import { CookieConsentBanner } from "@/components/analytics/CookieConsentBanner";
import { GlobalSearchWrapper } from "@/components/GlobalSearchWrapper";
import { CivicaLogo } from "@/components/CivicaLogo";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SourceDotNavigation } from "@/components/SourceDotNavigation";
import { OG_IMAGES } from "@/lib/og";
import { JsonLd } from "@/lib/seo/json-ld";
import { buildOrganization, buildWebSite } from "@/lib/seo/jsonld";
import { SITE_URL } from "@/lib/site";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";
import "./editorial.css";
import "./atlas.css";
import "./home.css";
import "./shell.css";
import "./civica-index.css";
import "./civica-index-detail.css";
import "./factbook.css";
import "./civica-chat.css";

// Canonical host. The apex `civicaatlas.org` is the production domain and is
// what every other surface already declares — sitemap.ts, robots.ts,
// api-docs, and every per-page `alternates.canonical`. `SITE_URL` is imported
// from `@/lib/site`, the single shared module, so this stays consistent by
// construction. (Making the apex serve 200 instead of 307-redirecting to www
// is a hosting/next.config concern handled separately.)

// The default social-share image (1200x630) and its alt text now live in
// `@/lib/og` so the ~17 pages that override `openGraph` can share one source
// of truth. Resolved against `metadataBase` to an absolute apex URL; colours
// are baked into the asset from the live design tokens — no hex lives in code.

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Civica Atlas — How Every Country Is Governed",
    template: "%s · Civica Atlas",
  },
  // PUBLIC_CLAIM: metadata.default-atlas-scope
  description:
    "Civica Atlas is a provenance-first comparative reference to how every country is governed, with source-linked country profiles, institutions, constitutions, and elections.",
  // Default self-referencing canonical on the apex host. The relative "./"
  // resolves to the CURRENT route against `metadataBase` (Next runs it through
  // `path.posix.resolve(pathname, "./")`), so every page that doesn't set its
  // own `alternates.canonical` — most importantly the atlas country pages,
  // which previously emitted no canonical at all — gets a correct
  // `https://civicaatlas.org/<route>` canonical instead of an inconsistent or
  // missing one. Pages that declare an absolute canonical override this.
  alternates: {
    canonical: "./",
  },
  openGraph: {
    type: "website",
    siteName: "Civica Atlas",
    locale: "en_US",
    // Relative "./" resolves against `metadataBase` the same way
    // `alternates.canonical` does above — the current route, not a fixed
    // root URL — so pages that inherit this default (rather than declaring
    // their own `openGraph.url`) still emit a route-real `og:url` instead
    // of every page claiming the homepage.
    url: "./",
    images: OG_IMAGES,
  },
  twitter: {
    card: "summary_large_image",
    images: OG_IMAGES,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      // The root scroller uses NO CSS smooth scrolling (globals.css sets
      // `scroll-behavior: auto`) so the router's scroll-to-top on navigation
      // is always instant and can never be canceled mid-animation by the new
      // page's render. In-page smooth scrolling is JS-driven with explicit
      // `behavior: "smooth"` where wanted. Do not reintroduce a global
      // `scroll-behavior: smooth` — it strands readers mid-page after
      // navigation (observed on both mobile and desktop).
      suppressHydrationWarning
    >
      <head>
        {/* Runs before first paint, so a dark-mode reader never sees the light
            page. It only reads the reader's own saved choice; it stores
            nothing and needs no analytics consent. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link
          rel="preload"
          href="/fonts/newsreader/newsreader-normal-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/archivo/archivo-normal-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        {/* Site-wide structured data: publisher Organization + WebSite. One
            <script type="application/ld+json"> per node. Next injects the
            metadata tags into <head> itself. */}
        <JsonLd data={[buildOrganization(), buildWebSite()]} />
        <ThemeProvider>
          {/* Analytics is consent-gated: this provider loads no analytics
              code until a reader explicitly allows it in the banner below.
              See src/lib/analytics/consent.ts. */}
          <AnalyticsConsentProvider>
            <SiteHeader
              searchSlot={<GlobalSearchWrapper />}
              logoSlot={<CivicaLogo size={40} />}
              logoSlotSmall={<CivicaLogo size={26} />}
            />

            {/* No tabIndex: a focusable <main> would take focus on every click
                in the page, and the next Tab would jump back to its start. */}
            <main id="main-content" style={{ flex: 1 }}>
              {children}
            </main>

            <SiteFooter />
            <SourceDotNavigation />
            <CookieConsentBanner />
          </AnalyticsConsentProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
