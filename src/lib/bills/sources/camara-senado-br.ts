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
import { parseIsoCalendarDate } from "../date";
import { statusToStage } from "../stage";
import { fetchPublisher, publisherCutoffAtMs } from "@/lib/net/publisher-fetch";

const CAMARA_SOURCE_ID = "camara_br";
const SENADO_SOURCE_ID = "senado_br";
const CAMARA_DETAIL_CONCURRENCY = 4;
const CAMARA_DETAIL_TIMEOUT_MS = 20_000;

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
interface CamaraStatusProposicao {
  dataHora?: string | null;
  descricaoTramitacao?: string | null;
  descricaoSituacao?: string | null;
  despacho?: string | null;
  url?: string | null;
}
interface CamaraDetailRaw extends CamaraRaw {
  statusProposicao?: CamaraStatusProposicao | null;
}
interface CamaraResponse {
  dados?: CamaraRaw[];
}
interface CamaraDetailResponse {
  dados?: CamaraDetailRaw;
}

type CamaraDetailFetchResult =
  | { ok: true; detail: CamaraDetailRaw }
  | { ok: false; code: BillSourceFailureCode; error: string };

async function fetchCamaraDetail(id: number): Promise<CamaraDetailFetchResult> {
  if (Date.now() >= publisherCutoffAtMs()) {
    return {
      ok: false,
      code: "upstream_timeout",
      error: "publisher request cutoff reached before fetching Câmara detail",
    };
  }
  const url = `https://dadosabertos.camara.leg.br/api/v2/proposicoes/${id}`;
  try {
    const res = await fetchPublisher(url, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
      timeoutMs: CAMARA_DETAIL_TIMEOUT_MS,
    });
    if (!res.ok) {
      const outcome = failedBillSourceHttpOutcome(CAMARA_SOURCE_ID, res.status);
      return {
        ok: false,
        code: outcome.status === "failed" ? outcome.code : "source_http_error",
        error:
          outcome.status === "failed"
            ? outcome.error
            : `publisher returned HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as CamaraDetailResponse;
    if (
      !json ||
      typeof json.dados !== "object" ||
      json.dados === null ||
      Array.isArray(json.dados)
    ) {
      return {
        ok: false,
        code: "source_schema_invalid",
        error: "detail response omitted the dados object",
      };
    }
    if (json.dados.id !== id) {
      return {
        ok: false,
        code: "source_schema_invalid",
        error: `detail response id ${String(json.dados.id ?? "missing")} did not match requested proposition ${id}`,
      };
    }
    return { ok: true, detail: json.dados };
  } catch (error) {
    const outcome = failedBillSourceRequestOutcome(CAMARA_SOURCE_ID, error);
    return {
      ok: false,
      code:
        outcome.status === "failed" ? outcome.code : "upstream_network_error",
      error:
        outcome.status === "failed"
          ? outcome.error
          : "publisher detail request failed",
    };
  }
}

async function fetchCamaraDetailsBounded(
  rows: readonly CamaraRaw[],
): Promise<Array<{ row: CamaraRaw; detailResult: CamaraDetailFetchResult }>> {
  const results = new Array<{
    row: CamaraRaw;
    detailResult: CamaraDetailFetchResult;
  }>(rows.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < rows.length) {
      const index = nextIndex++;
      const row = rows[index]!;
      if (!row.id) {
        results[index] = {
          row,
          detailResult: {
            ok: false,
            code: "source_mapping_failed",
            error: "Câmara list record omitted required id",
          },
        };
        continue;
      }
      const detailResult = await fetchCamaraDetail(row.id);
      results[index] = { row, detailResult };
    }
  }

  const workerCount = Math.min(CAMARA_DETAIL_CONCURRENCY, rows.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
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

function camaraDraft(
  listRow: CamaraRaw,
  detail: CamaraDetailRaw,
  jurisdictionId: string,
  bodyId: string | null,
): BillIngestDraft | null {
  if (listRow.id == null || detail.id !== listRow.id) return null;
  const id = detail.id;
  const rawPresentation = detail.dataApresentacao ?? listRow.dataApresentacao;
  const presentationDate = parseIsoCalendarDate(rawPresentation);
  if (rawPresentation?.trim() && !presentationDate) return null;
  const status = detail.statusProposicao ?? null;
  const rawStatusDate = status?.dataHora;
  const statusDate = parseIsoCalendarDate(rawStatusDate);
  if (rawStatusDate?.trim() && !statusDate) return null;
  const lastAction = statusDate ?? presentationDate;
  // Never fabricate a date (neither today's date nor YYYY-01-01).
  if (!lastAction) return null;
  const siglaTipo = detail.siglaTipo ?? listRow.siglaTipo;
  const numero = detail.numero ?? listRow.numero;
  const ano = detail.ano ?? listRow.ano;
  const identifier =
    siglaTipo && numero != null && ano != null
      ? `${siglaTipo} ${numero}/${ano}`
      : `Proposição ${id}`;
  const formal =
    detail.ementa?.trim() || listRow.ementa?.trim() || identifier;
  const descricaoSituacao = status?.descricaoSituacao?.trim() || null;
  const descricaoTramitacao = status?.descricaoTramitacao?.trim() || null;
  const rawStatus = descricaoSituacao ?? descricaoTramitacao;
  const lastActionText = descricaoTramitacao ?? descricaoSituacao;
  const textUrl =
    typeof status?.url === "string" && /^https?:\/\//i.test(status.url.trim())
      ? status.url.trim().replace(/^http:\/\//i, "https://")
      : null;

  return {
    jurisdictionId,
    bodyId,
    sourceId: CAMARA_SOURCE_ID,
    externalId: `cd-${id}`,
    title: identifier,
    longTitle: formal !== identifier ? formal : null,
    stage: statusToStage(rawStatus ?? lastActionText),
    rawStatus,
    introducedDate: presentationDate,
    lastActionDate: lastAction,
    lastActionText,
    sponsorName: null,
    sponsorParty: null,
    url: `https://www.camara.leg.br/propostas-legislativas/${id}`,
    textUrl,
    voteYes: null,
    voteNo: null,
    voteAbstain: null,
    raw: { ...listRow, ...detail },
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
    .map((u) => parseIsoCalendarDate(u.DataUltimaAtualizacao))
    .filter((d): d is string => d !== null)
    .sort()
    .pop();
  const introduced = parseIsoCalendarDate(
    m.DadosBasicosMateria?.DataApresentacao,
  );
  const lastAction = lastUpdate ?? introduced;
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

  // Run both list fetches in parallel — neither depends on the other.
  const [camara, senado] = await Promise.all([
    fetchCamara(limit),
    fetchSenado(),
  ]);

  const camaraDrafts: BillIngestDraft[] = [];
  let camaraDetailFailures = 0;
  let camaraFailureCode: BillSourceFailureCode = "source_mapping_failed";

  if (camara.outcome.status === "success" && camara.rows.length > 0) {
    const detailed = await fetchCamaraDetailsBounded(camara.rows);
    for (const { row, detailResult } of detailed) {
      if (!detailResult.ok) {
        camaraDetailFailures += 1;
        if (camaraFailureCode === "source_mapping_failed") {
          camaraFailureCode = detailResult.code;
        }
        continue;
      }
      const draft = camaraDraft(
        row,
        detailResult.detail,
        opts.jurisdictionId,
        lowerBodyId,
      );
      if (!draft) {
        camaraDetailFailures += 1;
        continue;
      }
      camaraDrafts.push(draft);
    }
  }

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
  const camaraMapped = out.filter(
    (draft) => draft.sourceId === CAMARA_SOURCE_ID,
  ).length;
  let camaraOutcome: BillSourceFetchOutcome;
  if (camara.outcome.status === "failed") {
    camaraOutcome = camara.outcome;
  } else if (camaraMapped > 0 && camaraDetailFailures > 0) {
    camaraOutcome = {
      sourceId: CAMARA_SOURCE_ID,
      status: "partial",
      fetched: camara.rows.length,
      mapped: camaraMapped,
      detailFailures: camaraDetailFailures,
      code: camaraFailureCode,
      error: `${camaraDetailFailures} of ${camara.rows.length} Câmara bill detail(s) could not be read; skipped bills kept their stored state`,
    };
  } else if (
    camara.rows.length > 0 &&
    camaraMapped === 0 &&
    camaraFailureCode !== "source_mapping_failed"
  ) {
    camaraOutcome = failedBillSourceOutcome(
      CAMARA_SOURCE_ID,
      camaraFailureCode,
      `${camaraDetailFailures} of ${camara.rows.length} Câmara bill detail(s) failed`,
      camara.rows.length,
    );
  } else {
    camaraOutcome = finalizeBillSourceMapping(camara.outcome, camaraMapped, {
      zeroMappedError: `${camara.rows.length} Câmara record(s) produced zero mappable bill drafts`,
    });
  }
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
