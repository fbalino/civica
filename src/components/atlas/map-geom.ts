// Pure projection + geometry helpers for the Atlas world map.
// Shared by AtlasWorldMap and the shell rail mini-map.

export const MAP_W = 2000;
export const MAP_H = 1000;
const LAT_MIN = -58;
const LAT_MAX = 85;

export function proj(lon: number, lat: number): [number, number] {
  const x = ((lon + 180) / 360) * MAP_W;
  const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * MAP_H;
  return [x, y];
}

type Geometry = {
  type: string;
  coordinates: number[][][][] | number[][][];
};

function clipRingHalfPlane(
  ring: number[][],
  boundaryLon: number,
  keepSide: "ge" | "le",
): number[][] {
  if (ring.length === 0) return [];
  const inside = (lon: number) =>
    keepSide === "ge" ? lon >= boundaryLon - 1e-9 : lon <= boundaryLon + 1e-9;
  const intersect = (a: number[], b: number[]): number[] => {
    const dx = b[0] - a[0];
    if (Math.abs(dx) < 1e-12) return [boundaryLon, a[1]];
    const t = (boundaryLon - a[0]) / dx;
    return [boundaryLon, a[1] + t * (b[1] - a[1])];
  };

  const out: number[][] = [];
  for (let i = 0; i < ring.length; i++) {
    const curr = ring[i];
    const prev = ring[(i + ring.length - 1) % ring.length];
    const currIn = inside(curr[0]);
    const prevIn = inside(prev[0]);

    if (currIn) {
      if (!prevIn) out.push(intersect(prev, curr));
      out.push(curr);
    } else if (prevIn) {
      out.push(intersect(prev, curr));
    }
  }
  return out;
}

function splitRingAtAntimeridian(rawRing: number[][]): number[][][] {
  if (rawRing.length < 2) return [];
  // Strip closing duplicate vertex before unwrapping so we don't emit zero-length edges.
  const open =
    rawRing.length > 2 &&
    rawRing[0][0] === rawRing[rawRing.length - 1][0] &&
    rawRing[0][1] === rawRing[rawRing.length - 1][1]
      ? rawRing.slice(0, -1)
      : rawRing;

  const unwrapped = unwrapRingLongitudes(open);
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const [lon] of unwrapped) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }

  // Fast path: ring never crosses ±180°.
  if (minLon >= -180 && maxLon <= 180) {
    return [open];
  }

  const startSlab = Math.floor((minLon + 180) / 360);
  const endSlab = Math.floor((maxLon - 1e-9 + 180) / 360);
  const pieces: number[][][] = [];
  for (let k = startSlab; k <= endSlab; k++) {
    const west = k * 360 - 180;
    const east = (k + 1) * 360 - 180;
    const clippedWest = clipRingHalfPlane(unwrapped, west, "ge");
    const clipped = clipRingHalfPlane(clippedWest, east, "le");
    if (clipped.length < 3) continue;
    pieces.push(clipped.map(([lon, lat]) => [lon - k * 360, lat]));
  }
  return pieces;
}

export function geomToPath(geom: Geometry): string {
  const rings =
    geom.type === "Polygon"
      ? [geom.coordinates as number[][][]]
      : (geom.coordinates as number[][][][]);
  let d = "";
  for (const poly of rings) {
    for (const ring of poly) {
      const pieces = splitRingAtAntimeridian(ring as number[][]);
      for (const pts of pieces) {
        if (pts.length === 0) continue;
        pts.forEach((pt, i) => {
          const [x, y] = proj(pt[0], pt[1]);
          d += (i === 0 ? "M" : "L") + x.toFixed(1) + "," + y.toFixed(1);
        });
        d += "Z";
      }
    }
  }
  return d;
}

function unwrapRingLongitudes(ring: number[][]): number[][] {
  if (ring.length === 0) return ring;
  const out: number[][] = [[ring[0][0], ring[0][1]]];
  for (let i = 1; i < ring.length; i++) {
    let lon = ring[i][0];
    const prevLon = out[i - 1][0];
    while (lon - prevLon > 180) lon -= 360;
    while (lon - prevLon < -180) lon += 360;
    out.push([lon, ring[i][1]]);
  }
  return out;
}

function normalizeLon(lon: number): number {
  let n = ((lon + 180) % 360 + 360) % 360 - 180;
  if (n === -180 && lon > 0) n = 180;
  return n;
}

function ringShoelaceArea(ring: number[][]): { a: number; cx: number; cy: number } {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    const cross = x0 * y1 - x1 * y0;
    a += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  return { a: a * 0.5, cx, cy };
}

function largestUnwrappedRing(geom: Geometry): number[][] | null {
  const rings =
    geom.type === "Polygon"
      ? [geom.coordinates as number[][][]]
      : (geom.coordinates as number[][][][]);
  let best: number[][] | null = null;
  let bestScore = -1;
  for (const poly of rings) {
    const rawRing = poly[0] as number[][];
    if (!rawRing || rawRing.length === 0) continue;
    const unwrapped = unwrapRingLongitudes(rawRing);
    const absArea = Math.abs(ringShoelaceArea(unwrapped).a);
    const lons = unwrapped.map((p) => p[0]);
    const lats = unwrapped.map((p) => p[1]);
    const bboxArea =
      (Math.max(...lons) - Math.min(...lons)) *
      (Math.max(...lats) - Math.min(...lats));
    const score = absArea > 0 ? absArea : bboxArea;
    if (score > bestScore) {
      bestScore = score;
      best = unwrapped;
    }
  }
  return best;
}

/* Hand-tuned label anchors (lon, lat) for countries whose computed centroid
   still lands awkwardly (coastline shape, offshore bias). Checked FIRST. */
const LABEL_ANCHOR_OVERRIDES: Record<string, [number, number]> = {
  can: [-101, 58], // mainland prairie — computed centroid drifts into Hudson Bay
  nor: [9, 61.5], // mainland south — fjord vertices pull it seaward
  chl: [-70.8, -24.8], // northern Chile — keeps CHL cleanly separated from ARG
  arg: [-64.5, -36.0], // central pampas — balances beside Chile and Brazil
};

export interface FocusBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function geomCentroid(
  geom: Geometry,
  id?: string | null,
): [number, number] {
  const override = id ? LABEL_ANCHOR_OVERRIDES[id] : undefined;
  if (override) return proj(override[0], override[1]);
  const best = largestUnwrappedRing(geom);
  if (!best) return [0, 0];
  // Shoelace AREA centroid of the largest antimeridian-unwrapped ring.
  const { a, cx, cy } = ringShoelaceArea(best);
  if (a === 0) {
    let sx = 0;
    let sy = 0;
    best.forEach((pt) => {
      sx += pt[0];
      sy += pt[1];
    });
    return proj(normalizeLon(sx / best.length), sy / best.length);
  }
  return proj(normalizeLon(cx / (6 * a)), cy / (6 * a));
}

/**
 * Largest contiguous ring bounds in SVG space, unwrapped across the antimeridian
 * so multi-hemisphere / +-180° countries (`fji`, `rus`, `usa`) focus on their
 * primary landmass instead of spanning the entire SVG canvas width.
 */
export function geomFocusBounds(geom: Geometry): FocusBounds | null {
  const best = largestUnwrappedRing(geom);
  if (!best || best.length === 0) return null;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of best) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  const midLon = normalizeLon((minLon + maxLon) / 2);
  const [cx, y1] = proj(midLon, maxLat);
  const [, y2] = proj(midLon, minLat);
  const width = Math.max(4, ((maxLon - minLon) / 360) * MAP_W);
  const height = Math.max(4, y2 - y1);
  return {
    x: Math.max(0, Math.min(MAP_W - width, cx - width / 2)),
    y: Math.max(0, Math.min(MAP_H - height, y1)),
    width,
    height,
  };
}

export function geomBBoxArea(geom: Geometry): number {
  const rings =
    geom.type === "Polygon"
      ? [geom.coordinates as number[][][]]
      : (geom.coordinates as number[][][][]);
  let totalArea = 0;
  for (const poly of rings) {
    const ring = unwrapRingLongitudes(poly[0] as number[][]);
    if (ring.length === 0) continue;
    const lons = ring.map((p) => p[0]);
    const lats = ring.map((p) => p[1]);
    const w = Math.max(...lons) - Math.min(...lons);
    const h = Math.max(...lats) - Math.min(...lats);
    totalArea += w * h;
  }
  return totalArea;
}

/** One drawn country outline, linked to a caller's country record. */
export interface MapPath<C extends { id: string } = { id: string }> {
  d: string;
  id: string | null;
  country: C | null;
  neId: string;
  centroid: [number, number];
  area: number;
  focusBounds?: FocusBounds | null;
}

// ISO 3166-1 numeric code → our 3-letter country id. Used to link
// world-atlas TopoJSON features (keyed by numeric) to our DB records.
export const ISO_NUMERIC_TO_ALPHA3: Record<string, string> = {
  "004":"afg","008":"alb","012":"dza","020":"and","024":"ago","028":"atg","032":"arg",
  "036":"aus","040":"aut","044":"bhs","048":"bhr","050":"bgd","051":"arm","052":"brb",
  "056":"bel","064":"btn","068":"bol","070":"bih","072":"bwa","076":"bra","084":"blz",
  "090":"slb","096":"brn","100":"bgr","104":"mmr","108":"bdi","116":"khm","120":"cmr",
  "124":"can","140":"caf","144":"lka","148":"tcd","152":"chl","156":"chn","170":"col",
  "174":"com","178":"cog","180":"cod","188":"cri","191":"hrv","192":"cub","196":"cyp",
  "203":"cze","204":"ben","208":"dnk","214":"dom","218":"ecu","222":"slv","226":"gnq",
  "231":"eth","232":"eri","233":"est","242":"fji","246":"fin","250":"fra","258":"pfu",
  "262":"dji","266":"gab","268":"geo","270":"gmb","275":"pse","276":"deu","288":"gha",
  "296":"kir","300":"grc","308":"grd","320":"gtm","324":"gin","328":"guy","332":"hti",
  "340":"hnd","348":"hun","352":"isl","356":"ind","360":"idn","364":"irn","368":"irq",
  "372":"irl","376":"isr","380":"ita","384":"civ","388":"jam","392":"jpn","398":"kaz",
  "400":"jor","404":"ken","408":"prk","410":"kor","414":"kwt","417":"kgz","418":"lao",
  "422":"lbn","426":"lso","428":"lva","430":"lbr","434":"lby","440":"ltu","442":"lux",
  "450":"mdg","454":"mwi","458":"mys","462":"mdv","466":"mli","470":"mlt","478":"mrt",
  "480":"mus","484":"mex","496":"mng","498":"mda","499":"mne","504":"mar","508":"moz",
  "512":"omn","516":"nam","520":"nru","524":"npl","528":"nld","540":"ncl","554":"nzl",
  "558":"nic","562":"ner","566":"nga","578":"nor","586":"pak","591":"pan","598":"png",
  "600":"pry","604":"per","608":"phl","616":"pol","620":"prt","626":"tls","634":"qat",
  "642":"rou","643":"rus","646":"rwa","682":"sau","686":"sen","688":"srb","694":"sle",
  "702":"sgp","703":"svk","704":"vnm","705":"svn","706":"som","710":"zaf","716":"zwe",
  "724":"esp","728":"ssd","729":"sdn","740":"sur","748":"swz","752":"swe","756":"che",
  "760":"syr","762":"tjk","764":"tha","768":"tgo","776":"ton","780":"tto","784":"are",
  "788":"tun","792":"tur","795":"tkm","800":"uga","804":"ukr","807":"mkd","818":"egy",
  "826":"gbr","834":"tza","840":"usa","854":"bfa","858":"ury","860":"uzb","862":"ven",
  "887":"yem","894":"zmb",
};

/** Map numeric IDs only for countries we actually know about. */
export function buildNeIdMap(
  countries: readonly { id: string }[],
): Record<string, string> {
  const countryIds = new Set(countries.map((c) => c.id));
  const map: Record<string, string> = {};
  for (const [numericId, alpha3] of Object.entries(ISO_NUMERIC_TO_ALPHA3)) {
    if (countryIds.has(alpha3)) map[numericId] = alpha3;
  }
  return map;
}
