import type { Metadata } from "next";

import { OrganizationDirectory } from "@/components/atlas/OrganizationDirectory";
import { organizationLines } from "@/components/atlas/organizations";
import { PageHeader } from "@/components/PageHeader";
import { joinWords } from "@/lib/charts/words";
import { withOg } from "@/lib/og";
import "@/app/styles/routes/politics.css";

const description =
  "International organizations with their members, from the UN to regional and trade bodies, and what each is to any one country: a member, not a member, or not recorded.";

export const metadata: Metadata = {
  title: "International Organizations and Their Members",
  description,
  alternates: { canonical: "https://civicaatlas.org/organizations" },
  openGraph: withOg({
    title: "International Organizations and Their Members · Civica Atlas",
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
            {lines.length} organizations and who belongs to them. For {complete}, Civica lists every member; for the others only the ones it has
            checked, and it says which.
          </>
        }
      />
      <div className="page">
        <OrganizationDirectory lines={lines} />
        <div className="politics-notes prose-measure">
          <p>
            Member numbers are each organization&rsquo;s own total, or Civica&rsquo;s count where the whole list is here. The source of every list
            stands on the organization&rsquo;s page. Former members are on record only for {joinWords(former)}; no other list marks a country
            that has left.
          </p>
        </div>
      </div>
    </>
  );
}
