import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Almanac } from "@/components/almanac/Almanac";
import { FACTBOOK_MEMBERSHIPS } from "@/components/factbook/FactbookOrganizations";
import { layoutGovernment } from "@/components/charts/power/government";
import { buildAlmanac } from "@/lib/almanac/build";
import { electionOutlook, nextElections, unsettledInWords, voteAfter } from "./elections";
import { firstClause } from "./dates";
import { factbookQuotes, factbookVotes, partialDate } from "./factbook-elections";
import { chambersOf, isName, isUnelected, lineOf, partyListAnchor, postOf, presidentialVotes, unreadVote } from "./factbook-government";
import { cabinetOf, highestOf, lastChange, samePerson, type LeaderRow } from "./leaders";
import { officialNames } from "./names";
import { governmentFinding, readGovernment } from "./powers";
import { womenInWords } from "./members";
import { withBelievedParties } from "./party-on-record";
import { readOfficeholders } from "./officeholders";
import { principalsOf } from "./principals";
import { remarksOn } from "./remarks";
import { latestLists } from "@/lib/factbook/heads-lists";
import { headKind } from "@/lib/factbook/listed-heads";
import { tenureFinding } from "./data-findings";
import { alsoInWords, alsoOf, chairInWords, ciaNames, postsFinding, topPosts } from "./top-posts";

/**
 * What the first page of a country may never say, checked over all 253 places
 * as they were recorded on December 25, 2026: the government section of the
 * CIA World Factbook (public domain) and Wikidata's heads of state and
 * government (CC0). No other publisher's rows are in the file, because their
 * terms do not allow it.
 */
const PLACES: Record<string, { type: string; government: Record<string, unknown> | null; leaders: LeaderRow[] }> = JSON.parse(gunzipSync(readFileSync(new URL("./__fixtures__/places-2026-12-25.json.gz", import.meta.url))).toString("utf8"));
const EDITION = "2026-01-23";
const TODAY = "2026-12-25";

/** The CIA's lists of world leaders, as the site reads them. */
const LISTS = latestLists([]);
const NO_MEDIA = { partyColor: null, photoUrl: null, dateOfBirth: null, photoLicense: null, photoCredit: null };
/** The stored rows of one place as its page and every file give them. */
const readingOf = (slug: string) => readOfficeholders({ rows: PLACES[slug].leaders.map((row) => ({ ...NO_MEDIA, ...row })), government: PLACES[slug].government, list: LISTS.get(slug) ?? null, rosterDay: null, today: TODAY });
const postsOf = (slug: string) => readingOf(slug).posts;
const principalsIn = (slug: string) => principalsOf({ ...readingOf(slug), government: PLACES[slug].government, today: TODAY }).principals;

const places = Object.entries(PLACES).map(([slug, { type, government, leaders }]) => {
  const isOwnState = type !== "dependency_or_territory" && type !== "aggregate_or_special_area";
  const chief = postOf(government, "chief of state");
  const premier = postOf(government, "head of government");
  const { head_of_government: head, head_of_state: state } = postsOf(slug);
  const elections = electionOutlook({ place: slug, rows: [], bodies: [], government, isOwnState, today: TODAY, edition: EDITION });
  return { slug, isOwnState, government, leaders, printed: [chief, premier].filter((post) => post !== null), head, state, elections, reading: readGovernment(government, { headOfGovernmentPost: head?.holder.post }) };
});

/** Every place a claim is wrong for, in one message. */
function none(claim: string, wrong: (place: (typeof places)[number]) => unknown) {
  const found = places.flatMap((place) => {
    const what = wrong(place);
    return what ? [`${place.slug}: ${typeof what === "string" ? what : JSON.stringify(what)}`] : [];
  });
  assert.deepEqual(found, [], claim);
}

test("all places are here", () => assert.equal(places.length, 253));

test("a person is a name, and nothing of the post or the sentence came along", () => {
  none("printed holders", ({ printed }) => printed.find(({ person }) => !isName(person) || /\b(?:for|Affairs|represented|former)\b/.test(person))?.person);
  none("holders in the answers", ({ head, state }) => [head, state].flatMap((post) => (post ? [post.holder.person, post.other?.holder.person ?? "X"] : [])).find((person) => !/^\p{Lu}/u.test(person)));
  assert.equal(places.find(({ slug }) => slug === "san-marino")?.head?.holder.person, "Luca Beccari");
});

test("the data tab's headline names only people the country page names, and nobody where the sources differ or the term is over", () => {
  none("government headline", ({ slug, head, state }) => {
    const finding = postsFinding(postsOf(slug)) ?? "";
    if (/Padre/.test(finding)) return finding;
    return [head, state].some((post) => post?.other || post?.instead) !== /sources differ/.test(finding) ? finding : false;
  });
  const finding = (slug: string) => postsFinding(postsOf(slug));
  assert.doesNotMatch(finding("san-marino") ?? "", /Bronzetti|Righi/);
  assert.match(finding("saudi-arabia") ?? "", /the sources differ on who is head of government/);
});

test("Andorra: both co-princes are named with their own days, and the one the sources differ on is said", () => {
  const { head_of_state: state } = postsOf("andorra");
  assert.deepEqual([state?.holder.person, state?.holder.post, state?.holder.since], ["Emmanuel Macron and Josep-Lluís Serrano Pentinat", "Co-princes", null]);
  // The record gives him the title of the French one, and a day that is only a year.
  assert.deepEqual(state?.each?.map(({ person, post, since }) => [person, post, since]), [["Emmanuel Macron", "Co-prince", "2017-05-14"], ["Josep-Lluís Serrano Pentinat", "Co-prince", "2025"]]);
  assert.deepEqual([state?.instead?.recorded.map(({ person }) => person), state?.instead?.named.map(({ person, since }) => [person, since])], [["Josep-Lluís Serrano Pentinat"], [["Joan-Enric Vives i Sicilia", "2003-05-12"]]]);
  assert.match(ciaNames(postsOf("andorra"))[0].words, /The sources differ on one of them: Wikidata names Josep-Lluís Serrano Pentinat, and the CIA World Factbook names Joan-Enric Vives i Sicilia, since May 12, 2003\./);
});

test("Bosnia: no two people have a title only one can have, and each member of the presidency has a day of joining", () => {
  const { head_of_state: state } = postsOf("bosnia-and-herzegovina");
  assert.deepEqual(state?.each?.map(({ person, post, since }) => [person, post, since]), [
    ["Željko Komšić", "Member of the Presidency of Bosnia and Herzegovina", "2018-11-20"],
    ["Denis Bećirović", "Member of the Presidency of Bosnia and Herzegovina", "2022-11-16"],
    ["Željka Cvijanović", "Member of the Presidency of Bosnia and Herzegovina", "2022-11-16"],
  ]);
  assert.equal(chairInWords(state!.chair!), "In January 2026 the CIA World Factbook named Željko Komšić as chairperson, since July 16, 2025. The chair rotates every 8 months.");
  none("one title twice", ({ slug }) => {
    const principals = principalsIn(slug);
    // Where the sources name two people for a post, each card says who names them.
    const titles = principals.filter(({ named }) => !named).map(({ office }) => office).filter((office) => !/^(?:Member|Co-)/i.test(office));
    return titles.find((title, i) => titles.indexOf(title) !== i);
  });
  // The heading counts from the first of them to join.
  assert.match(tenureFinding(state!.each!.map(({ person, since }) => ({ name: person, start: since! })))!, /^Željko Komšić has been in office longest, since November 2018$/);
});

test("two first days for one person are both told, and a later term is called one", () => {
  none("silent about another day", ({ head, state, government }) => {
    const posts = [[head, postOf(government, "head of government")], [state, postOf(government, "chief of state")]] as const;
    return posts.some(([post, printed]) => {
      if (!post || post.other || post.each || post.contested || !printed || !samePerson(post.holder, printed)) return false;
      const [own, given] = [post.holder.since, printed.since];
      const isAnother = own?.length === 10 && given?.length === 10 && Math.abs(Date.parse(own) - Date.parse(given)) > 7 * 86_400_000;
      return isAnother && post.source === "wikidata" ? post.also?.since !== given : post.also !== undefined && !isAnother;
    });
  });
  const said = (slug: string, post: "head_of_state" | "head_of_government") => alsoInWords(postsOf(slug)[post]!.also!);
  assert.equal(said("bosnia-and-herzegovina", "head_of_government"), "The CIA World Factbook gives January 25, 2023.");
  assert.equal(said("azerbaijan", "head_of_government"), "The CIA World Factbook gives October 8, 2019.");
  // Elected again on May 29, 2024, and since by a parliament. In Greece the vote is for the parliament.
  assert.equal(said("south-africa", "head_of_state"), "The CIA World Factbook counts from the term that began on June 19, 2024.");
  assert.equal(said("greece", "head_of_government"), "The CIA World Factbook counts from the term that began on June 26, 2023.");
  // Two days of one inauguration are no difference.
  assert.equal(postsOf("mexico").head_of_government?.also, undefined);
  // The line on one is broken by another spelling, and on the other by the name of the council.
  assert.equal(said("thailand", "head_of_state"), "The CIA World Factbook gives December 1, 2016.");
  assert.equal(said("libya", "head_of_state"), "The CIA World Factbook gives February 5, 2021.");
  assert.deepEqual(["niue", "virgin-islands"].map((slug) => postsOf(slug).head_of_government?.holder.since), ["2020-06-10", "2019-01-07"]);
  // "5 Sep 2025" and "21 Oct 2024", as the source writes these two.
  assert.deepEqual([postsOf("thailand").head_of_government?.holder.since, postsOf("vietnam").head_of_state?.holder.since], ["2025-09-05", "2024-10-21"]);
});

test("Kosovo: the day a prime minister resigned and stayed on is no first day, and no change at the top", () => {
  const { head_of_government: head, head_of_state: state } = postsOf("kosovo");
  assert.equal(alsoInWords(head!.also!), "The CIA World Factbook lists the same person as acting prime minister since April 15, 2025.");
  assert.equal(lastChange([head, state])?.holder.since, state?.holder.since);
  none("a stand-in's first day", ({ head: one, state: other, government }) => ([["head of government", one], ["chief of state", other]] as const).some(([field, post]) => post?.also && /^(?:Acting|Caretaker|Interim) /.test(postOf(government, field)?.title ?? "") && !post.also.as));
});

test("of one person in both posts, the Factbook's other day says which post it is about", () => {
  assert.equal(alsoOf(postsOf("turkey"), "head_of_government"), "The CIA World Factbook gives July 9, 2018 for the head of government.");
  assert.equal(alsoOf(postsOf("turkey"), "head_of_state"), null);
  // The same day for both posts needs no such word.
  assert.equal(alsoOf(postsOf("south-africa"), "head_of_state"), "The CIA World Factbook counts from the term that began on June 19, 2024.");
  assert.equal(alsoOf(postsOf("greece"), "head_of_government"), "The CIA World Factbook counts from the term that began on June 26, 2023.");
});

test("everybody the record has in one of the two highest posts today is named, unless the page says why not", () => {
  none("left out", ({ slug, leaders, head, state }) => {
    // San Marino's captains served a term that is over, and Benin has a newer president than its head of government on record.
    if (slug === "san-marino") return false;
    const withheld = [head, state].flatMap((post) => post?.refuted?.record.person ?? []);
    const told = [...withheld, ...highestOf([head, state]).map(({ person }) => person), state?.outdated?.holder.person, head?.body, state?.body, ...[head, state].flatMap((post) => (post ? [post.holder.person] : []))].join(" | ");
    return leaders.filter(({ isCurrent, personName }) => isCurrent && !/Council/.test(personName)).map(({ personName }) => personName.replace(/ of (?:the )?\p{Lu}[\p{L}' -]+$/u, "")).filter((name) => !told.includes(name)).join(", ");
  });
});

test("nobody is named alone in a post where a newer list of the CIA has somebody else", () => {
  // Two spellings of one person, each read by hand.
  const SPELLINGS: Record<string, string> = { egypt: "Abdelfattah ELSISI", thailand: "WACHIRALONGKON", ukraine: "Serhiy KORETSKYY" };
  none("one name for two", ({ slug, head, state }) => {
    const list = LISTS.get(slug);
    if (!list || list.listedOn < EDITION) return false;
    return [head, state].flatMap((post) => {
      const listed = post && !post.each && !post.other ? list.heads.filter(({ title }) => headKind(title) === headKind(post.holder.post) && headKind(title) !== null) : [];
      const surname = (name: string) => name.split(/[^\p{L}'’]+/u).filter((word) => word.length > 2).map((word) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
      return listed.length === 1 && listed[0].name !== SPELLINGS[slug] && (post!.holder.since ?? "") < list.listedOn && !surname(listed[0].name).some((word) => surname(post!.holder.person).includes(word)) ? [`${post!.holder.person}, and the list has ${listed[0].name}`] : [];
    }).join("; ");
  });
});

test("Guyana, Eswatini and Tuvalu: a name the CIA's list refutes is on no page, and the page says that one is left out", () => {
  const left = places.flatMap(({ slug, head, state }) => [head, state].flatMap((post) => (post?.refuted ? [slug] : [])));
  // Nowhere else. A stale record of a real person is no such name: it stands beside the CIA's.
  assert.deepEqual(left, ["eswatini", "guyana", "tuvalu"]);
  const holders = { eswatini: ["Russell Dlamini", "Prime Minister", "2023-11-06"], guyana: ["Irfaan Ali", "President", "2020-08-02"], tuvalu: ["Feleti Penitala Teo", "Prime Minister", "2024-02-27"] };
  for (const [slug, [person, post, since]] of Object.entries(holders)) {
    const posts = postsOf(slug);
    const head = posts.head_of_government!;
    assert.deepEqual([head.holder.person, head.holder.post, head.holder.since, head.other], [person, post, since, null]);
    const principals = principalsIn(slug);
    const said = JSON.stringify([principals, ciaNames(posts), postsFinding(posts)]);
    assert.doesNotMatch(said, new RegExp(head.refuted!.record.person));
    assert.match(said, /The name Wikidata gives for the prime minister is not shown, because the CIA’s list of world leaders of/);
    assert.ok(principals.some(({ name }) => name === person));
  }
  // Once the record has the right name, nothing is left out: Guyana's sources still differ on which post leads the government.
  const mended = topPosts(PLACES.guyana.leaders.map((row) => (row.officeType === "head_of_government" ? { ...row, personName: "Mark Phillips" } : row)), PLACES.guyana.government, TODAY, LISTS.get("guyana")!);
  assert.deepEqual([mended.head_of_government?.refuted, mended.head_of_government?.other?.holder.person], [undefined, "Mark Phillips"]);
});

test("Iraq: the prime minister of the newer list is named beside Wikidata's, and the president has no first day", () => {
  const { head_of_government: head, head_of_state: state } = postsOf("iraq");
  assert.deepEqual([head?.holder.person, head?.source, head?.list?.listedOn, head?.other?.holder.person], ["Ali Falih Kadhim al-Zaydi", "roster", "2026-11-03", "Muhammad Shia' al-Sudani"]);
  // Wikidata dates his term from the days in which the Factbook's president took office, who was still there in January 2026.
  assert.deepEqual([state?.holder.person, state?.other, state?.holder.since, state?.contested?.since, state?.contested?.named.person], ["Nizar Amidi", null, null, "2022-10-17", "Latif Rashid"]);
  assert.equal(postsFinding(postsOf("iraq")), "Nizar Amidi is President, and the sources differ on who is head of government");
  assert.equal(ciaNames(postsOf("iraq"))[0].words, "The CIA’s list of world leaders of November 3, 2026 names Ali Falih Kadhim al-Zaydi, Prime Minister, as head of government.");
  assert.equal(lastChange([head, state]), null);
});

test("a president on a list settles nothing about a post the Factbook gives a prime minister", () => {
  none("settled by another post", ({ slug, government, head, state }) => {
    const posts = [[postOf(government, "head of government"), head], [postOf(government, "chief of state"), state]] as const;
    return posts.some(([printed, post]) => {
      const kind = printed && headKind(printed.title);
      // Only a row of the same kind can put the Factbook's holder in the past.
      return kind && post?.contested && !LISTS.get(slug)?.heads.some(({ title }) => headKind(title) === kind);
    });
  });
  const { head_of_government: head } = postsOf("burma");
  assert.deepEqual([head?.holder.person, head?.source, head?.other?.holder.person], ["Nyo Saw", "cia", "Min Aung Hlaing"]);
});

test("Mongolia, Laos and Nepal: the CIA's later list is read, and a president and a prime minister are never one for the other", () => {
  const names = (slug: string, post: "head_of_state" | "head_of_government") => { const read = postsOf(slug)[post]; return [read?.holder.person, read?.holder.post, read?.other?.holder.person]; };
  assert.deepEqual(names("mongolia", "head_of_state"), ["Sandag Byambatsogt", "Acting President", "Khurelsukh Ukhnaa"]);
  assert.deepEqual(names("laos", "head_of_government"), ["Saleumxai Kommasit", "Prime Minister", "Sonexay Siphandone"]);
  // The Factbook's Sushila Karki has left since, too.
  assert.deepEqual(names("nepal", "head_of_government"), ["Balendra Shah", "Prime Minister", "Pushpa Kamal Dahal"]);
  // The list has both in office and does not say which of them leads the government.
  assert.deepEqual([names("uzbekistan", "head_of_government"), postsOf("uzbekistan").head_of_government?.source], [["Abdulla Aripov", "Prime Minister", "Shavkat Mirziyoyev"], "cia"]);
  assert.equal(names("senegal", "head_of_government")[0], "Ahmadou Alhaminou Mohamed Lo");
});

test("Switzerland: a council is nobody's name, and the page says that Wikidata has one", () => {
  const { head_of_government: head, head_of_state: state } = postsOf("switzerland");
  assert.deepEqual([head, state].map((post) => [post?.holder.person, post?.source, post?.body]), Array(2).fill(["Guy Parmelin", "cia", "Swiss Federal Council"]));
});

test("no country has two presidents, and one person is not two for being spelled in two ways", () => {
  none("presidents", ({ head, state }) => head && state && !head.other && !state.other && head.holder.person !== state.holder.person && /^(?:\w+ )?president$/i.test(head.holder.post) && /^(?:\w+ )?president$/i.test(state.holder.post) && `${head.holder.person}, ${state.holder.person}`);
  const benin = postsOf("benin");
  assert.deepEqual([benin.head_of_government, benin.head_of_state?.outdated?.holder.person], [null, "Patrice Talon"]);
  const { head_of_government: head, head_of_state: state } = postsOf("venezuela");
  assert.equal(head?.holder.person, state?.holder.person);
});

test("a first of January is a day only where the Factbook prints it too", () => {
  none("days", ({ head, state, printed }) => highestOf([head, state]).find(({ since }) => since?.endsWith("-01-01") && !printed.some((post) => post.since === since))?.person);
  const since = (slug: string) => postsOf(slug).head_of_state?.holder.since;
  assert.deepEqual([since("liberia"), since("brazil"), since("micronesia")], ["2024-01-22", "2023-01-01", "2023"]);
});

/** The rows as the page reads them, with the parties it believes. */
const believed = (slug: string) => withBelievedParties(PLACES[slug].leaders, PLACES[slug].government, TODAY);
const cardOf = (slug: string, person: string) => principalsIn(slug).find(({ name }) => name === person);

test("no party is given as somebody's own that has ended, or that another result or a later membership contradicts", () => {
  const left = Object.keys(PLACES).flatMap((slug) => {
    const rows = believed(slug);
    return [...new Set(PLACES[slug].leaders.flatMap(({ personName, partyName }, i) => (partyName !== rows[i].partyName ? [`${slug}: ${personName}, ${partyName}`] : [])))];
  });
  // Each read by hand against the Factbook's result and the memberships of the day.
  assert.deepEqual(left, [
    "austria: Alexander Van der Bellen, The Greens – The Green Alternative",
    "bosnia-and-herzegovina: Željko Komšić, Social Democratic Party of Bosnia and Herzegovina",
    "c-te-d-ivoire: Alassane Ouattara, Democratic Party of Côte d'Ivoire – African Democratic Rally",
    "chad: Mahamat Déby, independent politician",
    "chile: José Antonio Kast, independent politician",
    "ethiopia: Abiy Ahmed, Ethiopian People's Revolutionary Democratic Front",
    "fiji: Sitiveni Rabuka, Soqosoqo ni Vakavulewa ni Taukei",
    "gabon: Brice Clotaire Oligui Nguema, Democratic Union of Builders",
    "georgia: Mikheil Kavelashvili, People's Power",
    "guatemala: Bernardo Arévalo de León, Semilla Movement",
    "hungary: András Baka, Hungarian Democratic Forum",
    "israel: Isaac Herzog, Israeli Labor Party",
    "kazakhstan: Kassym-Jomart Tokayev, Nur Otan",
    "kazakhstan: Olzhas Bektenov, Amanat",
    "kyrgyzstan: Sadyr Japarov, Ak Jol",
    "latvia: Andris Kulbergs, independent politician",
    "latvia: Evika Siliņa, Reform Party",
    "mauritania: Mohamed Ould Ghazouani, Union for the Republic",
    "mexico: Claudia Sheinbaum, Party of the Democratic Revolution",
    "moldova: Maia Sandu, Liberal Democratic Party of Moldova",
    "nepal: Pushpa Kamal Dahal, Communist Party of Nepal (Maoist Centre)",
    "nigeria: Bola Tinubu, Action Congress of Nigeria",
    "poland: Karol Nawrocki, independent politician",
    "poland: Donald Tusk, Civic Platform",
    "russia: Vladimir Putin, United Russia",
    "san-marino: Denise Bronzetti, Party of Socialists and Democrats",
    "singapore: Tharman Shanmugaratnam, People's Action Party",
    "timor-leste: José Ramos-Horta, Revolutionary Front for an Independent East Timor",
    "timor-leste: Xanana Gusmão, Revolutionary Front for an Independent East Timor",
    "togo: Faure Essozimna Gnassingbé, Rally of the Togolese People",
    "united-kingdom: Andy Burnham, Co-operative Party",
    "uzbekistan: Shavkat Mirziyoyev, Communist Party of the Soviet Union",
    "zimbabwe: Emmerson Mnangagwa, Zimbabwe African People's Union",
  ].toSorted((a, b) => left.indexOf(a) - left.indexOf(b)));
  none("ended parties", ({ slug }) => believed(slug).find(({ partyName, isCurrent }) => isCurrent && /Soviet Union|Hungarian Democratic Forum|Togolese People|Action Congress/.test(partyName ?? ""))?.personName);
});

test("where no party can be given as somebody's own, the Factbook's stands with the year of its result", () => {
  const said = (slug: string, person: string) => { const { party, result } = cardOf(slug, person)!; return [party, result]; };
  const OF = "in the CIA World Factbook’s result of";
  assert.deepEqual(said("mexico", "Claudia Sheinbaum"), [null, `Movement for National Regeneration (MORENA) ${OF} 2024`]);
  assert.deepEqual(said("moldova", "Maia Sandu"), [null, `Party of Action and Solidarity (PAS) ${OF} 2024`]);
  assert.deepEqual(said("bosnia-and-herzegovina", "Željko Komšić"), [null, `Democratic Front (DF) ${OF} 2022`]);
  assert.deepEqual(said("timor-leste", "José Ramos-Horta"), [null, `National Congress for Timorese Reconstruction (CNRT) ${OF} 2022`]);
  assert.deepEqual(said("c-te-d-ivoire", "Alassane Ouattara"), [null, `Rally of the Republicans (RDR) ${OF} 2025`]);
  // Rabuka stood in no presidential vote, and nothing else dates either of his two parties.
  assert.deepEqual(said("fiji", "Sitiveni Rabuka"), [null, undefined]);
  // What both sources say stays, also under another spelling, and so does a coalition beside the party in it.
  assert.deepEqual(said("uruguay", "Yamandú Orsi"), ["Broad Front", undefined]);
  assert.deepEqual(said("argentina", "Javier Milei"), ["Freedom Advances", undefined]);
  assert.deepEqual(said("pakistan", "Shehbaz Sharif"), ["Pakistan Muslim League (N)", undefined]);
  assert.deepEqual(said("bosnia-and-herzegovina", "Denis Bećirović"), ["Social Democratic Party of Bosnia and Herzegovina", undefined]);
  // A result for the presidency in 2021 says nothing of somebody who took another post in 2026.
  assert.deepEqual(said("bulgaria", "Rumen Radev"), ["Progressive Bulgaria", undefined]);
});

test("a party the importer has stored since the memberships were read is its later word", () => {
  const [row] = PLACES.fiji.leaders.filter(({ personName }) => personName === "Sitiveni Rabuka");
  const party = (partyName: string) => withBelievedParties([{ ...row, partyName }], PLACES.fiji.government, TODAY)[0].partyName;
  // A former holder has no party that was gone when the post was taken, and keeps one that ended later.
  const before = (startDate: string) => withBelievedParties([{ ...row, partyName: "Action Congress of Nigeria", startDate, isCurrent: false }], null, TODAY)[0].partyName;
  assert.deepEqual([before("2015-05-29"), before("2007-05-29")], [null, "Action Congress of Nigeria"]);
  assert.deepEqual([party("A Party Founded Later"), party("Soqosoqo ni Vakavulewa ni Taukei")], ["A Party Founded Later", null]);
});

test("the last change at the top is never earlier than a change on record", () => {
  none("last change", ({ head, state }) => {
    const latest = lastChange([head, state])?.holder.since;
    return latest && [head, state].map((post) => post?.holder.since).find((since) => since && since > latest && since.length === 10 && Date.parse(since) - Date.parse(latest) > 8 * 86_400_000);
  });
});

test("the next election is the earliest one still to come", () => {
  none("next election", ({ elections: { ahead } }) => {
    const [next] = nextElections(ahead);
    if (!next) return false;
    if (next.date.length === 10 ? next.date < TODAY : next.date.length === 7 ? next.date < TODAY.slice(0, 7) : next.date < TODAY.slice(0, 4)) return `${next.date} is behind`;
    return ahead.find(({ date }) => date.slice(0, 4) < next.date.slice(0, 4))?.date;
  });
  const next = (slug: string) => places.find((place) => place.slug === slug)?.elections.ahead[0];
  assert.deepEqual([next("india")?.name, next("india")?.date, next("india")?.how], ["Presidential election", "2027-07", "indirect"]);
  assert.equal(next("austria")?.date, "2028");
});

test("a chamber the source calls dissolved or not functional has no share of women, and a real zero stands", () => {
  const said = (slug: string) => { const place = places.find((each) => each.slug === slug)!; return womenInWords(chambersOf(place.government), place.elections.held); };
  const empty = places.flatMap(({ slug, government }) => chambersOf(government).flatMap(({ name, unseated }) => (unseated ? [`${slug}: ${name} ${unseated}`] : [])));
  assert.deepEqual(empty, ["haiti: Chamber of Deputies was not functional", "haiti: Senate was not functional", "nepal: House of Representatives had been dissolved", "thailand: House of Representatives had been dissolved"]);
  assert.equal(said("nepal"), "Women hold 37.3% of seats in the National Assembly. When the Factbook’s entry was archived in January 2026, the House of Representatives had been dissolved, so no share of women is given for it.");
  assert.equal(said("haiti"), "When the Factbook’s entry was archived in January 2026, the Chamber of Deputies was not functional, so no share of women is given for it.");
  assert.equal(said("tuvalu"), "Women hold 0% of seats.");
  assert.match(said("oman")!, /Women hold 0% of seats in the Shura Council/);
  // Councils put in the place of a dissolved parliament have members.
  for (const slug of ["guinea", "mali", "niger", "ecuador"]) assert.match(said(slug)!, /^Women hold \d/);
});

test("Nepal: the day of a vote for parliament is not the day of a president elected by a college until 2028", () => {
  const nepal = places.find(({ slug }) => slug === "nepal")!.elections;
  // Its own next vote is counted from the last one.
  assert.deepEqual([...nepal.passed, ...nepal.ahead, ...nepal.lapsed].filter(({ office }) => office === "executive").map(({ date, state, how }) => [date, state, how]), [["2028", "estimate", "indirect"]]);
  assert.ok(nepal.passed.some(({ office, date }) => office === "lower" && date === "2026-03-05"));
  // Everywhere else the source's date for a president stands, also where parliament votes on the same day.
  const without = places.flatMap(({ slug, government, isOwnState }) => {
    const text = lineOf(government, "Executive branch", "expected date of next election");
    return text && partialDate(text) && !factbookVotes(government, "expected date of next election", isOwnState).some(({ office }) => office === "executive") ? [slug] : [];
  });
  assert.deepEqual(without, ["nepal"]);
  assert.equal(places.find(({ slug }) => slug === "nicaragua")!.elections.passed.find(({ office }) => office === "executive")?.date, "2026-11-01");
});

test("every line on the next vote is dated or quoted, unless it says nothing or its members are not elected", () => {
  const HEADINGS = { "Executive branch": null, "Legislative branch": "only", "Legislative branch - lower chamber": "lower", "Legislative branch - upper chamber": "upper" } as const;
  none("expected dates", ({ government, isOwnState }) => {
    const chambers = chambersOf(government);
    for (const [heading, slot] of Object.entries(HEADINGS)) {
      const line = lineOf(government, heading, "expected date of next election");
      if (!line || /^(?:N\/?A|TBD|unknown|none)$/i.test(line) || (slot && chambers.some((each) => each.slot === slot && (each.filled === "by appointment" || isUnelected(each))))) continue;
      const alone = { ...government, ...Object.fromEntries(Object.keys(HEADINGS).filter((each) => each !== heading).map((each) => [each, { ...(government?.[each] as object), "expected date of next election": undefined }])) };
      if (factbookVotes(alone, "expected date of next election", isOwnState).length + factbookQuotes(alone, isOwnState).length === 0) return `${heading}: ${line}`;
    }
  });
});

test("an expected vote is ahead, due, lapsed, quoted, or answered by a vote of its year or a new holder of the post", () => {
  const YEAR = /\b20\d\d\b/g;
  none("expected votes", ({ government, isOwnState, printed, elections: { ahead, passed, lapsed, held } }) =>
    factbookVotes(government, "expected date of next election", isOwnState).find(({ office, date }) => ![...ahead, ...passed, ...lapsed].some((each) => each.office === office) && !held.some((each) => each.date.slice(0, 4) >= date.slice(0, 4)) && !(office === "executive" && printed.some(({ since }) => since !== null && since >= date)))?.name,
  );
  const open = (slug: string) => { const { elections } = places.find((place) => place.slug === slug)!; return unsettledInWords(elections); };
  assert.match(open("greenland"), /expected the Parliament election in 2025, and no result is on record/);
  assert.match(open("ukraine"), /not held because Ukraine has been under martial law/);
  assert.match(open("eritrea"), /presidential election the CIA World Factbook says: “postponed indefinitely”/);
  // Its own entry dates that vote December 28, 2025.
  assert.equal(open("burma"), "");
  none("quotes", ({ elections }) => unsettledInWords(elections).match(YEAR)?.find((year) => year > "2025"));
});

test("the result that opens the Elections section is the newest the source prints, or the page says which vote came after", () => {
  none("results", ({ government, elections: { held } }) => {
    const [vote] = presidentialVotes(government);
    if (!vote) return false;
    const shown = unreadVote(government)?.year ?? vote.year;
    const printed = lineOf(government, "Executive branch", "most recent election date")?.match(/^\d{1,2} [A-Z][a-z]+ (\d{4})$/)?.[1];
    return printed && Number(printed) > shown && !voteAfter(held, shown) ? `${shown}, dated ${printed}` : false;
  });
  const newest = (slug: string) => [unreadVote(PLACES[slug].government)?.year ?? null, presidentialVotes(PLACES[slug].government)[0].year];
  assert.deepEqual(["argentina", "costa-rica", "peru", "taiwan", "kazakhstan", "cyprus", "venezuela"].map(newest), [[null, 2023], [null, 2022], [null, 2021], [null, 2024], [null, 2022], [2023, 2018], [2024, 2018]]);
});

test("a body whose members are all appointed has no election to come", () => {
  none("appointed", ({ government, elections }) => {
    const appointed = chambersOf(government).filter(({ filled }) => filled === "by appointment").map(({ name }) => name);
    return [...elections.ahead, ...elections.passed].find(({ name }) => appointed.includes(name.replace(/ election$/, "")))?.name;
  });
});

test("a commission the pope appoints is not elected", () => {
  assert.equal(chambersOf(PLACES["holy-see-vatican-city"].government)[0].filled, "by appointment");
});

test("nothing the Almanac prints is denied: a date of a vote and a list of seats both find their way up", () => {
  none("dates", ({ government, elections }) => {
    const printed = ["Executive branch", "Legislative branch", "Legislative branch - lower chamber"].map((heading) => lineOf(government, heading, "most recent election date")).find((text) => text && /^\d{1,2} [A-Z]\w+ \d{4}/.test(text));
    return printed && elections.held.length === 0 && !chambersOf(government).every(({ filled }) => filled === "by appointment") ? printed : false;
  });
  none("lists", ({ government }) => {
    const has = ["Legislative branch", "Legislative branch - lower chamber", "Legislative branch - upper chamber"].some((heading) => lineOf(government, heading, "parties elected and seats per party"));
    return has && !partyListAnchor(government);
  });
});

test("the link to the Factbook's list of parties, and every link inside the Almanac, leads to something the page prints", () => {
  none("links", ({ slug, government }) => {
    if (!government) return false;
    const page = renderToStaticMarkup(createElement(Almanac, { place: slug, sections: { government }, facts: {}, retrievedAt: EDITION }));
    const ids = new Set([...page.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
    return [partyListAnchor(government), ...[...page.matchAll(/ href="(#[^"]+)"/g)].map(([, href]) => href)].filter((href) => href && !ids.has(href.slice(1))).join(" ");
  });
});

test("every map can be laid out, has a head of government where one is on record, and points to nothing that is not there", () => {
  none("maps", ({ reading: { bodies, powers, quotes }, isOwnState, head, printed }) => {
    if (!isOwnState || powers.length < 2) return false;
    layoutGovernment(bodies, powers);
    if (!governmentFinding({ bodies, powers })) return "no finding";
    if (bodies.some(({ origin }) => /under the map/.test(origin ?? "")) && quotes.length === 0) return "points under the map, where nothing is";
    if (bodies.some(({ origin }) => /\bbelow\b/.test(origin ?? "") && !/quotes/.test(origin ?? ""))) return "points below";
    if (printed.length === 2 && head && !bodies.some(({ id, facts = [] }) => id === "head" || facts.some((fact) => /head of government/i.test(fact)))) return "no head of government";
    const legislature = bodies.find(({ id }) => id === "legislature");
    return legislature?.chambers?.some(({ name }) => name === legislature.name) ? "one chamber drawn as the whole parliament" : false;
  });
});

test("a body the source names twice, one word apart, is one box", () => {
  const names = places.find(({ slug }) => slug === "san-marino")?.reading.bodies.map(({ name }) => name) ?? [];
  assert.equal(names.filter((name) => /General Council/.test(name)).length, 1);
});

test("a line on independence is cut only between its clauses", () => {
  none("brackets", ({ government }) => {
    const line = lineOf(government, "Independence");
    const cut = line === null ? "" : firstClause(line);
    return (cut.split("(").length !== cut.split(")").length || (line !== null && cut === "")) && cut;
  });
});

test("official names are the source's long forms, whole", () => {
  none("names", ({ government }) => officialNames(government, [])?.names.find(({ value }) => /^none|disputed|;/i.test(value) || value.split("(").length !== value.split(")").length)?.value);
});

test("remarks have no numbers of their own and no names in capitals", () => {
  none("remarks", ({ government }) => {
    const { authority, others } = remarksOn(government);
    return [authority, ...others].find((text) => text && (/\bnote ?\d* ?:/i.test(text) || /[A-Z][a-z]+ [A-Z]{5,}\b/.test(text)));
  });
  assert.match(remarksOn(PLACES.china.government).authority ?? "", /^Ultimate authority rests with the Communist Party/);
});

test("courts and constitution leave the Almanac only where they are printed whole above it", () => {
  const { subjects } = buildAlmanac({ government: PLACES.uruguay.government }, ["government--judicial-branch"]);
  const [government] = subjects;
  assert.deepEqual(government.above.map(({ id }) => id), ["government--judicial-branch"]);
  assert.ok(!government.themes.some(({ columns, wide }) => JSON.stringify([columns, wide]).includes("government--judicial-branch")));
});

test("a cabinet puts the senior posts first and one person once", () => {
  const row = (personName: string, officeName: string): LeaderRow => ({ personName, officeName, officeType: "cabinet", partyName: null, startDate: null, endDate: null, isCurrent: true });
  const rows = [row("Ann Able", "Min. of Culture"), row("Bea Best", "Min. of Finance"), row("Cat Cole", "Min. of Foreign Affairs"), row("Dan DOVE, Dr.", "Min. of Civil Defense"), row("Bea Best", "Dep. Prime Min.")];
  assert.deepEqual(cabinetOf(rows).map(({ person, role }) => `${person}: ${role}`), ["Bea Best: Deputy Prime Minister; Finance", "Cat Cole: Foreign Affairs", "Ann Able: Culture", "Dan Dove: Civil Defense"]);
});

test("the Almanac writes every date month first, as the rest of the page does", () => {
  none("dates", ({ slug, government }) => {
    if (!government) return false;
    const text = renderToStaticMarkup(createElement(Almanac, { place: slug, sections: { government }, facts: {}, retrievedAt: EDITION })).replace(/<[^>]+>/g, " ");
    return text.match(/\b\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/)?.[0];
  });
});

test("the link from the partial membership lists to the Factbook's own list leads to it", () => {
  // The recorded sections leave this heading out, so it is written here as the Factbook writes it.
  const page = renderToStaticMarkup(createElement(Almanac, { place: "sample", sections: { government: { "International organization participation": { text: "FAO, IMF, UN" } } }, facts: {}, retrievedAt: EDITION }));
  assert.match(page, new RegExp(`id="${FACTBOOK_MEMBERSHIPS}"`));
});

test("a field the source fills in with NA is no words of its own on any page part", () => {
  none("NA", ({ government }) => Object.entries(government ?? {}).flatMap(([heading, fields]) => Object.keys((fields as object) ?? {}).map((field) => lineOf(government, heading, field))).find((line) => line !== null && /^N\/?A\.?$/.test(line)));
});
