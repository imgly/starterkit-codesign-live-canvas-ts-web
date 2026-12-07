// A map's geometry in the frame's own units: the view around the photos, land, coast and route as SVG paths.
// The drawing: an equirectangular view, coast rings and a dashed route between the photos.

import {
  STEP,
  cellsAround,
  decodeLine,
  levelFor,
  type Level,
  type Tile
} from './map-tiles.js';

type Point = [number, number];

export interface MapView {
  width: number;
  height: number;
  level: Level;
  /** The tiles the frame needs. */
  cells: string[];
  kmPerMm: number;
  project(lon: number, lat: number): Point;
}

/** Centred on the photos, 1.5 times their spread (at least half a degree), with the frame's aspect. */
export function mapView(
  points: { lat: number; lon: number }[],
  frame: { width: number; height: number }
): MapView {
  const { width: W, height: H } = frame;
  const lats = points.map((p) => p.lat),
    lons = points.map((p) => p.lon);
  const clat = (Math.min(...lats) + Math.max(...lats)) / 2,
    clon = (Math.min(...lons) + Math.max(...lons)) / 2;
  const k = Math.cos((clat * Math.PI) / 180);
  const span = Math.max(
    0.5,
    (Math.max(...lons) - Math.min(...lons)) * 1.5,
    ((Math.max(...lats) - Math.min(...lats)) * 1.5 * W) / H / k
  );
  const s = W / (span * k);
  return {
    width: W,
    height: H,
    level: levelFor(span),
    cells: cellsAround({
      west: clon - span / 2,
      east: clon + span / 2,
      south: clat - H / 2 / s,
      north: clat + H / 2 / s
    }),
    kmPerMm: 111.32 / s,
    project: (lon, lat) => [
      (lon - clon) * k * s + W / 2,
      (clat - lat) * s + H / 2
    ]
  };
}

const n2 = (v: number) => Math.round(v * 100) / 100;
const move = (p: Point) => `${n2(p[0])} ${n2(p[1])}`;

function clipToFrame(ring: Point[], W: number, H: number): Point[] {
  for (const [ax, lim, sign] of [
    [0, 0, 1],
    [0, W, -1],
    [1, 0, 1],
    [1, H, -1]
  ] as const) {
    const out: Point[] = [];
    for (let i = 0; i < ring.length; i++) {
      const c = ring[i],
        p = ring[(i - 1 + ring.length) % ring.length];
      const cIn = (c[ax] - lim) * sign >= 0,
        pIn = (p[ax] - lim) * sign >= 0;
      if (cIn !== pIn) {
        const t = (lim - p[ax]) / (c[ax] - p[ax]);
        out.push([p[0] + (c[0] - p[0]) * t, p[1] + (c[1] - p[1]) * t]);
      }
      if (cIn) out.push(c);
    }
    ring = out;
    if (ring.length === 0) break;
  }
  return ring;
}

/** Drops points closer than `tol` to the last one kept; the last point and those `keep` names stay. */
function thin(
  line: Point[],
  tol: number,
  keep: (p: Point) => boolean = () => false
): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < line.length; i++) {
    const last = out[out.length - 1];
    if (
      last === undefined ||
      i === line.length - 1 ||
      keep(line[i]) ||
      Math.hypot(line[i][0] - last[0], line[i][1] - last[1]) > tol
    )
      out.push(line[i]);
  }
  return out;
}

/** Lines joined where one ends at the next one's start, as a coast cut at a cell border is. */
function joinLines(lines: Point[][]): Point[][] {
  const at = (p: Point) => `${p[0]} ${p[1]}`;
  const byStart = new Map(lines.map((l) => [at(l[0]), l]));
  const ends = new Set(lines.map((l) => at(l[l.length - 1])));
  const used = new Set<Point[]>();
  const follow = (first: Point[]): Point[] => {
    const line = [...first];
    used.add(first);
    for (
      let next = byStart.get(at(line[line.length - 1]));
      next !== undefined && !used.has(next);
      next = byStart.get(at(line[line.length - 1]))
    ) {
      used.add(next);
      line.push(...next.slice(1));
    }
    return line;
  };
  const out: Point[][] = [];
  for (const l of lines) if (!ends.has(at(l[0]))) out.push(follow(l));
  for (const l of lines) if (!used.has(l)) out.push(follow(l));
  return out;
}

/** The part of a segment inside the box, or none (Liang–Barsky). */
function clipSegment(
  a: Point,
  b: Point,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): [Point, Point] | undefined {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  let t0 = 0,
    t1 = 1;
  for (const [p, q] of [
    [-dx, a[0] - x0],
    [dx, x1 - a[0]],
    [-dy, a[1] - y0],
    [dy, y1 - a[1]]
  ]) {
    if (p === 0) {
      if (q < 0) return undefined;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
  }
  if (t0 > t1) return undefined;
  return [
    [a[0] + dx * t0, a[1] + dy * t0],
    [a[0] + dx * t1, a[1] + dy * t1]
  ];
}

export interface MapPaths {
  /** All land as one path, clipped to the frame. */
  land: string;
  /** The coastline, kept `inset` inside the frame, since nothing clips a stroke. */
  coast(inset: number): string;
}

export function mapPaths(
  view: MapView,
  tiles: Tile[],
  opts: { tol: number }
): MapPaths {
  const { width: W, height: H } = view;
  const step = STEP[view.level];
  const toFrame = (line: Point[]): Point[] =>
    line.map(([x, y]) => view.project(x * step, y * step));
  const onFrame = ([x, y]: Point) => x <= 0 || x >= W || y <= 0 || y >= H;
  let land = '';
  for (const tile of tiles) {
    for (const ring of tile.land) {
      const cut = thin(
        clipToFrame(toFrame(decodeLine(ring)), W, H),
        opts.tol,
        onFrame
      );
      if (cut.length >= 3) land += `M${cut.map(move).join('L')}Z`;
    }
  }
  const coastLines = joinLines(tiles.flatMap((t) => t.coast.map(decodeLine)))
    .map((line) => thin(toFrame(line), opts.tol))
    .filter((pts) => pts.length >= 2);
  return {
    land,
    coast(g) {
      let out = '';
      for (const line of coastLines) {
        let last: string | undefined;
        for (let i = 1; i < line.length; i++) {
          const cut = clipSegment(line[i - 1], line[i], g, g, W - g, H - g);
          if (cut === undefined) {
            last = undefined;
            continue;
          }
          const from = move(cut[0]),
            to = move(cut[1]);
          if (last !== from) out += `M${from}`;
          out += `L${to}`;
          last = to;
        }
      }
      return out;
    }
  };
}

/** A dashed, gently curved line from dot to dot; `r` is the dot's radius. */
export function routePath(xy: Point[], r: number): string {
  let dash = '';
  for (let i = 1; i < xy.length; i++) {
    const a = xy[i - 1],
      b = xy[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < r * 3) continue;
    const mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.2,
      my = (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.2;
    const at = (t: number): Point => [
      (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mx + t * t * b[0],
      (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * my + t * t * b[1]
    ];
    const steps = Math.max(2, Math.round(len / (r * 2.4)));
    for (let j = 0; j < steps; j++)
      dash += `M${move(at(j / steps))}L${move(at((j + 0.55) / steps))}`;
  }
  return dash;
}

/** By capture time; photos without one follow, in the order given. */
export function orderByTime<T extends { taken?: string }>(list: T[]): T[] {
  const timed = list
    .filter((p) => p.taken !== undefined)
    .sort((a, b) => (a.taken! < b.taken! ? -1 : a.taken! > b.taken! ? 1 : 0));
  return [...timed, ...list.filter((p) => p.taken === undefined)];
}
