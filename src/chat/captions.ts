// What the chat says the agent is doing, in place of a tool's name.

import type { AgentEvent } from '../../shared/src/protocol.js';

export const DOING = 'Working on it';

const UPPER_FORMATS = new Set([
  'pdf',
  'png',
  'jpeg',
  'jpg',
  'webp',
  'svg',
  'mp4'
]);

/** `fresh`: the turn started on an empty page, so an edit creates the design rather than changing it. */
export function captionFor(
  tool: string,
  args: unknown,
  { fresh = false }: { fresh?: boolean } = {}
): string {
  const a = (args ?? {}) as Record<string, unknown>;
  switch (tool) {
    case 'edit':
      return fresh ? 'Creating your design' : 'Updating your design';
    case 'preview':
      return 'Looking at the result';
    case 'scorecard':
    case 'checklist':
      return 'Checking design quality';
    case 'asset_search':
      return 'Looking for images';
    case 'asset_generate':
      return typeof a.prompt === 'string' && a.schema !== true
        ? 'Creating an image'
        : 'Choosing how to make an image';
    case 'skill':
      return 'Reading design guidance';
    case 'export': {
      const format = typeof a.format === 'string' ? a.format.toLowerCase() : '';
      return UPPER_FORMATS.has(format)
        ? `Preparing a ${format.toUpperCase()}`
        : 'Preparing your file';
    }
    default:
      return DOING;
  }
}

/** The model's notes beside its tool calls stay out of the chat: the person reads its replies and the steps. */
export function shownInChat(event: AgentEvent): boolean {
  return event.type !== 'message' || event.interim !== true;
}

/** Guide reads show in the live line only; the finished steps list what changed or was looked at. */
export function listedStep(tool: string): boolean {
  return tool !== 'skill';
}

const UNITS: Record<string, string> = {
  Pixel: 'px',
  Millimeter: 'mm',
  Inch: 'in'
};

const PER_INCH: Record<string, number> = { Millimeter: 25.4, Inch: 1 };

/** Whether a print-unit size is a whole pixel size at `dpi` and no round print size: a screen design kept in mm or in. */
function pixelSized(sides: number[], unit: string, dpi: number): boolean {
  const perInch = PER_INCH[unit];
  if (perInch === undefined) return false;
  const near = (v: number, step: number) =>
    Math.abs(v / step - Math.round(v / step)) < 0.01;
  return (
    sides.every((v) => near((v / perInch) * dpi, 1)) &&
    !sides.every((v) => near(v, 0.1))
  );
}

/** A page's size as a person reads it: whole pixels, millimetres and inches to one decimal; with `dpi`, a screen design in pixels. */
export function sizeLabel(
  width: number,
  height: number,
  unit: string,
  dpi?: number
): string {
  if (dpi !== undefined && pixelSized([width, height], unit, dpi)) {
    const px = (v: number) => Math.round((v / PER_INCH[unit]!) * dpi);
    return `${px(width)} × ${px(height)} px`;
  }
  const short = UNITS[unit] ?? unit.toLowerCase();
  const n = (v: number) =>
    short === 'px' ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
  return `${n(width)} × ${n(height)} ${short}`;
}

/** A calm line when a step runs long, or none while it is short. */
export function waitingLine(elapsedMs: number): string | undefined {
  if (elapsedMs < 12_000) return undefined;
  if (elapsedMs < 35_000) return 'Still on it…';
  return 'This one takes a little longer. Still working…';
}

export function elapsedLabel(ms: number): string {
  const s = Math.floor(ms / 1000);
  return s < 60
    ? `${s}s`
    : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

const svg = (path: string) =>
  `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

export const ICONS = {
  system: svg(
    '<rect x="1.8" y="2.5" width="12.4" height="8.5" rx="1.2"/><path d="M5.5 13.5h5M8 11v2.5"/>'
  ),
  sun: svg(
    '<circle cx="8" cy="8" r="2.8"/><path d="M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9"/>'
  ),
  moon: svg('<path d="M13.2 9.6A5.6 5.6 0 016.4 2.8a5.6 5.6 0 106.8 6.8z"/>'),
  check: svg('<path d="M3.5 8.5l3 3 6-7"/>'),
  chevron: svg('<path d="M6 3.5l4.5 4.5L6 12.5"/>'),
  clock: svg('<circle cx="8" cy="8" r="5.8"/><path d="M8 4.8V8l2 1.4"/>'),
  file: svg(
    '<path d="M4 1.8h5l3 3v9.4H4z"/><path d="M9 1.8v3h3M6 9h4M6 11.5h4"/>'
  ),
  thinking: svg(
    '<path d="M2.5 9.5c1.5-4 4-5 6-4.5s2.5 2.8.5 3.8-3.3-.6-2.2-2.4c1.5-2.3 5.3-2.1 6.7.6"/>'
  ),
  edit: svg('<path d="M10.5 2.5l3 3-7.5 7.5H3v-3z"/>'),
  look: svg(
    '<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/>'
  ),
  quality: svg(
    '<path d="M8 1.6l1.6 1.2 2-.1.6 1.9 1.6 1.2-.6 1.9.6 1.9-1.6 1.2-.6 1.9-2-.1L8 14.4l-1.6-1.2-2 .1-.6-1.9-1.6-1.2.6-1.9-.6-1.9 1.6-1.2.6-1.9 2 .1z"/><path d="M5.8 8.2l1.5 1.5 3-3"/>'
  ),
  export: svg('<path d="M8 10V2.5M5 5.2L8 2.3l3 2.9M3 9.5v4h10v-4"/>'),
  book: svg(
    '<path d="M2.5 3h4A1.5 1.5 0 0 1 8 4.5v9A1.5 1.5 0 0 0 6.5 12h-4zM13.5 3h-4A1.5 1.5 0 0 0 8 4.5v9A1.5 1.5 0 0 1 9.5 12h4z"/>'
  ),
  search: svg('<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5l3.5 3.5"/>'),
  image: svg(
    '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><circle cx="5.8" cy="6.2" r="1.2"/><path d="M2.5 12l3.8-3.6 2.7 2.4 2-1.8 2.5 2.4"/>'
  ),
  text: svg('<path d="M3.5 3.5h9M8 3.5v9.5M6 13h4"/>'),
  shape: svg(
    '<circle cx="6" cy="6.5" r="3.5"/><rect x="7.5" y="7.5" width="6" height="6" rx="1"/>'
  ),
  group: svg(
    '<rect x="2" y="2" width="7" height="7" rx="1"/><rect x="7" y="7" width="7" height="7" rx="1"/>'
  ),
  page: svg('<rect x="3.5" y="1.8" width="9" height="12.4" rx="1"/>'),
  arrow: svg('<path d="M3 8h10M9 4l4 4-4 4"/>'),
  paperclip: svg(
    '<path d="M13 7.4l-5.2 5.2a3.2 3.2 0 01-4.5-4.5l5.3-5.3a2.1 2.1 0 013 3l-5.2 5.2a1 1 0 01-1.5-1.5L9.7 4.7"/>'
  ),
  close: svg('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>'),
  back: svg('<path d="M13 8H3M7 4L3 8l4 4"/>'),
  designs: svg(
    '<rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/>'
  ),
  trash: svg(
    '<path d="M2.5 4.5h11M6.5 4.5V3h3v1.5M4 4.5l.7 9h6.6l.7-9M6.8 7v4M9.2 7v4"/>'
  ),
  download: svg('<path d="M8 2.5V10M5 7.1L8 10l3-2.9M3 12.5h10"/>'),
  stop: '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1.5" fill="currentColor"/></svg>',
  enter: svg('<path d="M12.5 3.5v4.5a2 2 0 0 1-2 2H3.5M6 7.5L3.5 10 6 12.5"/>')
} as const;

export function iconFor(tool: string): string {
  switch (tool) {
    case 'edit':
      return ICONS.edit;
    case 'preview':
      return ICONS.look;
    case 'scorecard':
    case 'checklist':
      return ICONS.quality;
    case 'export':
      return ICONS.export;
    case 'skill':
      return ICONS.book;
    case 'asset_search':
      return ICONS.search;
    case 'asset_generate':
      return ICONS.image;
    case 'thinking':
      return ICONS.thinking;
    default:
      return ICONS.edit;
  }
}
