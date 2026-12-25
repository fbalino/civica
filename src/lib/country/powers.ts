import type { GovernmentBody, GovernmentPower } from "@/components/charts/power/government";
import { chambersOf, englishName, lineOf, postOf } from "./factbook-government";

/**
 * Who elects, appoints and approves whom, as the CIA World Factbook states it.
 *
 * The Factbook writes this in a small set of fixed phrases: "Cabinet appointed
 * by the president, approved by the Senate". A clause made only of phrases
 * known here becomes lines on the map. A clause with anything else in it,
 * such as "usually" or an actor this page cannot place, becomes none: the body
 * it speaks of then carries the source's own words. Nothing is inferred from
 * the form of government or from other countries.
 */

export interface GovernmentReading {
  bodies: GovernmentBody[];
  powers: GovernmentPower[];
  /** The clauses the lines come from, and those left in words. */
  read: string[];
  unread: string[];
  /** The clauses about the executive that stand in no box: they go under the map. */
  quotes: string[];
}

/** The most a box can hold of the source's own words. */
const LONGEST = 200;

export interface PostHolders {
  /** Printed in the box of the post. */
  headOfState?: string;
  headOfGovernment?: string;
  /** The title of the recorded head of government, for a source that prints a deputy or nobody in its place. */
  headOfGovernmentPost?: string;
  /** The record has one person in both of the highest posts. It counts where the source prints nobody as head of government. */
  onePerson?: boolean;
}

/** Words that make a clause a description of custom, of the past or of something conditional. */
const HEDGED = /\b(?:usually|normally|traditionally|generally|typically|previously|formerly|was|were|according to|suspended|postponed|vacant|decree|pending|if|unless|when|until|either|or|some|half|except|although|however|members? of the royal)\b/i;

const VERBS: Readonly<Record<string, GovernmentPower["verb"]>> = {
  elected: "elects",
  appointed: "appoints",
  named: "appoints",
  selected: "selects",
  chosen: "selects",
  nominated: "nominates",
  proposed: "nominates",
  recommended: "advises on",
  approved: "approves",
  confirmed: "confirms",
};
/** A clause about taking office, in any of the source's words. */
const COMES_TO_OFFICE = /\b(?:elect|appoint|nominat|select|chose|chosen|becom|design|approv|confirm|propos|endors|recommend|task|rules by|hereditary|named)/i;
const VERB = `(?:${Object.keys(VERBS).join("|")})`;

const POSTS = [
  { words: ["president"], name: "President" },
  { words: ["king", "queen", "monarch"], name: "Monarch" },
  { words: ["emperor", "monarch"], name: "Emperor" },
  { words: ["sultan", "monarch"], name: "Sultan" },
  { words: ["amir", "emir", "monarch"], name: "Amir" },
  { words: ["grand duke", "monarch"], name: "Grand Duke" },
  { words: ["prince", "monarch"], name: "Prince" },
  { words: ["pope"], name: "Pope" },
  { words: ["prime minister"], name: "Prime minister" },
  { words: ["chancellor"], name: "Chancellor" },
  { words: ["premier"], name: "Premier" },
  { words: ["minister of state"], name: "Minister of State" },
] as const;

const PRIME_MINISTER = POSTS.find(({ name }) => name === "Prime minister")!;

/** The post a title names. "President of the Council of Ministers" is not a president, and a crown prince can be prime minister too. */
const postIn = (title: string) => (/\band prime minister\b/i.test(title) ? PRIME_MINISTER : undefined) ?? POSTS.find(({ words }) => words.some((word) => new RegExp(`^${word}\\b(?! of (?!the republic\\b))`, "i").test(title)));

const lower = (text: string) => text.toLowerCase().replaceAll("’", "'");
const bare = (text: string) => lower(text).replace(/^(?:the|a|an|his|her) /, "").trim();
/** A chamber or a parliament by any of its names. */
const ASSEMBLY = "Parliament";
const words = (text: string) => bare(text).split(/[^\p{L}]+/u).filter((word) => word.length > 2 && !/^(?:the|and|for|of)$/.test(word));
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Council of Ministers appointed by the president; the cabinet is…" as its clauses. Brackets go: they hold terms and definitions. */
const clausesOf = (text: string | null) =>
  (text ?? "")
    .replace(/\s*\([^)]*\)/g, "")
    .split(/;\s*/)
    .map((clause) => clause.trim())
    .filter(Boolean);

interface Actor {
  id: string;
  /** "in the Senate", where one chamber acts for the legislature. */
  how?: string;
}

/** What follows the name of an actor, in the phrases this file knows. */
const AFTER_ACTOR = String.raw`(?=,|$| and (?:${Object.keys(VERBS).join("|")})\b| for | to serve\b| with (?:the )?(?:approval|consent|advice|agreement|concurrence)\b| (?:and )?(?:up)?on (?:the )?(?:advice|recommendation|nomination|proposal)\b| in consultation\b| from among\b)`;
const SHARE = String.raw`(?:(?:an? )?(two[- ]thirds|three[- ]fifths|absolute|simple|majority|qualified)(?:[- ]majority)?(?: majority)? vote (?:in|of|by) (?:joint (?:session|sitting|conference) of )?)?`;
const HOW_MANY: Readonly<Record<string, string>> = { "two-thirds": "by two thirds of votes", "three-fifths": "by three fifths of votes", absolute: "by an absolute majority", simple: "by a simple majority", majority: "by a majority" };

interface Phrase {
  verb: GovernmentPower["verb"];
  actor: string;
  majority?: string;
  /** Who sits in the actor, in the source's words, where the clause ends with them. */
  members?: string;
}

/** Every phrase of the part of a clause after its subject. Null when any of it is left over. */
function phrasesIn(tail: string): Phrase[] | null {
  const phrases: Phrase[] = [];
  let rest = ` ${tail}`;
  const take = (pattern: string, make: (match: RegExpMatchArray) => Phrase | Phrase[] | null) => {
    const match = rest.match(new RegExp(`^(?:,? (?:and )?)${pattern}`, "i"));
    if (!match) return false;
    const made = make(match);
    if (made) phrases.push(...[made].flat());
    rest = rest.slice(match[0].length);
    return true;
  };
  const nothing = () => null;
  while (rest.trim()) {
    const moved =
      // An electoral college is described where it is named, and the clause ends there.
      take(`(?:indirectly )?(elected)(?: for (?:an? )?(?:single |renewable )?[\\w-]+[ -]year terms?)? by (?:an? |the )?((?:Electoral College|Federal Convention)) ((?:consisting )?of [^;]+)$`, ([, verb, actor, members]) => ({ verb: VERBS[verb.toLowerCase()], actor, members: members.replace(/^consisting /, "").replace(/ for (?:an? )?(?:single |renewable )?[\w-]+[ -]year terms?$/, "") })) ||
      take(`(?:indirectly |formally |then |jointly )?(${VERB})(?: for (?:an? )?(?:single |renewable )?[\\w-]+[ -](?:year|month)s?(?:,? [\\w-]+)?(?: terms?)?)? by ${SHARE}(?:the )?([^,;]+?)${AFTER_ACTOR}`, ([, verb, majority, actor]) => ({ verb: VERBS[verb.toLowerCase()], actor, majority: majority?.toLowerCase().replace(" ", "-") })) ||
      take(`with (?:the )?(?:approval|consent|advice and consent|agreement|concurrence) (?:of|by|from) (?:the )?([^,;]+?)${AFTER_ACTOR}`, ([, actor]) => ({ verb: "approves", actor })) ||
      take(`(?:up)?on (?:the )?(?:advice|recommendation|proposal) (?:of|by|from) (?:the )?([^,;]+?)${AFTER_ACTOR}`, ([, actor]) => ({ verb: "advises on", actor })) ||
      take(`(?:up)?on (?:the )?nomination (?:of|by|from) (?:the )?([^,;]+?)${AFTER_ACTOR}`, ([, actor]) => ({ verb: "nominates", actor })) ||
      take(`in consultation with (?:the )?([^,;]+?)${AFTER_ACTOR}`, ([, actor]) => ({ verb: "advises on", actor })) ||
      // Terms of office change nothing about who acts.
      take(String.raw`(?:for|to serve(?: for)?|and serve(?: for)?|serving)(?: an?)? (?:life|(?:single|renewable|fixed|initial|consecutive|nonrenewable|non-renewable|[\w-]+[- ](?:year|month)s?)[^,;]*?)(?=,|$| with | by | on | upon )`, nothing) ||
      take(String.raw`(?:for life|to serve until[^;]*|until[^;]*|and serve until[^;]*|from among (?:its|their|the) (?:own )?members|as provided by law)(?=,|$| with )`, nothing);
    if (!moved) return null;
  }
  return phrases.length > 0 ? phrases : null;
}

const ELECTED_BY_VOTERS = /^(?!.*\bindirectly\b).*(?:\bdirectly elected\b|\belected by [\w -]*popular vote\b)/;

/** Reads one place's Government section. Without a post or a legislature of its own there is nothing to draw. */
export function readGovernment(government: unknown, holders: PostHolders = {}): GovernmentReading {
  const bodies: GovernmentBody[] = [];
  const powers: GovernmentPower[] = [];
  const read: string[] = [];
  const unread: string[] = [];
  /** Those about judges, which the page prints whole under the map. */
  const judicial = new Set<string>();
  /** The source's words about a body that no line fills. */
  const said = new Map<string, string>();
  const names = new Map<string, readonly string[]>();

  const chief = postOf(government, "chief of state");
  const printedHead = postOf(government, "head of government");
  const recordedPost = holders.headOfGovernmentPost;
  const head = printedHead ?? (recordedPost && !postIn(recordedPost)?.words.some((word) => word === "president") ? { title: recordedPost, person: "" } : null);
  const both = (chief !== null && head === null && holders.onePerson === true) || (chief !== null && head !== null && ((chief.person === head.person && chief.title === head.title) || /both chief of state and head of government/i.test(lineOf(government, "Executive branch", "note") ?? "")));
  const chiefPost = chief && postIn(chief.title);
  const process = lineOf(government, "Executive branch", "election/appointment process");
  // Where the holder's line gives no title, the sentence on appointments names the post.
  const headPost = head && !both ? (postIn(head.title) ?? (/\bprime minister\b/i.test(process ?? "") ? PRIME_MINISTER : undefined)) : undefined;
  if (chief) {
    names.set("chief", [...(chiefPost ? (chiefPost.name !== headPost?.name ? chiefPost.words : []) : chief.title ? [lower(chief.title)] : []), "chief of state", "co-chiefs of state"]);
    const name = !chiefPost ? "Head of state" : chiefPost.name === "Monarch" ? sentence(chief.title) : chiefPost.name;
    bodies.push({ id: "chief", name, kind: "head_of_state", facts: [holders.headOfState, both ? "Head of state and head of government" : "Head of state"].filter((fact) => fact !== undefined && fact !== name) as string[] });
  }
  if (head && !both) {
    names.set("head", [...(headPost ? (headPost.name !== chiefPost?.name ? headPost.words : []) : head.title ? [lower(head.title)] : []), "head of government"]);
    const name = headPost?.name ?? "Head of government";
    bodies.push({ id: "head", name, kind: "executive", facts: [holders.headOfGovernment, "Head of government"].filter((fact) => fact !== undefined && fact !== name) as string[] });
  }
  if (/represented by (?:acting )?governor[- ]general/i.test(lineOf(government, "Executive branch", "chief of state") ?? "")) {
    names.set("governor", ["governor general", "governor-general"]);
    bodies.push({ id: "governor", name: "Governor general", kind: "head_of_state", facts: ["Represents the monarch"] });
  }

  const chambers = chambersOf(government);
  const full = lineOf(government, "Legislative branch", "legislature name");
  // Two chambers without a name for the pair are a parliament. The lower house's own name would put the upper one inside it.
  const legislatureName = full ? englishName(full) : chambers.length > 1 ? ASSEMBLY : (chambers[0]?.name ?? null);
  const legislature = chambers.length > 0 && legislatureName !== null;
  if (legislature) {
    const several = chambers.length > 1;
    bodies.push({
      id: "legislature",
      name: legislatureName,
      kind: "legislature",
      facts: several ? [] : [`${chambers[0].seats.toLocaleString("en-US")} seats`],
      chambers: several ? chambers.map(({ name, seats }) => ({ name, seats })) : undefined,
    });
    const direct = chambers.filter(({ direct: seats }) => seats > 0);
    if (direct.length > 0) {
      const all = direct.length === chambers.length && direct.every(({ direct: seats, seats: size }) => seats === size);
      const parts = direct.map(({ name, direct: seats, seats: size }) => {
        const where = several ? name.replace(/^the /i, "") : null;
        return seats === size ? `the ${where} directly` : `${seats.toLocaleString("en-US")} of ${size.toLocaleString("en-US")} seats${where ? ` in the ${where}` : ""}`;
      });
      powers.push({ by: "voters", verb: "elects", body: "legislature", how: all ? (several ? "both chambers directly" : "directly") : parts.join(" and ") });
    } else {
      const how = [...new Set(chambers.map(({ filled }) => filled))];
      if (how.length === 1 && how[0] === "indirectly") said.set("legislature", "Elected indirectly");
      else if (how.length === 1 && how[0] === "by appointment") said.set("legislature", "All members are appointed");
      else if (chambers.every(({ mix }) => mix)) said.set("legislature", sentence(chambers.map(({ name, mix }) => (several ? `${name}: ${mix}` : mix)).join(". ")));
    }
  }

  const cabinetText = clausesOf(lineOf(government, "Executive branch", "cabinet"));
  const cabinetName = cabinetText[0]?.match(new RegExp(`^(?:the )?((?:[A-Z][\\p{L}’'-]*|of|the|and|for)(?: (?:[A-Z][\\p{L}’'-]*|of|the|and|for))*?)(?=(?: or [A-Z]\\p{L}+)? (?:is |are )?(?:${VERB})\\b)`, "u"))?.[1];
  // The Holy See's commission is its cabinet and its legislature: one body, one box.
  const cabinetId = cabinetName === legislatureName ? "legislature" : "cabinet";
  if (cabinetName && cabinetId === "cabinet") {
    names.set("cabinet", ["cabinet"]);
    bodies.push({ id: "cabinet", name: cabinetName, kind: "executive" });
  }

  const highest = lineOf(government, "Judicial branch", "highest court(s)");
  const courts = clausesOf(highest);
  const court = courts.length === 1 && courts[0].length <= 70 && !/\bor\b|\bnote\b|\bnone\b/i.test(courts[0]) ? courts[0] : null;
  if (court) {
    names.set("court", ["supreme court"]);
    const size = highest?.match(/consists of (?:the )?(\d+) (judges|justices|members|magistrates)/i);
    bodies.push({ id: "court", name: court, kind: "judiciary", facts: size ? [`${size[1]} ${size[2].toLowerCase()}`] : [] });
  }

  /** Bodies the source names that hold no box of their own yet: "Judicial Council". */
  const others = new Map<string, { name: string; members?: string }>();

  /** The body an agent stands for, or null when it cannot be told. */
  function actorOf(agent: string): Actor | null {
    const own = bare(agent).replace(/ of the republic$/, "");
    if (own === "electoral college") {
      others.set("other-electoral-college", { ...others.get("other-electoral-college"), name: "Electoral college" });
      return { id: "other-electoral-college" };
    }
    for (const [id, known] of names) if (known.includes(own)) return { id };
    if (legislature) {
      if (/^(?:popular vote|universal suffrage)$/.test(own)) return null;
      const wanted = words(own);
      const inside = (name: string) => {
        const have = words(name);
        if (wanted.length > 0 && wanted.every((word) => have.includes(word))) return true;
        // "Grand and General Council" beside "Great and General Council": one word of three or more apart is one body.
        return wanted.length >= 3 && have.length === wanted.length && wanted.at(-1) === have.at(-1) && wanted.filter((word) => !have.includes(word)).length === 1;
      };
      const local = [full, legislatureName].filter((name) => name !== null);
      if (/^(?:parliament|legislature|both houses of parliament)$/.test(own) || local.some(inside)) return { id: "legislature" };
      const chamber = chambers.filter(({ name }) => inside(name));
      if (chamber.length === 1) return { id: "legislature", how: chambers.length > 1 ? `in the ${chamber[0].name.replace(/^the /i, "")}` : undefined };
    }
    // Any other actor must be named as an institution, in capitals, and briefly. An assembly that is not
    // the legislature on this map is a riddle, not a new body.
    const name = agent.replace(/^the /i, "").trim();
    if (!/^(?:\p{Lu}[\p{L}’'-]*)(?: (?:\p{Lu}[\p{L}’'-]*|of|the|and|for)){1,6}$/u.test(name) || !/\b(?:Council|Commission|Committee|College|Convention|Conference|Board)\b/.test(name) || / and .* and /.test(name)) return null;
    const key = `other-${bare(name).replace(/[^a-z]+/g, "-")}`;
    others.set(key, { ...others.get(key), name });
    return { id: key };
  }

  function settle(clause: string, body: string, tail: string, before: () => GovernmentPower[] = () => []): boolean {
    const phrases = tail.trim() ? phrasesIn(tail) : [];
    if (!phrases) return false;
    const found: GovernmentPower[] = [];
    for (const { verb, actor, majority, members } of phrases) {
      const by = actorOf(actor);
      if (!by || by.id === body) return false;
      const other = others.get(by.id);
      if (other && members) other.members = members;
      const how = [by.how, majority ? HOW_MANY[majority] : undefined].filter(Boolean).join(", ") || undefined;
      found.push({ by: by.id, verb, body, how });
    }
    const all = [...before(), ...found];
    if (all.length === 0) return false;
    for (const power of all) if (!powers.some((known) => known.by === power.by && known.verb === power.verb && known.body === power.body)) powers.push(power);
    read.push(clause);
    return true;
  }

  /** Reads a clause about a body, or keeps its words. */
  function clause(text: string, body: string, subject: RegExp) {
    const found = text.match(subject);
    const tail = found ? text.slice(found[0].length) : text;
    const settled = found !== null && !HEDGED.test(tail) && settle(text, body, tail);
    if (!settled) {
      unread.push(text);
      if (body === "court") judicial.add(text);
      if (!said.has(body)) said.set(body, sentence(text));
    }
  }

  const deputy = String.raw`(?: and (?:first |second )?(?:deputy|vice) (?:president|prime minister|premier|chancellor)s?)?`;
  for (const text of clausesOf(process)) {
    if (/^(?:none, )?(?:the )?monarchy is hereditary$/i.test(text) || /^the position of (?:the )?\w+ is hereditary$/i.test(text)) {
      if (chief) said.set("chief", "Hereditary");
      read.push(text);
      continue;
    }
    const subjects = [...names].flatMap(([id, known]) => (id === "cabinet" || id === "court" ? [] : known.map((word) => ({ id, word }))));
    const about = subjects.find(({ word }) => new RegExp(`^(?:the )?${escaped(word)}${deputy} `, "i").test(text));
    if (!about) {
      unread.push(text);
      // "Following elections, the leader of the majority party becomes prime minister": about whom, if not the actor.
      const mentioned = subjects.filter(({ word }) => new RegExp(`\\b${escaped(word)}\\b`, "i").test(text)).map(({ id }) => id);
      const whom = mentioned.includes("head") ? "head" : mentioned.length === 1 ? mentioned[0] : null;
      if (whom && !said.has(whom)) said.set(whom, sentence(text));
      continue;
    }
    const start = new RegExp(`^(?:the )?${escaped(about.word)}${deputy} `, "i");
    if (ELECTED_BY_VOTERS.test(text)) {
      const own = text.replace(start, "");
      const plain = own.match(/^(?:directly )?elected(?: on the same ballot)?(?: by (?:an? )?(absolute|simple|qualified|preferential)?[- ]?(?:majority|plurality)?[ -]?(?:popular )?vote)?( in (?:2|two) rounds,? if needed)?,?(?: (?:for|to) (?:an? )?(?:single |renewable )?[\w-]+[ -]year(?: term|,[\w ,-]* term)?s?)?$/i);
      if (plain) {
        powers.push({ by: "voters", verb: "elects", body: about.id, how: plain[2] ? "directly, in two rounds if needed" : "directly" });
        read.push(text);
        continue;
      }
      unread.push(text);
      if (!said.has(about.id)) said.set(about.id, sentence(text));
      continue;
    }
    if (/^(?:president|prime minister)[^,]* serves?\b/i.test(text)) continue;
    clause(text, about.id, start);
  }

  if (cabinetName) {
    const start = new RegExp(`^(?:the )?(?:${escaped(cabinetName)}|cabinet)(?: or \\p{L}+)?(?: is| are)? (?=${VERB}\\b)`, "iu");
    for (const text of cabinetText) if (start.test(text) || text === cabinetText[0]) clause(text, cabinetId, start);
  }

  if (court) {
    const start = new RegExp(`^(?:the )?(?:${escaped(court)} )?(?:chief justice and |president and |court president and )?(?:other |associate )?(?:judges|justices|members|magistrates)(?: of the court)?(?: are)? (?=(?:formally )?${VERB}\\b)`, "i");
    const judges = clausesOf(lineOf(government, "Judicial branch", "judge selection and term of office"));
    for (const text of judges) {
      // A second clause about the same judges is often only their term.
      if (new RegExp(`\\b${VERB}\\b[^,]* by\\b`, "i").test(text)) clause(text, "court", start);
    }
    if (judges[0] && !said.has("court")) said.set("court", sentence(judges[0]));
  }

  if (powers.some(({ by }) => by === "voters")) {
    const suffrage = lineOf(government, "Suffrage");
    bodies.unshift({ id: "voters", name: "Voters", kind: "electorate", plural: true, facts: suffrage && suffrage.length <= 80 ? [sentence(suffrage.replace(/ years of age/, " years and over"))] : [] });
  }
  for (const [id, { name, members }] of others) {
    if (powers.some(({ by }) => by === id)) bodies.push({ id, name, kind: "other", origin: members && members.length <= LONGEST ? `Consists ${members}` : "The source names it without saying who sits in it" });
  }

  const filled = new Set(powers.filter(({ verb }) => verb !== "advises on").map(({ body }) => body));
  const printed = new Set<string>();
  // Of the clauses without a line, those that say how somebody comes to office. Terms alone are in the Almanac.
  const executive = unread.filter((text) => !judicial.has(text) && COMES_TO_OFFICE.test(text));
  const isAbout = ({ id, name }: GovernmentBody) => {
    const known = [...(names.get(id) ?? []), ...(name.startsWith("Head of") ? [] : [lower(name)])];
    return executive.some((text) => known.some((word) => new RegExp(`\\b${escaped(word)}\\b`, "i").test(text)));
  };
  const open = bodies.filter(({ id, kind }) => kind !== "electorate" && kind !== "other" && !filled.has(id));
  const short = (body: GovernmentBody) => (said.get(body.id)?.length ?? Infinity) <= LONGEST;
  for (const body of open) if (short(body)) printed.add(said.get(body.id)!);
  const quotes = executive.map(sentence).filter((text) => !printed.has(text));
  for (const body of open) {
    if (short(body)) body.origin = said.get(body.id);
    else if (body.kind === "judiciary") body.origin = "Described under Courts and constitution";
    else if (body.kind === "legislature") body.origin = "No count of elected seats on record";
    else if (quotes.length === 0) body.origin = "The source does not say how it is filled";
    else body.origin = said.has(body.id) || isAbout(body) ? "In the source’s own words, under the map" : "The source’s words give it no line. They are under the map.";
  }
  return { bodies, powers, read, unread, quotes };
}

/** What the map shows, in a sentence, from its lines alone. */
export function governmentFinding({ bodies, powers }: Pick<GovernmentReading, "bodies" | "powers">): string {
  const name = (id: string) => {
    const body = bodies.find((each) => each.id === id)!;
    if (body.name === ASSEMBLY) return "parliament";
    const generic = ["chief", "head", "governor"].includes(id) || body.name === "Cabinet";
    return `the ${generic ? body.name.toLowerCase() : body.name.replace(/^the /i, "")}`;
  };
  const elects = powers.filter(({ by, verb }) => by === "voters" && verb === "elects").sort((a) => (a.body === "legislature" ? 1 : -1));
  /** Of a parliament, no more than the part voters elect. */
  const elected = ({ body, how = "" }: GovernmentPower) => {
    if (body !== "legislature" || /^(?:both chambers )?directly$/.test(how)) return name(body);
    const chamber = how.match(/^the (.+) directly$/)?.[1];
    return chamber && !/ seats/.test(how) ? `the ${chamber}` : `part of ${name(body)}`;
  };
  const head = powers.find(({ body, verb, by }) => body === "head" && by !== "voters" && verb !== "advises on");
  const parts = [
    elects.length > 0 ? `voters elect ${elects.map(elected).join(" and ")}` : null,
    head ? `${name(head.by)} ${head.verb} ${name("head")}` : null,
  ].filter((part) => part !== null);
  if (parts.length > 0) return `${sentence(parts.join(", and "))}`;
  const [first] = powers.filter(({ verb }) => verb !== "advises on");
  return first ? sentence(`${name(first.by)} ${first.verb} ${name(first.body)}`) : "Who appoints whom";
}
