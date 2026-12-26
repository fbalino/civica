import assert from "node:assert/strict";import test from "node:test";import { constitutions, jurisdictions, sources } from "@/lib/db/schema";import { upsertConstitution,replaceTopicExcerpts,syncConstitutions,type ParsedSection } from "../sync-constitutions";
function harness(){let constitution:Record<string,unknown>|null=null;let excerpts:Array<Record<string,unknown>>=[];let writes=0;const db={select:()=>({from:()=>({where:()=>({limit:async()=>constitution?[constitution]:[]})})}),insert:(table:unknown)=>({values:(v:Record<string,unknown>|Record<string,unknown>[])=>{const run=()=>{if(table===constitutions){constitution={id:"c1",...(v as Record<string,unknown>)};writes++;return constitution;}excerpts.push(...structuredClone(v as Record<string,unknown>[]));writes++;return{};};return{returning:async()=>[{id:run().id}],then:(resolve:(v:unknown)=>void)=>resolve(run())};}}),update:()=>({set:(v:Record<string,unknown>)=>({where:async()=>{constitution={...constitution,...structuredClone(v)};writes++;}})}),delete:()=>({where:async()=>{excerpts=[];writes++;}})};return{db:db as never,state:()=>({constitution:(()=>{const c=structuredClone(constitution);if(c)delete c.lastFetched;return c;})(),excerpts:structuredClone(excerpts)}),writes:()=>writes};}
const values={constituteProjectId:"canada_2022",year:1982,yearUpdated:2022,fullTextHtml:"<h2>Rights</h2>",structuredArticles:[]};const article={sectionId:"rights",headingLabel:"Rights",headingLevel:2,html:"",excerptHtml:"<p>Everyone has rights.</p>",text:"Everyone has rights.",topics:["rights"]} as ParsedSection;
test("constitution and excerpt reruns converge",async()=>{const s=harness();const id=await upsertConstitution(s.db,"j1",values);await replaceTopicExcerpts(s.db,"j1",id,[article]);const first=s.state();const id2=await upsertConstitution(s.db,"j1",values);await replaceTopicExcerpts(s.db,"j1",id2,[article]);assert.deepEqual(s.state(),first);assert.equal(s.state().excerpts.length,1);});
test("empty excerpt fixture produces no rows",async()=>{const s=harness();assert.equal(await replaceTopicExcerpts(s.db,"j1","c1",[{...article,excerptHtml:null}]),0);assert.equal(s.state().excerpts.length,0);});

test("partial constitution failures never stamp constitute_project freshness while a clean run does", async () => {
  const jurList = [
    { id: "11111111-1111-4111-8111-111111111111", slug: "kosovo", name: "Kosovo", iso3: "XKX" },
    { id: "22222222-2222-4111-8111-222222222222", slug: "palestine", name: "Palestine", iso3: "PSE" },
  ];
  const makeSyncDb = () => {
    let sourceStamps = 0;
    const db = {
      select: () => ({
        from: (table: unknown) => ({
          where: () => ({ limit: async () => [] }),
          then: (resolve: (v: unknown) => void) =>
            resolve(table === jurisdictions ? jurList : []),
        }),
      }),
      insert: (table: unknown) => ({
        values: () => {
          const id = table === constitutions ? "33333333-3333-4111-8111-333333333333" : "row-id";
          return {
            returning: async () => [{ id }],
            then: (resolve: (v: unknown) => void) => resolve({ id }),
          };
        },
      }),
      update: (table: unknown) => ({
        set: () => ({
          where: async () => {
            if (table === sources) sourceStamps += 1;
          },
        }),
      }),
      delete: () => ({ where: async () => {} }),
      execute: async () => [{ written_count: 1, history_complete: true }],
    };
    return { db: db as never, sourceStamps: () => sourceStamps };
  };

  const originalFetch = globalThis.fetch;
  try {
    let failSecond = true;
    globalThis.fetch = (async (url: string | URL) => {
      const s = String(url);
      if (s.includes("/constitutions?")) {
        return new Response(
          JSON.stringify([
            { id: "Kosovo_2016", country_id: "Kosovo", country: "Kosovo", in_force: true, year_enacted: "2008", year_updated: "2016" },
            { id: "Palestine_2005", country_id: "Palestine", country: "Palestine", in_force: true, year_enacted: "2003", year_updated: "2005" },
          ]),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (s.includes("/locations?")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (s.includes("cons_id=Kosovo_2016")) {
        return new Response(
          JSON.stringify({
            title: "Kosovo",
            html: '<div class="section" id="art1"><h2>Article 1</h2><p>Republic</p></div>',
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (s.includes("cons_id=Palestine_2005")) {
        if (failSecond) {
          return new Response("upstream error", { status: 404 });
        }
        return new Response(
          JSON.stringify({
            title: "Palestine",
            html: '<div class="section" id="art1"><h2>Article 1</h2><p>Basic Law</p></div>',
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      throw new Error(`Unexpected fetch URL in fixture: ${s}`);
    }) as typeof fetch;

    // Partial failure (1 written, 1 failed) must NOT stamp constitute_project.
    const partialDb = makeSyncDb();
    const partial = await syncConstitutions({
      db: partialDb.db,
      atlasReleaseId: "atlas-test",
      politenessDelayMs: 0,
      onProgress: () => {},
    });
    assert.equal(partial.written, 1);
    assert.equal(partial.failed.length, 1);
    assert.equal(partialDb.sourceStamps(), 0);

    // Clean run (2 written, 0 failed) MUST stamp constitute_project once.
    failSecond = false;
    const cleanDb = makeSyncDb();
    const clean = await syncConstitutions({
      db: cleanDb.db,
      atlasReleaseId: "atlas-test",
      politenessDelayMs: 0,
      onProgress: () => {},
    });
    assert.equal(clean.written, 2);
    assert.equal(clean.failed.length, 0);
    assert.equal(cleanDb.sourceStamps(), 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
