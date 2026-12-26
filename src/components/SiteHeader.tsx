import { BrandMark } from "@/components/BrandMark";
import { HeaderReveal } from "@/components/HeaderReveal";
import { HeaderSearch } from "@/components/HeaderSearch";
import { IntentLink } from "@/components/IntentLink";
import { MobileNav } from "@/components/MobileNav";
import { NavLinks } from "@/components/NavLinks";
import { ThemeToggle } from "@/components/ThemeToggle";

/** The bar on every page. It leaves on the way down and comes back on the way up; a page's own section strip stays. */
export function SiteHeader() {
  return (
    <header id="site-header" className="site-header">
      <div className="site-header__bar">
        <IntentLink href="/" className="site-brand">
          <BrandMark />
          Civica Atlas
        </IntentLink>
        <NavLinks />
        <div className="site-header__tools">
          <HeaderSearch />
          <ThemeToggle />
          <MobileNav />
        </div>
      </div>
      <HeaderReveal />
    </header>
  );
}
