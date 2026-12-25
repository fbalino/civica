import Link from "next/link";

/** Text credit and onward link shared by the Constitution Explorer pages. */
export function ConstitutionFooter() {
  return (
    <footer className="constitution-page-footer">
      <span className="source-note">
        Constitutional text from the{" "}
        <a
          href="https://www.constituteproject.org/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Constitute Project
        </a>{" "}
        (Elkins, Ginsburg &amp; Melton), licensed CC BY-NC 3.0.
      </span>
      <Link href="/compare">Compare countries →</Link>
    </footer>
  );
}
