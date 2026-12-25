"use client";

import { useMemo, useState } from "react";

import { NameColumns, NameGroups, type ListedName } from "@/components/editorial/NameGroups";
import { EmptyState } from "@/components/editorial/Notice";
import { SearchField } from "@/components/editorial/SearchField";
import { membersByRegion, membershipNote, type OrgMember } from "./organizations";

/** Up to here every region stands open: the whole list fits in a glance. */
const OPEN_UP_TO = 60;

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en");

const named = (members: readonly OrgMember[]): ListedName[] =>
  members.map((member) => ({ id: member.id, name: member.name, href: member.slug ? `/country/${member.slug}` : undefined, note: membershipNote(member) || undefined }));

/**
 * The members, region by region, with a search across them. Shares of the
 * whole appear only for a complete list: from a partial one they would say
 * where Civica has looked.
 */
export function OrgMembers({ current, former, complete, noun }: { current: readonly OrgMember[]; former: readonly OrgMember[]; complete: boolean; noun: string }) {
  const [query, setQuery] = useState("");
  const words = plain(query.trim()).split(/\s+/);
  const searching = query.trim() !== "";
  const matches = (members: readonly OrgMember[]) => members.filter(({ name, region }) => words.every((word) => plain(`${name} ${region}`).includes(word)));
  const regions = useMemo(() => membersByRegion(current), [current]);
  const found = matches(current);
  const foundFormer = matches(former);

  return (
    <>
      <div className="org-find">
        <SearchField label={`Search ${noun}`} placeholder={`Search ${noun}…`} value={query} onChange={(event) => setQuery(event.target.value)} />
        <p role="status">{searching ? `${found.length} of ${current.length} ${noun} listed here` : null}</p>
      </div>
      {searching ? (
        found.length + foundFormer.length > 0 ? (
          <NameColumns names={named([...found, ...foundFormer])} />
        ) : (
          <EmptyState title={`No country on this list matches “${query.trim()}”.`}>
            <p>{complete ? "The list is complete, so a country missing from it is not a member." : "The list is partial, so a country missing from it may still be a member."}</p>
          </EmptyState>
        )
      ) : (
        <>
          <NameGroups
            open={current.length <= OPEN_UP_TO}
            bars={complete && regions.length > 1}
            groups={regions.map(([region, members]) => ({
              id: region,
              label: region,
              count: !complete ? (
                `${members.length} listed`
              ) : regions.length > 1 ? (
                <>
                  {members.length} <small>{Math.round((members.length / current.length) * 100)}%</small>
                </>
              ) : (
                members.length
              ),
              names: named(members),
            }))}
          />
          {former.length > 0 ? <NameGroups open bars={false} groups={[{ id: "former", label: "Former", count: `${former.length} withdrawn`, names: named(former) }]} /> : null}
        </>
      )}
    </>
  );
}
