export interface PageHeroArt {
  src: string;
  darkSrc: string;
}

const PAGE_HERO_ART = {
  home: {
    src: "/hero-art/pages/home.webp",
    darkSrc: "/hero-art/pages/home-dark.webp",
  },
  about: {
    src: "/hero-art/pages/about.webp",
    darkSrc: "/hero-art/pages/about-dark.webp",
  },
  countries: {
    src: "/hero-art/pages/countries.webp",
    darkSrc: "/hero-art/pages/countries-dark.webp",
  },
  compare: {
    src: "/hero-art/pages/compare.webp",
    darkSrc: "/hero-art/pages/compare-dark.webp",
  },
  elections: {
    src: "/hero-art/pages/elections.webp",
    darkSrc: "/hero-art/pages/elections-dark.webp",
  },
  constitutions: {
    src: "/hero-art/pages/constitutions.webp",
    darkSrc: "/hero-art/pages/constitutions-dark.webp",
  },
  rankings: {
    src: "/hero-art/pages/rankings.webp",
    darkSrc: "/hero-art/pages/rankings-dark.webp",
  },
  "governance-evidence": {
    src: "/hero-art/pages/governance-evidence.webp",
    darkSrc: "/hero-art/pages/governance-evidence-dark.webp",
  },
} as const satisfies Record<string, PageHeroArt>;

export type PageHeroArtKey = keyof typeof PAGE_HERO_ART;

export function pageHeroArt(key: PageHeroArtKey): PageHeroArt {
  return PAGE_HERO_ART[key];
}
