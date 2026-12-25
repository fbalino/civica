import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/PageHeader";
import { SectionNav } from "@/components/SectionNav";
import "@/app/styles/routes/design-system.css";

import { Entry } from "../Entry";
import { GroupLinks } from "../GroupLinks";
import { REGISTRY } from "../registry";
import { GROUP_ORDER, type GroupId } from "../registry/order";

/** Some examples run the real resolver, whose module can reach the database. */
export const revalidate = 2592000;
export const dynamicParams = false;

export function generateStaticParams() {
  return GROUP_ORDER.map((group) => ({ group }));
}

interface GroupPageProps {
  params: Promise<{ group: string }>;
}

const isGroup = (id: string): id is GroupId => Object.hasOwn(REGISTRY, id);

export async function generateMetadata({ params }: GroupPageProps): Promise<Metadata> {
  const { group } = await params;
  if (!isGroup(group)) return {};
  const { title, intro } = REGISTRY[group];
  return { title: `${title}, design system`, description: intro, robots: { index: false, follow: true } };
}

export default async function GroupPage({ params }: GroupPageProps) {
  const { group } = await params;
  if (!isGroup(group)) notFound();
  const { title, intro, entries } = REGISTRY[group];
  return (
    <div className="ds-page">
      <PageHeader breadcrumbs={[{ label: "Design system", href: "/design-system" }, { label: title }]} title={title} description={intro} />
      <SectionNav items={entries.map(({ name }) => ({ id: name, label: name }))} />
      <div className="page">
        {entries.map((entry) => (
          <Entry entry={entry} key={entry.name} />
        ))}
        <GroupLinks at={group} />
      </div>
    </div>
  );
}
