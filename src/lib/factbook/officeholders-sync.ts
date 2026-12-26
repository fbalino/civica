/**
 * Wikidata officeholder sync — orchestration (library form).
 *
 * This module wraps the full head-of-state / head-of-government spine sync
 * PLUS the P39 title + P102/colour party enrichment so it can be invoked
 * from BOTH:
 *   - the imperative CLI script (`scripts/sync-wikidata-officeholders.ts`),
 *     which keeps its `--dry-run` preview path, and
 *   - the Vercel cron route (`/api/cron/factbook/sync-officeholders`).
 *
 * Design mirrors `reconcile/wikidata-sync.ts`: keep it pure-ish — take a `db`
 * instance (defaulting to the shared client) and an `onProgress` log sink,
 * return a summary, never read CLI args or call `process.exit()`.
 *
 * The matching / scoring logic is UNCHANGED from the original CLI script — it
 * was only relocated so there is a single implementation. On a real apply the
 * run stamps `sources.last_sync_at` via `markSourcesSynced("wikidata", …)` —
 * the one sanctioned path — and only when rows were actually written.
 */
import { and, eq, ilike, notInArray, sql } from "drizzle-orm";

import { db as sharedDb } from "@/lib/db";
import {
  jurisdictions,
  governmentBodies,
  offices,
  persons,
  terms,
  statements,
  legislatureParties,
} from "@/lib/db/schema";
import {
  sparqlQuery,
  extractQid,
  type SparqlBinding,
} from "@/lib/factbook/reconcile/wikidata-client";
import { fetchPublisher, publisherPause } from "@/lib/net/publisher-fetch";
import { currentParty, type PartyMembership } from "@/lib/factbook/party-membership";
import { believedName, COMPARED_LANGUAGES, type PersonNames } from "@/lib/factbook/person-label";
import { markSourcesSynced } from "@/lib/db/source-freshness";
import { resolveAtlasReleaseId } from "@/lib/factbook/country-fact-history-writer";
import { shouldRenewRetrievedAt } from "@/lib/factbook/retrieval-freshness";
import {
  governmentEntityHistoryWriters,
  type GovernmentEntityHistoryContext,
  type GovernmentEntityHistoryWriters,
} from "@/lib/factbook/government-entity-history-writer";
import {
  chunk,
  mediaQuery,
  commonsFileFromUrl,
  commonsLicenseIsFree,
  fetchCommonsFileMeta,
  parseWikidataDate,
  enrichPersonPortraits,
} from "@/lib/factbook/person-portraits";

/**
 * Anything that can run the Drizzle queries below — the shared `db` client or
 * a compatible instance. The default is the shared client so the route omits
 * it and the CLI can pass its own.
 */
export type OfficeholderSyncDb = typeof sharedDb;

export interface OfficeholderSyncOptions {
  /** Drizzle client to run against. Defaults to the shared `@/lib/db` client. */
  db?: OfficeholderSyncDb;
  /** Progress sink. Lines starting with `!` are warnings. Defaults to no-op. */
  onProgress?: (line: string) => void;
  dryRun?: boolean;
  bindings?: Awaited<ReturnType<typeof sparqlQuery>>;
  /** What else each person is called, by Q-ID, to hold the English label against. Read from Wikidata by default. */
  personNames?: ReadonlyMap<string, PersonNames>;
  findJurisdictionId?: typeof findJurisdiction;
  enrichmentPlan?: EnrichmentPlan;
  enrichPersons?: typeof enrichPersonPortraits;
  markSynced?: typeof markSourcesSynced;
  atlasReleaseId?: string;
  entityWriters?: GovernmentEntityHistoryWriters;
  retirePrincipalTerms?: typeof retireUnselectedPrincipalTerms;
}

export interface OfficeholderSyncSummary {
  /** Whether every stage completed. Partial runs never advance freshness. */
  status: "completed" | "partial";
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  /** Countries whose leadership spine was upserted. */
  countriesSynced: number;
  /** Countries seen in Wikidata but not matched to a jurisdiction. */
  countriesSkipped: number;
  /** Previously-current principal terms retired after full-set reconciliation. */
  termsRetired: number;
  /** English labels not used, because the item's Wikipedia title and other languages name somebody else. */
  labelsRefused: number;
  /** Unresolved `Q…`-as-name persons that were resolved to real labels. */
  qidNamesResolved: number;
  /** Real office titles (P39) written over generic names. */
  titlesWritten: number;
  /** Current terms whose party (P102) was set, replaced, or cleared where the record no longer says which it is. */
  partiesWritten: number;
  /** Persons that gained/changed a Commons portrait (P18) filename. */
  portraitsWritten: number;
  /** Persons that gained/changed a birthdate (P569). */
  birthdatesWritten: number;
  /** Wider `persons` backfill: portraits filled for non-principal persons (cabinet etc.). */
  personPortraitsWritten: number;
  /** Wider `persons` backfill: birthdates filled for non-principal persons. */
  personBirthdatesWritten: number;
  /** Whether the wider person backfill failed after the principal sync. */
  personPortraitBackfillFailed: boolean;
  /** Total rows written (base + titles + parties + portraits + birthdates + person backfill) — drives the freshness stamp. */
  totalRowsWritten: number;
  /** Whether `sources.last_sync_at` was stamped this run. */
  freshnessStamped: boolean;
  dryRun: boolean;
}

// Generic office names we are allowed to overwrite with a real P39 title. A
// hand-curated US/UK title (e.g. "Chancellor of the Exchequer") is never one
// of these, so it is never clobbered.
const GENERIC_OFFICE_NAMES = new Set(["Head of State", "Head of Government"]);

export const OFFICEHOLDER_QUERY = `
SELECT ?state ?stateLabel ?iso2 ?iso3 ?shortName
       ?headOfState ?headOfStateLabel ?hosStart ?hosRank
       ?headOfGov ?headOfGovLabel ?hogStart ?hogRank
WHERE {
  ?state wdt:P31 wd:Q3624078 .
  # Historical states (e.g. the Russian Empire, Q34266) also carry the
  # sovereign-state class but have a dissolution date. Without this filter a
  # dissolved state whose short name matches a current jurisdiction can
  # clobber its identity and roster.
  FILTER NOT EXISTS { ?state wdt:P576 ?dissolved . }
  OPTIONAL { ?state wdt:P297 ?iso2 . }
  OPTIONAL { ?state wdt:P298 ?iso3 . }
  OPTIONAL { ?state wdt:P1813 ?shortName . FILTER(LANG(?shortName) = "en") }
  OPTIONAL {
    ?state wdt:P35 ?headOfState .
    ?state p:P35 ?hosStatement .
    ?hosStatement ps:P35 ?headOfState .
    ?hosStatement wikibase:rank ?hosRank .
    OPTIONAL { ?hosStatement pq:P580 ?hosStart . }
    FILTER NOT EXISTS { ?hosStatement pq:P582 ?hosEnd . }
  }
  OPTIONAL {
    ?state wdt:P6 ?headOfGov .
    ?state p:P6 ?hogStatement .
    ?hogStatement ps:P6 ?headOfGov .
    ?hogStatement wikibase:rank ?hogRank .
    OPTIONAL { ?hogStatement pq:P580 ?hogStart . }
    FILTER NOT EXISTS { ?hogStatement pq:P582 ?hogEnd . }
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
`;

export type PrincipalOfficeholderRole =
  | "head_of_state"
  | "head_of_government";

export interface ResolvedOfficeholderCandidate {
  personQid: string;
  personName: string;
  startDate: string | null;
  rank: "preferred" | "normal";
}

export interface ResolvedOfficeholderState {
  stateQid: string;
  stateName: string;
  iso2: string | null;
  iso3: string | null;
  shortName: string | null;
  headOfState: ResolvedOfficeholderCandidate[];
  headOfGovernment: ResolvedOfficeholderCandidate[];
  ambiguousRoles: PrincipalOfficeholderRole[];
}

function statementRank(
  value: string | undefined,
): "preferred" | "normal" | "deprecated" {
  if (value?.endsWith("#PreferredRank")) return "preferred";
  if (value?.endsWith("#DeprecatedRank")) return "deprecated";
  return "normal";
}

function addCandidate(
  target: Map<string, ResolvedOfficeholderCandidate>,
  binding: SparqlBinding,
  role: "hos" | "hog",
) {
  const personValue =
    role === "hos" ? binding.headOfState?.value : binding.headOfGov?.value;
  if (!personValue) return;
  const rank = statementRank(
    role === "hos" ? binding.hosRank?.value : binding.hogRank?.value,
  );
  if (rank === "deprecated") return;
  const personQid = extractQid(personValue);
  const personName =
    (role === "hos"
      ? binding.headOfStateLabel?.value
      : binding.headOfGovLabel?.value) ?? personQid;
  const startDate =
    (role === "hos" ? binding.hosStart?.value : binding.hogStart?.value)
      ?.split("T")[0] ?? null;
  const candidate = { personQid, personName, startDate, rank };
  const current = target.get(personQid);
  if (
    !current ||
    (current.rank === "normal" && rank === "preferred") ||
    (current.rank === rank &&
      (candidate.startDate ?? "") > (current.startDate ?? ""))
  ) {
    target.set(personQid, candidate);
  }
}

function selectCurrentCandidates(
  candidates: Map<string, ResolvedOfficeholderCandidate>,
): {
  rows: ResolvedOfficeholderCandidate[];
  ambiguous: boolean;
} {
  const all = [...candidates.values()];
  const preferred = all.filter((row) => row.rank === "preferred");
  if (preferred.length) {
    return {
      rows: preferred.sort((a, b) =>
        a.personQid.localeCompare(b.personQid),
      ),
      ambiguous: false,
    };
  }
  if (all.length <= 1) {
    return {
      rows: all.sort((a, b) => a.personQid.localeCompare(b.personQid)),
      ambiguous: false,
    };
  }
  // A normal rank is neutral and does not assert currency. Multiple
  // un-ended normal statements are therefore unresolved source ambiguity,
  // not evidence of co-leadership.
  return { rows: [], ambiguous: true };
}

/**
 * Converts the SPARQL cross-product into one deterministic state record.
 * Preferred statements win; multiple preferred statements remain explicit
 * co-leadership. Multiple un-ended normal statements fail closed.
 */
export function resolveOfficeholderBindings(
  bindings: SparqlBinding[],
): ResolvedOfficeholderState[] {
  const states = new Map<
    string,
    {
      state: Omit<
        ResolvedOfficeholderState,
        "headOfState" | "headOfGovernment" | "ambiguousRoles"
      >;
      hos: Map<string, ResolvedOfficeholderCandidate>;
      hog: Map<string, ResolvedOfficeholderCandidate>;
    }
  >();
  for (const binding of bindings) {
    if (!binding.state?.value) continue;
    const stateQid = extractQid(binding.state.value);
    const row =
      states.get(stateQid) ??
      {
        state: {
          stateQid,
          stateName: binding.stateLabel?.value ?? stateQid,
          iso2: binding.iso2?.value ?? null,
          iso3: binding.iso3?.value ?? null,
          shortName: binding.shortName?.value ?? null,
        },
        hos: new Map<string, ResolvedOfficeholderCandidate>(),
        hog: new Map<string, ResolvedOfficeholderCandidate>(),
      };
    addCandidate(row.hos, binding, "hos");
    addCandidate(row.hog, binding, "hog");
    states.set(stateQid, row);
  }
  return [...states.values()]
    .map(({ state, hos, hog }) => {
      const headOfState = selectCurrentCandidates(hos);
      const headOfGovernment = selectCurrentCandidates(hog);
      return {
        ...state,
        headOfState: headOfState.rows,
        headOfGovernment: headOfGovernment.rows,
        ambiguousRoles: [
          ...(headOfState.ambiguous
            ? (["head_of_state"] as const)
            : []),
          ...(headOfGovernment.ambiguous
            ? (["head_of_government"] as const)
            : []),
        ],
      };
    })
    .sort((a, b) => a.stateQid.localeCompare(b.stateQid));
}

/** The title of each person's English Wikipedia article, and their labels in other languages. */
function personNamesQuery(qids: string[]): string {
  const values = qids.map((q) => `wd:${q}`).join(" ");
  return `
SELECT ?person ?title ?label WHERE {
  VALUES ?person { ${values} }
  {
    ?article schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
  } UNION {
    ?person rdfs:label ?label .
    FILTER(LANG(?label) IN (${COMPARED_LANGUAGES.map((language) => `"${language}"`).join(", ")}))
  }
}
`;
}

async function readPersonNames(qids: string[]): Promise<Map<string, PersonNames>> {
  const names = new Map<string, { title: string | null; labels: string[] }>();
  for (const batch of chunk(qids, 60)) {
    for (const { person, title, label } of await sparqlQuery(personNamesQuery(batch))) {
      const qid = extractQid(person.value);
      const own = names.get(qid) ?? { title: null, labels: [] };
      if (title) own.title = title.value;
      if (label) own.labels.push(label.value);
      names.set(qid, own);
    }
    await publisherPause(700);
  }
  return names;
}

/** Gives every officeholder a name the rest of the item bears out, and reports each label it does not use. */
export function withBelievedNames(
  states: readonly ResolvedOfficeholderState[],
  names: ReadonlyMap<string, PersonNames>,
  log: (line: string) => void = () => {},
): { states: ResolvedOfficeholderState[]; refused: number } {
  const refused = new Set<string>();
  const check = (stateName: string) => (candidate: ResolvedOfficeholderCandidate): ResolvedOfficeholderCandidate => {
    const { personQid, personName } = candidate;
    const known = names.get(personQid);
    if (!known || /^Q\d+$/.test(personName)) return candidate;
    const { name, refused: label } = believedName(personName, known);
    if (label === null) return candidate;
    if (!refused.has(personQid)) log(`! ${stateName}: English label "${label}" of ${personQid} refused; its Wikipedia title and other languages have "${name}", which is stored instead. The label needs a correction in Wikidata.`);
    refused.add(personQid);
    return { ...candidate, personName: name };
  };
  return {
    states: states.map((state) => ({
      ...state,
      headOfState: state.headOfState.map(check(state.stateName)),
      headOfGovernment: state.headOfGovernment.map(check(state.stateName)),
    })),
    refused: refused.size,
  };
}

const WIKIDATA_TO_SLUG: Record<string, string> = {
  "People's Republic of China": "china",
  "Democratic Republic of the Congo": "drc",
  "Republic of the Congo": "congo-brazzaville",
  "Myanmar": "burma",
  "Kingdom of the Netherlands": "netherlands",
  "Dominican Republic": "the-dominican",
  "State of Israel": "israel",
  "Kingdom of Denmark": "denmark",
  "Republic of Cabo Verde": "cabo-verde",
  "Czech Republic": "czechia",
  "Republic of Côte d'Ivoire": "c-te-d-ivoire",
  "Ivory Coast": "c-te-d-ivoire",
  "Côte d'Ivoire": "c-te-d-ivoire",
  "Türkiye": "turkiye",
  "Republic of Türkiye": "turkiye",
  "Eswatini": "eswatini",
  "Kingdom of Eswatini": "eswatini",
  "São Tomé and Príncipe": "sao-tome-and-principe",
  "Timor-Leste": "timor-leste",
  "Cape Verde": "cabo-verde",
  "Vatican City": "holy-see-vatican-city",
};

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function findJurisdiction(
  db: OfficeholderSyncDb,
  iso2: string | null,
  qid: string,
  name: string,
  shortName: string | null
) {
  if (iso2) {
    const byIso = await db
      .select({ id: jurisdictions.id })
      .from(jurisdictions)
      .where(eq(jurisdictions.iso2, iso2.toUpperCase()))
      .limit(1);
    if (byIso.length > 0) return byIso[0].id;
  }

  const byQid = await db
    .select({ id: jurisdictions.id })
    .from(jurisdictions)
    .where(eq(jurisdictions.wikidataQid, qid))
    .limit(1);
  if (byQid.length > 0) return byQid[0].id;

  const aliasSlug = WIKIDATA_TO_SLUG[name];
  if (aliasSlug) {
    const byAlias = await db
      .select({ id: jurisdictions.id })
      .from(jurisdictions)
      .where(eq(jurisdictions.slug, aliasSlug))
      .limit(1);
    if (byAlias.length > 0) return byAlias[0].id;
  }

  const slug = slugify(name);
  if (slug) {
    const bySlug = await db
      .select({ id: jurisdictions.id })
      .from(jurisdictions)
      .where(eq(jurisdictions.slug, slug))
      .limit(1);
    if (bySlug.length > 0) return bySlug[0].id;
  }

  if (shortName) {
    const shortSlug = slugify(shortName);
    if (shortSlug && shortSlug !== slug) {
      const byShortSlug = await db
        .select({ id: jurisdictions.id })
        .from(jurisdictions)
        .where(eq(jurisdictions.slug, shortSlug))
        .limit(1);
      if (byShortSlug.length > 0) return byShortSlug[0].id;
    }

    const byShortName = await db
      .select({ id: jurisdictions.id })
      .from(jurisdictions)
      .where(ilike(jurisdictions.name, shortName))
      .limit(1);
    if (byShortName.length > 0) return byShortName[0].id;
  }

  if (name) {
    const byName = await db
      .select({ id: jurisdictions.id })
      .from(jurisdictions)
      .where(ilike(jurisdictions.name, name))
      .limit(1);
    if (byName.length > 0) return byName[0].id;
  }

  // Substring match: check if DB name is contained in the Wikidata name
  if (name) {
    const byContains = await db
      .select({ id: jurisdictions.id, name: jurisdictions.name })
      .from(jurisdictions)
      .where(
        sql`${jurisdictions.type} = 'sovereign_state' AND LOWER(${name}) LIKE '%' || LOWER(${jurisdictions.name}) || '%'`
      )
      .limit(1);
    if (byContains.length > 0) return byContains[0].id;
  }

  return null;
}

const LABEL_LANG_PRIORITY = ["en", "mul", "la", "fr", "es", "de", "pt"];

async function resolveQidLabel(
  qid: string,
  log: (line: string) => void,
): Promise<string | null> {
  try {
    const langs = LABEL_LANG_PRIORITY.join("|");
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=labels&languages=${langs}&format=json`;
    const res = await fetchPublisher(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const labels = data.entities?.[qid]?.labels ?? {};
    for (const lang of LABEL_LANG_PRIORITY) {
      if (labels[lang]?.value) return labels[lang].value;
    }
  } catch (error) {
    // The name stays a QID and the next run retries it; say why in the log.
    log(
      `  ! ${qid} — label lookup failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
  return null;
}

async function upsertPerson(
  db: OfficeholderSyncDb,
  name: string,
  qid: string,
  writers: GovernmentEntityHistoryWriters,
  history: GovernmentEntityHistoryContext,
): Promise<string> {
  return writers.mutatePerson(db, {
    identityQid: qid,
    insertName: name,
    values: {
      ...(name.match(/^Q\d+$/) ? {} : { name }),
      wikidataQid: qid,
    },
    history,
  });
}

async function upsertBody(
  db: OfficeholderSyncDb,
  jurisdictionId: string,
  name: string,
  branch: string,
  writers: GovernmentEntityHistoryWriters,
  history: GovernmentEntityHistoryContext,
): Promise<string> {
  return writers.upsertBody(db, {
    jurisdictionId,
    name,
    bodyType: branch === "executive" ? "cabinet" : "parliament",
    branch,
    hierarchyLevel: 0,
    history,
  });
}

async function upsertOffice(
  db: OfficeholderSyncDb,
  bodyId: string,
  name: string,
  officeType: string,
  qid: string | undefined,
  writers: GovernmentEntityHistoryWriters,
  history: GovernmentEntityHistoryContext,
): Promise<string> {
  return writers.upsertOffice(db, {
    bodyId,
    name,
    officeType,
    isElected: true,
    wikidataQid: qid,
    identityMode: "office_type",
    history,
  });
}

async function upsertTerm(
  db: OfficeholderSyncDb,
  officeId: string,
  personId: string,
  startDate: string | null
): Promise<string> {
  // 1. If a term already exists for this (officeId, personId, startDate),
  //    just make sure it's marked current. Without this guard, every sync
  //    run was inserting a fresh duplicate row — that's how Nigeria ended
  //    up with 16 Tinubu rows (8 sync runs × 2 offices). See
  //    .claude/rules/memory-decisions.md for the data-cleanup note.
  const existing = await db
    .select({ id: terms.id, isCurrent: terms.isCurrent })
    .from(terms)
    .where(
      sql`${terms.officeId} = ${officeId} AND ${terms.personId} = ${personId} AND ${terms.startDate} IS NOT DISTINCT FROM ${startDate}`
    )
    .limit(1);

  // 2. Keep the matching term current. Other current terms are reconciled
  //    only after the complete source candidate set for this jurisdiction and
  //    role has been resolved; deactivating here would erase legitimate
  //    multiple-preferred co-leadership.
  if (existing.length > 0) {
    if (!existing[0].isCurrent) {
      await db
        .update(terms)
        .set({ isCurrent: true })
        .where(eq(terms.id, existing[0].id));
    }
    return existing[0].id;
  }

  const inserted = await db.insert(terms).values({
    officeId, personId, startDate, isCurrent: true,
  }).returning({ id: terms.id });
  return inserted[0].id;
}

async function retireUnselectedPrincipalTerms(
  db: OfficeholderSyncDb,
  jurisdictionId: string,
  officeType: PrincipalOfficeholderRole,
  selectedTermIds: string[],
): Promise<number> {
  const scope = sql`${terms.officeId} IN (
    SELECT ${offices.id}
    FROM ${offices}
    INNER JOIN ${governmentBodies}
      ON ${offices.bodyId} = ${governmentBodies.id}
    WHERE ${governmentBodies.jurisdictionId} = ${jurisdictionId}
      AND ${offices.officeType} = ${officeType}
  )`;
  const retired = await db
    .update(terms)
    .set({ isCurrent: false })
    .where(
      and(
        eq(terms.isCurrent, true),
        scope,
        selectedTermIds.length
          ? notInArray(terms.id, selectedTermIds)
          : undefined,
      ),
    )
    .returning({ id: terms.id });
  return retired.length;
}

async function upsertStatement(
  db: OfficeholderSyncDb,
  termId: string,
  predicate: string,
  objectValue: string,
  stateQid: string,
  now: Date = new Date(),
) {
  const sourceUrl = `https://www.wikidata.org/wiki/${stateQid}`;
  // Same pattern as upsertTerm — without this guard the statements table
  // accumulated 8× duplicates per officeholder across sync runs.
  const existing = await db
    .select({
      id: statements.id,
      objectValue: statements.objectValue,
      sourceUrl: statements.sourceUrl,
      sourceLicense: statements.sourceLicense,
      retrievedAt: statements.retrievedAt,
    })
    .from(statements)
    .where(
      sql`${statements.subjectTable} = ${"terms"} AND ${statements.subjectId} = ${termId} AND ${statements.predicate} = ${predicate} AND ${statements.sourceId} = ${"wikidata"}`
    )
    .limit(1);

  if (existing.length > 0) {
    const row = existing[0];
    const unchanged =
      row.objectValue === objectValue &&
      row.sourceUrl === sourceUrl &&
      row.sourceLicense === "CC0";
    if (unchanged && !shouldRenewRetrievedAt(row.retrievedAt, now)) {
      return;
    }
    await db
      .update(statements)
      .set({
        objectValue,
        sourceId: "wikidata",
        sourceUrl,
        sourceLicense: "CC0",
        retrievedAt: now,
      })
      .where(eq(statements.id, row.id));
    return;
  }

  await db.insert(statements).values({
    subjectTable: "terms",
    subjectId: termId,
    predicate,
    objectValue,
    sourceId: "wikidata",
    sourceUrl,
    sourceLicense: "CC0",
    retrievedAt: now,
  });
}

// ─── P1 + P3 enrichment: real office titles (P39) and party (P102) ──────────
//
// Keyed on the person Q-IDs already stored on `persons`, this pass fetches:
//   - the person's current "position held" (P39) statements and picks the one
//     that is the head-of-state / head-of-government office FOR THAT COUNTRY,
//     using the position label → `offices.name` (replacing the generic string);
//   - the person's "member of political party" (P102) of today, by the rule in
//     `party-membership.ts` → `terms.partyName`,
//     plus the party color (P462→P465) → `terms.partyColor`, with a fallback to
//     a matching `legislature_parties` color by exact (country, name) match.
//
// Honest-data posture: when no plausible head-title P39 resolves we KEEP the
// generic office name (never invent a title); when no party resolves we leave
// it null. Nothing is fabricated.

const Q_HEAD_OF_STATE = "Q48352";
const Q_HEAD_OF_GOVERNMENT = "Q2285706";

interface PositionMeta {
  label: string;
  juris: string | null; // P1001 applies-to-jurisdiction
  of: string | null; // P642 "of"
  country: string | null; // P17 country
  isHoS: boolean; // P279* head of state
  isHoG: boolean; // P279* head of government
}

/** The memberships of each person as `currentParty` reads them, and the color of each party that has one. */
export function readMemberships(bindings: readonly SparqlBinding[]): { memberships: Map<string, PartyMembership[]>; colors: Map<string, string> } {
  const memberships = new Map<string, PartyMembership[]>();
  const colors = new Map<string, string>();
  for (const { person, party, partyLabel, color, rank, start, end, partyEnd } of bindings) {
    if (statementRank(rank?.value) === "deprecated") continue;
    const qid = extractQid(person.value);
    const name = partyLabel?.value ?? extractQid(party.value);
    if (color && !colors.has(name)) colors.set(name, `#${color.value}`);
    memberships.set(qid, [
      ...(memberships.get(qid) ?? []),
      {
        party: name,
        ...(statementRank(rank?.value) === "preferred" ? { preferred: true } : null),
        // A start whose day nobody knows says nothing of which came last.
        ...(parseWikidataDate(start?.value) ? { from: parseWikidataDate(start.value)! } : null),
        // An end whose day nobody knows is an end.
        ...(end ? { until: parseWikidataDate(end.value) ?? "unknown" } : null),
        ...(partyEnd && parseWikidataDate(partyEnd.value) ? { partyEnded: parseWikidataDate(partyEnd.value)! } : null),
      },
    ]);
  }
  return { memberships, colors };
}

/**
 * What to store as somebody's party, or null where the stored one stands. A
 * stored party that Wikidata no longer gives as today's is replaced, and
 * cleared where Wikidata does not say which one is. One that Wikidata never
 * had came from elsewhere and is only replaced by a known one.
 */
export function partyChange(stored: string | null, memberships: readonly PartyMembership[], today: string, hasSeats: (party: string) => boolean): { party: string | null } | null {
  const party = currentParty(memberships, today, hasSeats);
  // A party without a name in English cannot be printed.
  if (party !== null && /^Q\d+$/.test(party)) return null;
  if (party === stored) return null;
  return party !== null || memberships.some((membership) => membership.party === stored) ? { party } : null;
}

/** A generic "Head of State of X" label — real but less specific; deprioritise. */
function isGenericPositionLabel(label: string): boolean {
  return /^head of (state|government)\b/i.test(label.trim());
}

// Label patterns for genuine head-of-state / head-of-government offices. The
// P279* role-class check is incomplete on Wikidata (e.g. "Prime Minister of
// India" is not modelled as a head-of-government subclass), so we also accept
// a head-title label. Conversely, a jurisdiction-matched but non-head P39
// (e.g. "member of the Grand and General Council") must NOT become the office
// title — this gate blocks that.
const HEAD_TITLE_RE =
  /\b(president|prime minister|premier|chancellor|king|queen|monarch|emir|amir|sultan|emperor|empress|pope|supreme leader|captain regent|governor[- ]general|chair(man|person|woman)? of the (presidency|council of ministers|state council|sovereignty council|presidential council)|co[- ]?prince|grand duke|grand duchess|sovereign prince|prince of|head of (state|government)|chief executive|state counsellor|paramount|yang di-?pertuan)\b/i;

function looksLikeHeadTitle(label: string): boolean {
  return HEAD_TITLE_RE.test(label);
}

/** Current (P582-absent) P39 positions per person. */
function personPositionsQuery(qids: string[]): string {
  const values = qids.map((q) => `wd:${q}`).join(" ");
  return `
SELECT ?person ?position WHERE {
  VALUES ?person { ${values} }
  ?person p:P39 ?st .
  ?st ps:P39 ?position .
  FILTER NOT EXISTS { ?st pq:P582 ?end . }
}
`;
}

/** Metadata + HoS/HoG class for a batch of position items. */
function positionMetaQuery(qids: string[]): string {
  const values = qids.map((q) => `wd:${q}`).join(" ");
  return `
SELECT ?position ?positionLabel ?juris ?of ?country ?isHoS ?isHoG WHERE {
  VALUES ?position { ${values} }
  OPTIONAL { ?position wdt:P1001 ?juris . }
  OPTIONAL { ?position wdt:P642 ?of . }
  OPTIONAL { ?position wdt:P17 ?country . }
  BIND(EXISTS { ?position wdt:P279* wd:${Q_HEAD_OF_STATE} } AS ?isHoS)
  BIND(EXISTS { ?position wdt:P279* wd:${Q_HEAD_OF_GOVERNMENT} } AS ?isHoG)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
`;
}

/** Every party membership with what tells whether it is of today, and the party's color. */
function partyQuery(qids: string[]): string {
  const values = qids.map((q) => `wd:${q}`).join(" ");
  return `
SELECT ?person ?party ?partyLabel ?color ?rank ?start ?end ?partyEnd WHERE {
  VALUES ?person { ${values} }
  ?person p:P102 ?st .
  ?st ps:P102 ?party ; wikibase:rank ?rank .
  OPTIONAL { ?st pq:P580 ?start . }
  OPTIONAL { ?st pq:P582 ?end . }
  OPTIONAL { ?party wdt:P576 ?partyEnd . }
  OPTIONAL { ?party wdt:P462 ?ce . ?ce wdt:P465 ?color . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
`;
}

// ─── P2 enrichment: portraits (P18) + birthdates (P569) ─────────────────────
//
// Keyed on the same person Q-IDs, this pass fetches:
//   - P18 image → the Commons FILE NAME (stored in `persons.photo_url` as a bare
//     filename, NOT a URL). The leader card renders it via `wikimediaUrl(file,
//     ~200)` — the hotlink-the-Wikimedia-CDN approach the country galleries
//     already use — so the monthly cron refreshes portraits with NO local files.
//   - the Commons file's own license + author (via the Commons `imageinfo`
//     `extmetadata`, exactly like `sync-country-galleries.ts`). Image files are
//     CC-BY-SA / PD / open-gov, NOT CC0, so each portrait carries per-file
//     attribution → `persons.photo_license` + `persons.photo_credit`.
//   - P569 date of birth → `persons.date_of_birth`.
//
// Honest-data posture: a portrait is proposed ONLY when the Commons file's
// license is genuinely free (PD / any CC / recognised open-government licence).
// A non-free or unreadable license is SKIPPED → the person keeps the monogram.
// A missing DOB stays null. Nothing is fabricated or hotlinked without credit.
//
// The low-level media plumbing — `mediaQuery` (SPARQL P18/P569), the Commons
// `commonsFileFromUrl` / `commonsLicenseIsFree` free-license filter, and the
// batched `fetchCommonsFileMeta` imageinfo/extmetadata license+author fetch —
// now lives in the SHARED `@/lib/factbook/person-portraits` module (imported
// above) so this officeholder sync and the wider `enrich-person-portraits`
// backfill call ONE implementation. This sync's behaviour is unchanged.

interface EnrichmentRow {
  jurisdictionId: string;
  country: string;
  countryQid: string | null;
  bodyId: string;
  officeId: string;
  officeType: "head_of_state" | "head_of_government";
  officeName: string;
  personId: string;
  personName: string;
  personQid: string | null;
  termId: string | null;
  partyName: string | null;
  // Current person-level media state (drives idempotent portrait/DOB updates).
  hasPhoto: boolean;
  currentPhotoFile: string | null;
  currentDob: string | null;
}

interface ProposedTitle {
  country: string;
  role: string;
  bodyId: string;
  officeId: string;
  oldName: string;
  newName: string;
  positionQid: string;
}

interface ProposedParty {
  country: string;
  person: string;
  role: string;
  termId: string | null;
  /** What was stored. */
  replaced: string | null;
  /** Null clears a stored party that is not known to be today's. */
  party: string | null;
  color: string | null;
  colorSource: "wikidata" | "legislature_parties" | "none";
}

interface ProposedPortrait {
  country: string;
  person: string;
  role: string;
  personId: string;
  /** Commons file name (bare, no "File:" prefix) — rendered via wikimediaUrl. */
  file: string;
  license: string;
  credit: string;
  /** True when the person already had this exact file (no-op on apply). */
  unchanged: boolean;
}

interface ProposedBirthdate {
  country: string;
  person: string;
  role: string;
  personId: string;
  dob: string; // ISO yyyy-mm-dd
  unchanged: boolean;
}

/** A P18 image that was found but NOT proposed (non-free / unreadable license). */
interface SkippedPortrait {
  country: string;
  person: string;
  file: string;
  license: string;
}

export interface EnrichmentPlan {
  titles: ProposedTitle[];
  parties: ProposedParty[];
  portraits: ProposedPortrait[];
  birthdates: ProposedBirthdate[];
  skippedPortraits: SkippedPortrait[];
  noImage: { country: string; role: string; person: string; qid: string | null }[];
  stayGeneric: { country: string; role: string; person: string; qid: string | null }[];
  stats: {
    spineRows: number;
    titleResolved: number;
    titleStaysGeneric: number;
    partiesConsidered: number;
    partyResolved: number;
    partyCleared: number;
    colorFromWikidata: number;
    colorFromLegislature: number;
    colorMissing: number;
    // Media (P18 + P569)
    mediaPersons: number;
    portraitFound: number;
    portraitFree: number;
    portraitSkippedNonFree: number;
    portraitNoImage: number;
    portraitAlreadyCurrent: number;
    dobFound: number;
    dobAlreadyCurrent: number;
  };
}

/**
 * Compute the full proposed title + party change set from Wikidata, keyed on
 * the person Q-IDs already stored. Pure read — fetches from Wikidata + reads
 * the legislature_parties color dictionary; writes NOTHING.
 */
export async function computeEnrichmentPlan(
  db: OfficeholderSyncDb = sharedDb,
  log: (line: string) => void = () => {}
): Promise<EnrichmentPlan> {
  // Spine: every current term on a generic-named head_of_state/head_of_government
  // office, with the person Q-ID and the country Q-ID.
  // NOTE: the title enrichment only touches STILL-GENERIC offices, but the
  // media (portrait + DOB) enrichment applies to EVERY current head-of-state /
  // head-of-government person regardless of whether their office name is still
  // generic. So the spine intentionally does NOT filter on o.name here; the
  // title step re-checks GENERIC_OFFICE_NAMES per row.
  const spineRows = (await db.execute(sql`
    SELECT j.id AS jurisdiction_id, j.name AS country, j.wikidata_qid AS country_qid,
           gb.id AS body_id, o.id AS office_id, o.office_type, o.name AS office_name,
           p.id AS person_id, p.name AS person_name, p.wikidata_qid AS person_qid,
           p.photo_url AS current_photo, p.date_of_birth AS current_dob,
           t.id AS term_id, t.party_name AS party_name
    FROM terms t
    JOIN offices o ON t.office_id = o.id
    JOIN government_bodies gb ON o.body_id = gb.id
    JOIN jurisdictions j ON gb.jurisdiction_id = j.id
    JOIN persons p ON t.person_id = p.id
    WHERE t.is_current = true
      AND o.office_type IN ('head_of_state','head_of_government')
    ORDER BY j.name, o.office_type
  `)) as unknown as {
    rows?: Record<string, unknown>[];
  };
  const rawRows = (spineRows.rows ?? (spineRows as unknown as Record<string, unknown>[])) as Record<string, unknown>[];
  const spine: EnrichmentRow[] = rawRows.map((r) => ({
    jurisdictionId: String(r.jurisdiction_id),
    country: String(r.country),
    countryQid: r.country_qid ? String(r.country_qid) : null,
    bodyId: String(r.body_id),
    officeId: String(r.office_id),
    officeType: String(r.office_type) as "head_of_state" | "head_of_government",
    officeName: String(r.office_name),
    personId: String(r.person_id),
    personName: String(r.person_name),
    personQid: r.person_qid ? String(r.person_qid) : null,
    termId: r.term_id ? String(r.term_id) : null,
    partyName: r.party_name != null ? String(r.party_name) : null,
    hasPhoto: r.current_photo != null,
    currentPhotoFile: r.current_photo != null ? String(r.current_photo) : null,
    currentDob: r.current_dob != null ? String(r.current_dob).split("T")[0] : null,
  }));

  const personQids = [
    ...new Set(spine.map((r) => r.personQid).filter((q): q is string => Boolean(q))),
  ];
  log(
    `Enrichment spine: ${spine.length} generic offices, ${personQids.length} distinct person Q-IDs`
  );

  // 1. Current P39 positions per person.
  const personPositions = new Map<string, string[]>();
  for (const batch of chunk(personQids, 50)) {
    const bindings = await sparqlQuery(personPositionsQuery(batch));
    for (const b of bindings) {
      const person = extractQid(b.person.value);
      const position = extractQid(b.position.value);
      const arr = personPositions.get(person) ?? [];
      arr.push(position);
      personPositions.set(person, arr);
    }
    await publisherPause(800);
  }
  const allPositions = [...new Set([...personPositions.values()].flat())];
  log(`  fetched ${allPositions.length} distinct candidate positions`);

  // 2. Position metadata + role class.
  const posMeta = new Map<string, PositionMeta>();
  for (const batch of chunk(allPositions, 60)) {
    const bindings = await sparqlQuery(positionMetaQuery(batch));
    for (const b of bindings) {
      const position = extractQid(b.position.value);
      const meta: PositionMeta =
        posMeta.get(position) ?? {
          label: b.positionLabel?.value ?? position,
          juris: null,
          of: null,
          country: null,
          isHoS: false,
          isHoG: false,
        };
      if (b.juris && !meta.juris) meta.juris = extractQid(b.juris.value);
      if (b.of && !meta.of) meta.of = extractQid(b.of.value);
      if (b.country && !meta.country) meta.country = extractQid(b.country.value);
      meta.isHoS = meta.isHoS || b.isHoS?.value === "true";
      meta.isHoG = meta.isHoG || b.isHoG?.value === "true";
      posMeta.set(position, meta);
    }
    await publisherPause(800);
  }

  // 3. Every party of each person, and the color of each party.
  const partyBindings: SparqlBinding[] = [];
  for (const batch of chunk(personQids, 50)) {
    partyBindings.push(...(await sparqlQuery(partyQuery(batch))));
    await publisherPause(800);
  }
  const { memberships, colors } = readMemberships(partyBindings);

  // 4. legislature_parties color dictionary, keyed (jurisdictionId, lower(name)).
  //    Exact-name match only — fuzzy matching risks assigning the wrong colour,
  //    which would violate the honest-data posture.
  const legColorRows = await db
    .select({
      jurisdictionId: governmentBodies.jurisdictionId,
      partyName: legislatureParties.partyName,
      partyColor: legislatureParties.partyColor,
    })
    .from(legislatureParties)
    .innerJoin(
      governmentBodies,
      eq(legislatureParties.bodyId, governmentBodies.id)
    )
    .where(eq(legislatureParties.isCurrent, true));
  const legColor = new Map<string, string>();
  const seated = new Set<string>();
  for (const r of legColorRows) {
    seated.add(`${r.jurisdictionId}|${r.partyName.toLowerCase()}`);
    seated.add(`${r.jurisdictionId}|${r.partyName.replace(/\s*\([^)]*\)$/, "").toLowerCase()}`);
    if (r.partyColor) {
      legColor.set(`${r.jurisdictionId}|${r.partyName.toLowerCase()}`, r.partyColor);
    }
  }

  // 5. Media: P18 portrait (Commons file) + P569 birthdate per person.
  //    Read-only — fetches Wikidata (SPARQL) then Commons (imageinfo) for the
  //    per-file license/author. Writes NOTHING.
  const imageFileByPerson = new Map<string, string>(); // personQid → commons filename
  const dobByPerson = new Map<string, string>(); // personQid → yyyy-mm-dd
  for (const batch of chunk(personQids, 60)) {
    const bindings = await sparqlQuery(mediaQuery(batch));
    for (const b of bindings) {
      const person = extractQid(b.person.value);
      if (b.image?.value) {
        const file = commonsFileFromUrl(b.image.value);
        if (file && !imageFileByPerson.has(person)) imageFileByPerson.set(person, file);
      }
      if (!dobByPerson.has(person)) {
        // Guard against P569 "some value" blank-node snaks (a genid URI, not a
        // date) — writing that to a `date` column throws. See parseWikidataDate.
        const dob = parseWikidataDate(b.dob?.value);
        if (dob) dobByPerson.set(person, dob);
      }
    }
    await publisherPause(700);
  }
  const distinctFiles = [...new Set(imageFileByPerson.values())];
  log(
    `  media: ${imageFileByPerson.size} portraits, ${dobByPerson.size} birthdates; fetching Commons license for ${distinctFiles.length} files`,
  );
  const fileMeta = await fetchCommonsFileMeta(distinctFiles);

  // ── Title selection ────────────────────────────────────────────────────────
  function chooseTitle(row: EnrichmentRow): { title: string; positionQid: string } | null {
    if (!row.personQid) return null;
    const positions = personPositions.get(row.personQid) ?? [];
    const wantHoS = row.officeType === "head_of_state";
    type Cand = { position: string; meta: PositionMeta; score: number };
    const cands: Cand[] = [];
    for (const position of positions) {
      const meta = posMeta.get(position);
      if (!meta) continue;
      const roleClassMatch = wantHoS ? meta.isHoS : meta.isHoG;
      const roleClassAny = meta.isHoS || meta.isHoG;
      const headTitle = looksLikeHeadTitle(meta.label);
      const jurisMatch =
        (!!row.countryQid && meta.juris === row.countryQid) ||
        (!!row.countryQid && meta.of === row.countryQid) ||
        (!!row.countryQid && meta.country === row.countryQid);
      const headLike = roleClassMatch || headTitle;
      let score = 0;
      if (jurisMatch) score += 10;
      if (roleClassMatch) score += 5;
      if (headTitle) score += 3;
      else if (roleClassAny && !roleClassMatch) score -= 8; // wrong role-class
      if (!isGenericPositionLabel(meta.label)) score += 2;
      // Gate: must read as a head office AND either match this country's
      // jurisdiction, or be a bare country-agnostic head title.
      const eligible =
        headLike &&
        (jurisMatch || (!meta.juris && !meta.of && !meta.country));
      if (eligible) cands.push({ position, meta, score });
    }
    if (cands.length === 0) return null;
    cands.sort(
      (a, b) => b.score - a.score || a.meta.label.length - b.meta.label.length
    );
    const best = cands[0];
    if (/^Q\d+$/.test(best.meta.label)) return null;
    return { title: best.meta.label, positionQid: best.position };
  }

  // ── Assemble the plan ────────────────────────────────────────────────────────
  const plan: EnrichmentPlan = {
    titles: [],
    parties: [],
    portraits: [],
    birthdates: [],
    skippedPortraits: [],
    noImage: [],
    stayGeneric: [],
    stats: {
      spineRows: spine.length,
      titleResolved: 0,
      titleStaysGeneric: 0,
      partiesConsidered: 0,
      partyResolved: 0,
      partyCleared: 0,
      colorFromWikidata: 0,
      colorFromLegislature: 0,
      colorMissing: 0,
      mediaPersons: 0,
      portraitFound: 0,
      portraitFree: 0,
      portraitSkippedNonFree: 0,
      portraitNoImage: 0,
      portraitAlreadyCurrent: 0,
      dobFound: 0,
      dobAlreadyCurrent: 0,
    },
  };

  // De-dup media proposals per person (a person can hold two principal offices
  // — one card, one photo/dob).
  const mediaSeen = new Set<string>();

  for (const row of spine) {
    // TITLE — only propose when the office name is still a generic string.
    if (GENERIC_OFFICE_NAMES.has(row.officeName)) {
      const chosen = chooseTitle(row);
      if (chosen) {
        plan.stats.titleResolved++;
        plan.titles.push({
          country: row.country,
          role: row.officeType,
          bodyId: row.bodyId,
          officeId: row.officeId,
          oldName: row.officeName,
          newName: chosen.title,
          positionQid: chosen.positionQid,
        });
      } else {
        plan.stats.titleStaysGeneric++;
        plan.stayGeneric.push({
          country: row.country,
          role: row.officeType,
          person: row.personName,
          qid: row.personQid,
        });
      }
    }

    // PARTY — the one of today, in place of whatever is stored.
    if (row.personQid) {
      const change = partyChange(row.partyName, memberships.get(row.personQid) ?? [], new Date().toISOString().slice(0, 10), (party) => seated.has(`${row.jurisdictionId}|${party.toLowerCase()}`));
      plan.stats.partiesConsidered++;
      if (change) {
        const { party } = change;
        let color = party === null ? null : (colors.get(party) ?? null);
        let colorSource: ProposedParty["colorSource"] = "none";
        if (party === null) {
          plan.stats.partyCleared++;
        } else {
          plan.stats.partyResolved++;
          if (color) {
            colorSource = "wikidata";
            plan.stats.colorFromWikidata++;
          } else {
            const legc = legColor.get(
              `${row.jurisdictionId}|${party.toLowerCase()}`
            );
            if (legc) {
              color = legc;
              colorSource = "legislature_parties";
              plan.stats.colorFromLegislature++;
            } else {
              plan.stats.colorMissing++;
            }
          }
        }
        plan.parties.push({
          country: row.country,
          person: row.personName,
          role: row.officeType,
          termId: row.termId,
          replaced: row.partyName,
          party,
          color,
          colorSource,
        });
      }
    }

    // MEDIA — portrait (P18) + birthdate (P569). Person-keyed, de-duped so a
    // dual-office holder is proposed once. Applies to every current principal
    // officeholder (not just still-generic offices).
    if (row.personQid && !mediaSeen.has(row.personId)) {
      mediaSeen.add(row.personId);
      plan.stats.mediaPersons++;

      // Birthdate (P569).
      const dob = dobByPerson.get(row.personQid);
      if (dob) {
        plan.stats.dobFound++;
        if (row.currentDob === dob) {
          plan.stats.dobAlreadyCurrent++;
        }
        plan.birthdates.push({
          country: row.country,
          person: row.personName,
          role: row.officeType,
          personId: row.personId,
          dob,
          unchanged: row.currentDob === dob,
        });
      }

      // Portrait (P18) — propose ONLY when the Commons license is genuinely
      // free. Non-free / unreadable → skip (keep monogram). Never hotlink
      // without capturing per-file credit.
      const file = imageFileByPerson.get(row.personQid);
      if (!file) {
        plan.stats.portraitNoImage++;
        plan.noImage.push({
          country: row.country,
          role: row.officeType,
          person: row.personName,
          qid: row.personQid,
        });
      } else {
        plan.stats.portraitFound++;
        const meta = fileMeta.get(file);
        const license = meta?.license ?? "unknown";
        if (commonsLicenseIsFree(license)) {
          plan.stats.portraitFree++;
          const unchanged = row.currentPhotoFile === file;
          if (unchanged) plan.stats.portraitAlreadyCurrent++;
          plan.portraits.push({
            country: row.country,
            person: row.personName,
            role: row.officeType,
            personId: row.personId,
            file,
            license,
            credit: meta?.credit ?? "Wikimedia Commons",
            unchanged,
          });
        } else {
          plan.stats.portraitSkippedNonFree++;
          plan.skippedPortraits.push({
            country: row.country,
            person: row.personName,
            file,
            license,
          });
        }
      }
    }
  }

  return plan;
}

/** Pretty-print the enrichment plan (dry-run report / apply summary). */
export function reportEnrichmentPlan(
  plan: EnrichmentPlan,
  log: (line: string) => void = (line) => console.log(line)
): void {
  const s = plan.stats;
  log("\n========================================================");
  log("  DRY RUN — proposed government/leadership enrichment");
  log("  (NOTHING written to the database)");
  log("========================================================\n");

  log("COVERAGE");
  log(`  Generic-title offices in scope:     ${s.spineRows}`);
  log(
    `  → would get a REAL title (P39):     ${s.titleResolved} (${Math.round(
      (s.titleResolved / s.spineRows) * 100
    )}%)`
  );
  log(`  → stay generic (no head-title P39): ${s.titleStaysGeneric} (kept honest)`);
  log(`  Parties considered:                 ${s.partiesConsidered}`);
  log(`  → stored party cleared (undecided):  ${s.partyCleared}`);
  log(`  → would get a party (P102):          ${s.partyResolved}`);
  log(`     · with colour from Wikidata:     ${s.colorFromWikidata}`);
  log(`     · with colour from legislature:  ${s.colorFromLegislature}`);
  log(`     · party name only, no colour:    ${s.colorMissing}`);

  const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
  log("\nMEDIA COVERAGE (P18 portrait + P569 birthdate, current officeholders)");
  log(`  Current officeholder persons:       ${s.mediaPersons}`);
  log(
    `  → have a P18 portrait on Wikidata:  ${s.portraitFound} (${pct(
      s.portraitFound,
      s.mediaPersons,
    )}%)`,
  );
  log(
    `     · with a FREE Commons license:   ${s.portraitFree} (would render as a portrait)`,
  );
  log(
    `     · non-free / unreadable license: ${s.portraitSkippedNonFree} (SKIPPED — stays monogram)`,
  );
  log(`     · already current (no-op):       ${s.portraitAlreadyCurrent}`);
  log(`  → NO P18 image (stays monogram):    ${s.portraitNoImage}`);
  log(
    `  → have a P569 birthdate:            ${s.dobFound} (${pct(
      s.dobFound,
      s.mediaPersons,
    )}%)  [${s.dobAlreadyCurrent} already current]`,
  );

  const sample = <T,>(arr: T[], n: number): T[] => arr.slice(0, n);

  log("\nTITLE SAMPLE (country · role · old → proposed)");
  for (const t of sample(plan.titles, 30)) {
    log(
      `  ${t.country} · ${t.role} · "${t.oldName}" → "${t.newName}"  (${t.positionQid})`
    );
  }

  log("\nPARTIES REPLACED OR CLEARED (country · officeholder · stored → proposed)");
  for (const p of plan.parties.filter(({ replaced }) => replaced !== null)) {
    log(`  ${p.country} · ${p.person} · ${p.replaced} → ${p.party ?? "none, because the record does not say which"}`);
  }

  log("\nPARTY SAMPLE (country · officeholder · party · colour)");
  for (const p of sample(
    plan.parties.filter((p) => p.color),
    18
  )) {
    log(`  ${p.country} · ${p.person} · ${p.party} · ${p.color} [${p.colorSource}]`);
  }
  const noColorParties = plan.parties.filter((p) => p.party !== null && !p.color);
  log(
    `  …and ${noColorParties.length} parties with a name but NO colour (renders as a label, no dot). e.g.:`
  );
  for (const p of sample(noColorParties, 6)) {
    log(`    ${p.country} · ${p.person} · ${p.party} (no colour)`);
  }

  log("\nSTAY-GENERIC SAMPLE (no head-title P39 → name kept generic)");
  for (const g of sample(plan.stayGeneric, 12)) {
    log(`  ${g.country} · ${g.role} · ${g.person} (${g.qid ?? "no qid"})`);
  }

  log("\nPORTRAIT SAMPLE (leader · country · role · Commons file · license · credit)");
  for (const p of sample(plan.portraits, 15)) {
    log(`  ${p.person} · ${p.country} · ${p.role}`);
    log(`      file:    ${p.file}`);
    log(`      license: ${p.license}   credit: ${p.credit}`);
  }

  log("\nBIRTHDATE SAMPLE (leader · country · P569)");
  for (const b of sample(plan.birthdates, 12)) {
    log(`  ${b.person} · ${b.country} · ${b.dob}`);
  }

  if (plan.skippedPortraits.length > 0) {
    log(
      `\nSKIPPED PORTRAITS (non-free / unreadable license → stays monogram): ${plan.skippedPortraits.length}`,
    );
    for (const p of sample(plan.skippedPortraits, 10)) {
      log(`  ${p.license} — ${p.person} (${p.country}) — ${p.file}`);
    }
  }

  log(
    `\nNO-IMAGE (no free portrait → stays monogram): ${plan.noImage.length}`,
  );
  for (const g of sample(plan.noImage, 12)) {
    log(`  ${g.country} · ${g.role} · ${g.person}`);
  }

  log(
    "\nSchema note: portraits store the Commons FILE NAME in persons.photo_url",
  );
  log(
    "  (rendered via wikimediaUrl, hotlink-the-CDN — no local files); birthdate →",
  );
  log(
    "  persons.date_of_birth; per-file credit → persons.photo_license + persons.photo_credit",
  );
  log("  (additive nullable columns). On APPLY, provenance is stamped via");
  log('  markSourcesSynced("wikidata"). Re-run without --dry-run to apply.\n');
}

/**
 * Run the FULL officeholder refresh: the base head-of-state / head-of-government
 * spine sync, unresolved-QID name resolution, AND the P39 title + P102/colour
 * party enrichment apply step — then stamp `sources.last_sync_at` via
 * `markSourcesSynced("wikidata", …)` (only when rows were written).
 *
 * This is the single implementation shared by the CLI script and the cron
 * route. It hits Wikidata (SPARQL + entity API) and takes ~10 minutes.
 */
export async function syncFactbookOfficeholders(
  options: OfficeholderSyncOptions = {}
): Promise<OfficeholderSyncSummary> {
  const db = options.db ?? sharedDb;
  const log = options.onProgress ?? (() => {});
  const writers = options.entityWriters ?? governmentEntityHistoryWriters;
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();

  log("=== Wikidata Officeholder Sync ===");
  log("Querying Wikidata SPARQL endpoint...");

  const bindings =
    options.bindings ?? (await sparqlQuery(OFFICEHOLDER_QUERY));
  log(`Got ${bindings.length} results`);
  if (bindings.length === 0) {
    throw new Error(
      "Wikidata officeholder primary feed returned no usable bindings",
    );
  }
  const readStates = resolveOfficeholderBindings(bindings);
  const personNames = options.personNames ?? (await readPersonNames([...new Set(readStates.flatMap(({ headOfState, headOfGovernment }) => [...headOfState, ...headOfGovernment].map(({ personQid }) => personQid)))]));
  const { states: resolvedStates, refused: labelsRefused } = withBelievedNames(readStates, personNames, log);
  if (
    !resolvedStates.some(
      (state) =>
        state.headOfState.length > 0 ||
        state.headOfGovernment.length > 0,
    )
  ) {
    throw new Error(
      "Wikidata officeholder primary feed returned no usable leadership bindings",
    );
  }
  const atlasReleaseId = options.dryRun
    ? null
    : resolveAtlasReleaseId(options.atlasReleaseId);
  const history: GovernmentEntityHistoryContext | null = atlasReleaseId
    ? {
        changeKind: "routine_refresh",
        reason: "Wikidata officeholder source refresh",
        methodologyVersion: "wikidata-officeholder-sync/v1",
        releaseId: atlasReleaseId,
      }
    : null;

  let synced = 0;
  let skipped = 0;
  let retiredTerms = 0;

  for (const state of resolvedStates) {
    const {
      stateQid,
      stateName,
      iso2,
      iso3,
      shortName,
      headOfState,
      headOfGovernment,
    } = state;

    const jurisdictionId = await (options.findJurisdictionId ?? findJurisdiction)(
      db,
      iso2,
      stateQid,
      stateName,
      shortName
    );
    if (!jurisdictionId) {
      skipped++;
      if (headOfState.length || headOfGovernment.length) {
        log(`! Skipped ${stateName} (${stateQid}) — no DB match, has leadership data`);
      }
      continue;
    }

    for (const role of state.ambiguousRoles) {
      log(
        `! ${stateName}: multiple un-ended normal-rank ${role} statements; failing closed instead of selecting by endpoint order`,
      );
    }

    // A source state may never silently rewrite a different retained
    // jurisdiction identity: a name-fallback match against the wrong entity
    // would otherwise clobber the QID and retire the legitimate roster.
    // Identity corrections are deliberate, evidenced repairs, not sync side
    // effects.
    const retainedIdentity = await db
      .select({ wikidataQid: jurisdictions.wikidataQid })
      .from(jurisdictions)
      .where(eq(jurisdictions.id, jurisdictionId))
      .limit(1);
    const retainedQid = retainedIdentity[0]?.wikidataQid ?? null;
    if (retainedQid && retainedQid !== stateQid) {
      skipped++;
      log(
        `! Skipped ${stateName} (${stateQid}) — retained jurisdiction QID ${retainedQid} differs; failing closed instead of rewriting identity`,
      );
      continue;
    }

    if (options.dryRun) {
      synced++;
      continue;
    }

    // Update wikidata QID and ISO codes on jurisdiction
    await db
      .update(jurisdictions)
      .set({
        wikidataQid: stateQid,
        iso2: iso2?.toUpperCase() ?? undefined,
        iso3: iso3?.toUpperCase() ?? undefined,
      })
      .where(eq(jurisdictions.id, jurisdictionId));

    const execBody = await upsertBody(
      db,
      jurisdictionId,
      `Executive of ${stateName}`,
      "executive",
      writers,
      history!,
    );

    const headOfStateTermIds: string[] = [];
    if (headOfState.length) {
      const officeId = await upsertOffice(
        db,
        execBody,
        "Head of State",
        "head_of_state",
        undefined,
        writers,
        history!,
      );
      for (const candidate of headOfState) {
        const personId = await upsertPerson(
          db,
          candidate.personName,
          candidate.personQid,
          writers,
          history!,
        );
        const termId = await upsertTerm(
          db,
          officeId,
          personId,
          candidate.startDate,
        );
        await upsertStatement(
          db,
          termId,
          "head_of_state",
          candidate.personName,
          stateQid,
        );
        headOfStateTermIds.push(termId);
      }
    }
    retiredTerms += await (
      options.retirePrincipalTerms ?? retireUnselectedPrincipalTerms
    )(db, jurisdictionId, "head_of_state", headOfStateTermIds);

    const headOfGovernmentTermIds: string[] = [];
    if (headOfGovernment.length) {
      const officeId = await upsertOffice(
        db,
        execBody,
        "Head of Government",
        "head_of_government",
        undefined,
        writers,
        history!,
      );
      for (const candidate of headOfGovernment) {
        const personId = await upsertPerson(
          db,
          candidate.personName,
          candidate.personQid,
          writers,
          history!,
        );
        const termId = await upsertTerm(
          db,
          officeId,
          personId,
          candidate.startDate,
        );
        await upsertStatement(
          db,
          termId,
          "head_of_government",
          candidate.personName,
          stateQid,
        );
        headOfGovernmentTermIds.push(termId);
      }
    }
    retiredTerms += await (
      options.retirePrincipalTerms ?? retireUnselectedPrincipalTerms
    )(db, jurisdictionId, "head_of_government", headOfGovernmentTermIds);

    synced++;
    log(`  ✓ ${stateName}`);
  }

  log(`=== Base Sync Complete ===`);
  log(`Synced:  ${synced}`);
  log(`Skipped: ${skipped}`);
  log(`Retired stale principal terms: ${retiredTerms}`);

  // Leadership bindings that cannot be mapped to even one Civica
  // jurisdiction are a failed primary stage. Do not let unrelated title,
  // party, or portrait enrichment turn that failure into a healthy run.
  if (synced === 0) {
    throw new Error(
      "Wikidata officeholder primary feed matched zero Civica jurisdictions",
    );
  }

  // Resolve any remaining QID-as-name persons via Wikidata entity API
  let qidNamesResolved = 0;
  const allPersons = options.dryRun ? [] : await db
    .select({ id: persons.id, name: persons.name, wikidataQid: persons.wikidataQid })
    .from(persons);
  const qidPersons = allPersons.filter((p) => /^Q\d+$/.test(p.name));
  if (qidPersons.length > 0) {
    log(`Resolving ${qidPersons.length} unresolved QID names...`);
    for (const person of qidPersons) {
      const qid = person.wikidataQid ?? person.name;
      const realName = await resolveQidLabel(qid, log);
      if (realName) {
        await writers.mutatePerson(db, {
          stableId: person.id,
          identityQid: qid,
          insertName: realName,
          values: { name: realName },
          history: history!,
        });
        qidNamesResolved++;
        log(`  ✓ ${qid} → ${realName}`);
      } else {
        log(`  ✗ ${qid} — could not resolve`);
      }
    }
  }

  // ── Apply the P1 + P3 enrichment plan (real titles + party) ──────────────
  // Reuses the exact same computeEnrichmentPlan() the dry run reports on, so
  // what was approved in the dry-run preview is exactly what gets written.
  log("=== Applying government-title + party enrichment ===");
  const plan = options.enrichmentPlan ?? await computeEnrichmentPlan(db, log);
  reportEnrichmentPlan(plan, log);

  let titlesWritten = 0;
  for (const t of plan.titles) {
    if (options.dryRun) {
      titlesWritten++;
      continue;
    }
    await writers.upsertOffice(db, {
      stableId: t.officeId,
      bodyId: t.bodyId,
      name: t.newName,
      officeType: t.role,
      isElected: true,
      wikidataQid: t.positionQid,
      identityMode: "office_type",
      history: history!,
    });
    titlesWritten++;
  }

  let partiesWritten = 0;
  for (const p of plan.parties) {
    if (!p.termId) continue;
    if (options.dryRun) {
      partiesWritten++;
      continue;
    }
    await db
      .update(terms)
      .set({ partyName: p.party, partyColor: p.color })
      .where(eq(terms.id, p.termId));
    partiesWritten++;
  }

  // ── Apply the P2 media plan (portraits + birthdates) ─────────────────────
  // Idempotent: skip rows whose stored value already matches (unchanged=true).
  // Portraits store the Commons FILE NAME (not a URL) + per-file credit; the
  // renderer builds the CDN thumbnail via wikimediaUrl, so the monthly cron
  // refreshes portraits with no local files.
  let portraitsWritten = 0;
  for (const p of plan.portraits) {
    if (p.unchanged) continue;
    if (options.dryRun) {
      portraitsWritten++;
      continue;
    }
    await writers.mutatePerson(db, {
      stableId: p.personId,
      insertName: p.person,
      values: {
        photoUrl: p.file,
        photoLicense: p.license,
        photoCredit: p.credit,
      },
      history: history!,
    });
    portraitsWritten++;
  }

  let birthdatesWritten = 0;
  for (const b of plan.birthdates) {
    if (b.unchanged) continue;
    if (options.dryRun) {
      birthdatesWritten++;
      continue;
    }
    await writers.mutatePerson(db, {
      stableId: b.personId,
      insertName: b.person,
      values: { dateOfBirth: b.dob },
      history: history!,
    });
    birthdatesWritten++;
  }

  log(`=== Enrichment Applied ===`);
  log(`Titles written:     ${titlesWritten}`);
  log(`Parties written:    ${partiesWritten}`);
  log(`Portraits written:  ${portraitsWritten}`);
  log(`Birthdates written: ${birthdatesWritten}`);

  // ── Wider person-portrait backfill (cabinet ministers etc.) ──────────────
  // The P2 media plan above only enriches the ~400 head-of-state/-government
  // principals. This delta pass extends the SAME Wikidata P18/P569 + Commons
  // pipeline to EVERY `persons` row that has a `wikidata_qid` but is still
  // missing a photo or birthdate — the ~1.9k cabinet ministers a decoupled QID
  // backfill identified, plus any future delta. Idempotent (skips rows that
  // already have both), so after the initial local run monthly deltas are tiny
  // (a full no-write re-scan measured ~90s — well within the cron budget). It
  // does NOT stamp freshness itself (dryRun-style): the single stamp below
  // covers all writes, including these.
  let personPortraitsWritten = 0;
  let personBirthdatesWritten = 0;
  let personPortraitBackfillFailed = false;
  try {
    const personPass = options.dryRun ? null : await (options.enrichPersons ?? enrichPersonPortraits)({
      db,
      atlasReleaseId: atlasReleaseId!,
      writePerson: writers.mutatePerson,
      // The delta pass owns its own freshness stamp normally, but here the
      // officeholder sync stamps once at the end, so run it as a non-stamping
      // apply by folding its counts in and stamping below. It still writes.
      onProgress: (line) => {
        if (line.startsWith("!")) log(line);
      },
      // The officeholder aggregate owns the only eligible freshness stamp.
      // The nested pass reports its writes and any partial failure, but never
      // advances Wikidata freshness independently.
      markSynced: async () => [],
    });
    personPortraitsWritten = personPass?.portraitsWritten ?? 0;
    personBirthdatesWritten = personPass?.birthdatesWritten ?? 0;
    if (personPass?.status === "partial") {
      personPortraitBackfillFailed = true;
    }
    log(
        `Person-portrait backfill: ${personPortraitsWritten} portraits, ${personBirthdatesWritten} birthdates (${personPass?.candidates ?? 0} candidates scanned)`,
    );
  } catch (err) {
    personPortraitBackfillFailed = true;
    log(
      `! person-portrait backfill failed (partial run): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }

  // Stamp source freshness via the single sanctioned helper — only when
  // this run actually synced rows (AGENTS.md provenance invariant). Total
  // covers the base sync plus the enrichment writes.
  const totalRowsWritten =
    synced +
    retiredTerms +
    titlesWritten +
    partiesWritten +
    portraitsWritten +
    birthdatesWritten +
    personPortraitsWritten +
    personBirthdatesWritten;
  const stamped = personPortraitBackfillFailed
    ? []
    : await (options.markSynced ?? markSourcesSynced)("wikidata", {
        rowsWritten: totalRowsWritten,
        dryRun: options.dryRun,
        executor: db,
      });

  const finishedAtMs = Date.now();
  log(`=== Sync Complete ===`);
  log(
    `Total rows written (base + titles + parties + portraits + birthdates): ${totalRowsWritten}`,
  );

  return {
    status: personPortraitBackfillFailed ? "partial" : "completed",
    startedAt,
    finishedAt: new Date(finishedAtMs).toISOString(),
    durationMs: finishedAtMs - startedAtMs,
    countriesSynced: synced,
    countriesSkipped: skipped,
    termsRetired: retiredTerms,
    labelsRefused,
    qidNamesResolved,
    titlesWritten,
    partiesWritten,
    portraitsWritten,
    birthdatesWritten,
    personPortraitsWritten,
    personBirthdatesWritten,
    personPortraitBackfillFailed,
    totalRowsWritten,
    freshnessStamped: stamped.length > 0,
    dryRun: options.dryRun ?? false,
  };
}
