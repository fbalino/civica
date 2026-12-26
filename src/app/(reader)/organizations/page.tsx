import type { Metadata } from "next";

import { OrganizationDirectory } from "@/components/atlas/OrganizationDirectory";
import { organizationLines } from "@/components/atlas/organizations";
import { PageHeader } from "@/components/PageHeader";
import { InfoNote } from "@/components/sources/InfoNote";
import { joinWords } from "@/lib/charts/words";
import { withOg } from "@/lib/og";
import "@/app/styles/routes/politics.css";

const description =
  "International organizations, from the UN to regional and trade bodies, and their members. Choose a country to see which ones it belongs to.";

export const metadata: Metadata = {
  title: "International organizations",
  description,
  alternates: { canonical: "https://civicaatlas.org/organizations" },
  openGraph: withOg({
    title: "International organizations · Civica Atlas",
    description,
    url: "https://civicaatlas.org/organizations",
  }),
};

export default function OrganizationsPage() {
  const lines = organizationLines();
  const complete = lines.filter((line) => line.complete).length;
  const former = lines.filter(({ members }) => Object.values(members).some((note) => note.startsWith("Withdrawn"))).map(({ name }) => name);
  return (
    <>
      <PageHeader
        title="International organizations"
        description={
          <>
            {lines.length} organizations and their members. For {complete}, the member list is complete; for the others, it has only the
            members Civica has checked.
          </>
        }
      />
      <div className="page">
        <OrganizationDirectory lines={lines} />
        <div className="politics-notes source-line-bar">
          <span>Each organization&rsquo;s page names its source.</span>
          <InfoNote label="About these member lists">
            <p>
              Member totals are each organization&rsquo;s own, or Civica&rsquo;s count where the list is complete. Former members are shown only for {joinWords(former)}.
            </p>
          </InfoNote>
        </div>
      </div>
    </>
  );
}
