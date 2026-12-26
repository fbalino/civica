/**
 * Brazil — merged adapter for the two chambers of Congresso Nacional:
 *   - Câmara dos Deputados (`camara_br`):  REST JSON  /api/v2/proposicoes
 *   - Senado Federal       (`senado_br`):  REST JSON  /materia/atualizadas
 *
 * Both feeds return Portuguese titles. The shared summariser produces
 * an English plain-language summary at sync time.
 *
 * Each chamber reports a structured outcome. A failure in either chamber
 * makes the aggregate scheduled sync fail before it writes rows or advances
 * source freshness. This is especially important because the Câmara API has
 * been observed to return upstream 504s at peak load.
 *
 * `bodyId` is resolved from `governmentBodies.chamber_type`:
 *   - "lower" → Câmara dos Deputados
 *   - "upper" → Senado Federal
 *
 * License: open per LAI 12.527/2011 (Brazil's Access to Information
 * law). Both chambers publish the data without a more restrictive
 * licence.
 */

import { eq } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "@/lib/db/schema";
import { governmentBodies } from "@/lib/db/schema";
import type {
  BillFetchBatch,
  BillIngestDraft,
  BillSourceFailureCode,
  BillSourceFetchOutcome,
} from "../types";
import {
  failedBillSourceHttpOutcome,
  failedBillSourceOutcome,
  failedBillSourceRequestOutcome,
  finalizeBillSourceMapping,
} from "../source-outcome";
import { statusToStage } from "../stage";
import { fetchPublisher } from "@/lib/net/publisher-fetch";

const CAMARA_SOURCE_ID = "camara_br";
const SENADO_SOURCE_ID = "senado_br";

type ChamberFetchResult<T> = {
  rows: T[];
  outcome: BillSourceFetchOutcome;
};

function failedFetch<T>(
  sourceId: string,
  code: BillSourceFailureCode,
  error: string,
  fetched = 0,
): ChamberFetchResult<T> {
  return {
    rows: [],
    outcome: failedBillSourceOutcome(sourceId, code, error, fetched),
  };
}

function successfulFetch<T>(
  sourceId: string,
  rows: T[],
): ChamberFetchResult<T> {
  return {
    rows,
    outcome: {
      sourceId,
      status: "success",
      fetched: rows.length,
      mapped: 0,
    },
  };
}

/* ---------- Câmara (lower house) ---------- */

interface CamaraRaw {
  id?: number;
  uri?: string;
  siglaTipo?: string;
  numero?: number;
  ano?: number;
  ementa?: string;
  dataApresentacao?: string;
}
interface CamaraResponse {
  dados?: CamaraRaw[];
}

async function fetchCamara(
  limit: number,
): Promise<ChamberFetchResult<CamaraRaw>> {
  // The /proposicoes endpoint requires a date filter or specific
  // ordering; "ordem=DESC, ordenarPor=id" returns the freshest IDs.
  const url = `https://dadosabertos.camara.leg.br/api/v2/proposicoes?siglaTipo=PL,PEC,PLP,PDL&itens=${limit}&ordem=DESC&ordenarPor=id`;
  try {
    const res = await fetchPublisher(url, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
      // 60s — Câmara is occasionally slow.
      timeoutMs: 60_000,
    });
    if (!res.ok) {
      return {
        rows: [],
        outcome: failedBillSourceHttpOutcome(CAMARA_SOURCE_ID, res.status),
      };
    }
    const json = (await res.json()) as CamaraResponse;
    if (!Array.isArray(json.dados)) {
      return failedFetch(
        CAMARA_SOURCE_ID,
        "source_schema_invalid",
        "response omitted the dados array",
      );
    }
    return successfulFetch(CAMARA_SOURCE_ID, json.dados);
  } catch (error) {
    return {
      rows: [],
      outcome: failedBillSourceRequestOutcome(CAMARA_SOURCE_ID, error),
    };
  }
}

/* ---------- Senado (upper house) ---------- */

interface SenadoMateria {
  IdentificacaoMateria?: {
    CodigoMateria?: string;
    SiglaSubtipoMateria?: string;
    NumeroMateria?: string;
    AnoMateria?: string;
    DescricaoIdentificacaoMateria?: string;
  };
  DadosBasicosMateria?: {
    EmentaMateria?: string;
    DataApresentacao?: string;
  };
  AtualizacoesRecentes?: {
    Atualizacao?: Array<{
      InformacaoAtualizada?: string;
      DataUltimaAtualizacao?: string;
    }>;
  };
}
interface SenadoResponse {
  ListaMateriasAtualizadas?: {
    Materias?: { Materia?: SenadoMateria | SenadoMateria[] };
  };
}

/** Subtipo codes that represent actual bills/legislation we want to
 * surface, filtered out of REQ/RQS/etc which are administrative. */
const SENADO_BILL_TYPES = new Set([
  "PL",
  "PEC",
  "PLP",
  "PLN",
  "PDL",
  "PDS",
  "PRS",
  "MPV",
  "PLC",
]);

async function fetchSenado(): Promise<ChamberFetchResult<SenadoMateria>> {
  const now = new Date();
  const ano = now.getFullYear();
  const mes = String(now.getMonth() + 1).padStart(2, "0");
  // Pull anything updated in the last 30 days. The API caps numdias
  // at 30 (returns 400 for higher values). The response includes
  // mixed material types; we filter to bill subtypes below.
  const url = `https://legis.senado.leg.br/dadosabertos/materia/atualizadas?ano=${ano}&mes=${mes}&numdias=30`;
  try {
    const res = await fetchPublisher(url, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
      timeoutMs: 60_000,
    });
    if (!res.ok) {
      return {
        rows: [],
        outcome: failedBillSourceHttpOutcome(SENADO_SOURCE_ID, res.status),
      };
    }
    const json = (await res.json()) as SenadoResponse;
    if (!json.ListaMateriasAtualizadas) {
      return failedFetch(
        SENADO_SOURCE_ID,
        "source_schema_invalid",
        "response omitted ListaMateriasAtualizadas",
      );
    }
    const m = json.ListaMateriasAtualizadas.Materias?.Materia;
    const rows = !m ? [] : Array.isArray(m) ? m : [m];
    return successfulFetch(SENADO_SOURCE_ID, rows);
  } catch (error) {
    return {
      rows: [],
      outcome: failedBillSourceRequestOutcome(SENADO_SOURCE_ID, error),
    };
  }
}

/* ---------- shape helpers ---------- */

function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function camaraDraft(
  b: CamaraRaw,
  jurisdictionId: string,
  bodyId: string | null,
): BillIngestDraft | null {
  if (!b.id) return null;
  const presentationDate = isoDate(b.dataApresentacao);
  // Câmara's /proposicoes list endpoint only exposes `ano` (legislative year)
  // rather than a day-level update timestamp; `bills.last_action_date` is NOT NULL.
  // Use `dataApresentacao` when present, otherwise anchor stably to Jan 1 of the
  // published legislative year (never today's date), and skip rows without either.
  const yearAnchor =
    typeof b.ano === "number" && Number.isInteger(b.ano) && b.ano >= 1900 && b.ano <= 2200
      ? `${b.ano}-01-01`
      : null;
  const lastAction = presentationDate ?? yearAnchor;
  if (!lastAction) return null;
  const identifier =
    b.siglaTipo && b.numero != null && b.ano != null
      ? `${b.siglaTipo} ${b.numero}/${b.ano}`
      : `Proposição ${b.id}`;
  const formal = b.ementa?.trim() || identifier;
  return {
    jurisdictionId,
    bodyId,
    sourceId: CAMARA_SOURCE_ID,
    externalId: `cd-${b.id}`,
    title: identifier,
    longTitle: formal !== identifier ? formal : null,
    stage: statusToStage(null),
    rawStatus: null,
    introducedDate: presentationDate,
    lastActionDate: lastAction,
    lastActionText: null,
    sponsorName: null,
    sponsorParty: null,
    url: `https://www.camara.leg.br/propostas-legislativas/${b.id}`,
    textUrl: null,
    voteYes: null,
    voteNo: null,
    voteAbstain: null,
    raw: b,
  };
}

function senadoDraft(
  m: SenadoMateria,
  jurisdictionId: string,
  bodyId: string | null,
): BillIngestDraft | null {
  const id = m.IdentificacaoMateria?.CodigoMateria;
  const sub = m.IdentificacaoMateria?.SiglaSubtipoMateria;
  if (!id || !sub || !SENADO_BILL_TYPES.has(sub)) return null;

  const identifier =
    m.IdentificacaoMateria?.DescricaoIdentificacaoMateria?.trim() ||
    (m.IdentificacaoMateria?.NumeroMateria && m.IdentificacaoMateria?.AnoMateria
      ? `${sub} ${parseInt(m.IdentificacaoMateria.NumeroMateria, 10)}/${m.IdentificacaoMateria.AnoMateria}`
      : `${sub} ${id}`);
  const formal = m.DadosBasicosMateria?.EmentaMateria?.trim() || identifier;

  const updates = m.AtualizacoesRecentes?.Atualizacao ?? [];
  const lastUpdate = updates
    .map((u) => u.DataUltimaAtualizacao ?? "")
    .filter(Boolean)
    .sort()
    .pop();
  const introduced = isoDate(m.DadosBasicosMateria?.DataApresentacao);
  const lastAction = isoDate(lastUpdate) ?? introduced;
  if (!lastAction) return null;

  return {
    jurisdictionId,
    bodyId,
    sourceId: SENADO_SOURCE_ID,
    externalId: `sf-${id}`,
    title: identifier,
    longTitle: formal !== identifier ? formal : null,
    stage: statusToStage(null),
    rawStatus: null,
    introducedDate: introduced,
    lastActionDate: lastAction,
    lastActionText: null,
    sponsorName: null,
    sponsorParty: null,
    url: `https://www25.senado.leg.br/web/atividade/materias/-/materia/${id}`,
    textUrl: null,
    voteYes: null,
    voteNo: null,
    voteAbstain: null,
    raw: m,
  };
}

/* ---------- public entrypoint ---------- */

export async function fetchBRBillsForSync(opts: {
  jurisdictionId: string;
  db: NeonHttpDatabase<typeof schema>;
  /** Per-chamber cap. Total returned ≤ 2 × limit. Default 50/each. */
  limit?: number;
}): Promise<BillFetchBatch> {
  const limit = opts.limit ?? 50;

  const bodies = await opts.db
    .select({
      id: governmentBodies.id,
      chamberType: governmentBodies.chamberType,
    })
    .from(governmentBodies)
    .where(eq(governmentBodies.jurisdictionId, opts.jurisdictionId));
  const bodyByChamber = new Map<string, string>();
  for (const b of bodies) {
    if (b.chamberType) bodyByChamber.set(b.chamberType, b.id);
  }
  const lowerBodyId = bodyByChamber.get("lower") ?? null;
  const upperBodyId = bodyByChamber.get("upper") ?? null;

  // Run both fetches in parallel — neither depends on the other.
  const [camara, senado] = await Promise.all([
    fetchCamara(limit),
    fetchSenado(),
  ]);

  const camaraDrafts = camara.rows
    .map((b) => camaraDraft(b, opts.jurisdictionId, lowerBodyId))
    .filter((d): d is BillIngestDraft => d !== null);

  const senadoDrafts = senado.rows
    .map((m) => senadoDraft(m, opts.jurisdictionId, upperBodyId))
    .filter((d): d is BillIngestDraft => d !== null)
    .slice(0, limit);
  const senadoRowsAreExplicitlyNonBill =
    senado.rows.length > 0 &&
    senado.rows.every((row) => {
      const id = row.IdentificacaoMateria?.CodigoMateria;
      const subtype = row.IdentificacaoMateria?.SiglaSubtipoMateria;
      return Boolean(id && subtype && !SENADO_BILL_TYPES.has(subtype));
    });

  // Dedupe by `${sourceId}:${externalId}` — chambers share the
  // namespace prefix so collisions across feeds are vanishingly rare,
  // but a defensive de-dupe protects against retries within a single
  // run.
  const seen = new Set<string>();
  const out: BillIngestDraft[] = [];
  for (const d of [...camaraDrafts, ...senadoDrafts]) {
    const key = `${d.sourceId}:${d.externalId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(d);
  }
  const camaraOutcome = finalizeBillSourceMapping(
    camara.outcome,
    out.filter((draft) => draft.sourceId === CAMARA_SOURCE_ID).length,
    {
      zeroMappedError: `${camara.rows.length} Câmara record(s) produced zero mappable bill drafts`,
    },
  );
  const senadoOutcome = finalizeBillSourceMapping(
    senado.outcome,
    out.filter((draft) => draft.sourceId === SENADO_SOURCE_ID).length,
    {
      benignEmptyReason: senadoRowsAreExplicitlyNonBill
        ? "no_bill_records_in_period"
        : undefined,
      zeroMappedError: `${senado.rows.length} Senado record(s) produced zero mappable bill drafts`,
    },
  );
  return {
    drafts: out,
    sourceOutcomes: [camaraOutcome, senadoOutcome],
  };
}
