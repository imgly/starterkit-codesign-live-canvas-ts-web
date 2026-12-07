// The map tiles the build writes and the page reads: Natural Earth land in 10-degree cells.

/** Fine land (1:10m) for a map under this many degrees of longitude, coarse (1:50m) from there. */
export const FINE_SPAN = 20;
export const CELL = 10;

export type Level = '10m' | '50m';

/** Degrees per integer step a level's coordinates are stored in. */
export const STEP: Record<Level, number> = { '10m': 0.001, '50m': 0.01 };

/** One cell: land rings cut at the cell, and the coast without the cut, each a delta-encoded line. */
export interface Tile {
  land: number[][];
  coast: number[][];
}

/** Where the build puts the tiles, relative to the page. */
export const TILES_PATH = 'map-tiles';

export const levelFor = (spanLon: number): Level =>
  spanLon < FINE_SPAN ? '10m' : '50m';

export const cellKey = (west: number, south: number): string =>
  `${west}_${south}`;

const cellOf = (deg: number, min: number, max: number): number =>
  Math.min(max - CELL, Math.max(min, Math.floor(deg / CELL) * CELL));

/** The cells a box in degrees touches, clamped to the world. */
export function cellsAround(box: {
  west: number;
  south: number;
  east: number;
  north: number;
}): string[] {
  const keys: string[] = [];
  for (
    let x = cellOf(box.west, -180, 180);
    x <= cellOf(box.east, -180, 180);
    x += CELL
  ) {
    for (
      let y = cellOf(box.south, -90, 90);
      y <= cellOf(box.north, -90, 90);
      y += CELL
    ) {
      keys.push(cellKey(x, y));
    }
  }
  return keys;
}

/** Integer points as [x0, y0, dx1, dy1, …]. */
export function encodeLine(line: [number, number][]): number[] {
  const out: number[] = [];
  let px = 0,
    py = 0;
  for (const [x, y] of line) {
    out.push(x - px, y - py);
    px = x;
    py = y;
  }
  return out;
}

export function decodeLine(encoded: number[]): [number, number][] {
  const out: [number, number][] = [];
  let x = 0,
    y = 0;
  for (let i = 0; i + 1 < encoded.length; i += 2) {
    x += encoded[i];
    y += encoded[i + 1];
    out.push([x, y]);
  }
  return out;
}
