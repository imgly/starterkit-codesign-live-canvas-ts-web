// Elements selected on the canvas when the person sends: the lines that tell the agent their block ids, read back to show a sent message.

export interface Picked {
  /** The engine's block id. */
  id: number;
  /** `engine.block.getKind`: text, image, shape, page, … */
  kind: string;
  /** What the pill says: the kind, and the start of a text. */
  label: string;
}

const HEADER =
  'Selected on the canvas (what "this" means in the message; block ids for edit):';
const LINE = /^- (.+) \(block (\d+), ([^)]*)\)$/;
const SNIPPET = 20;

const KINDS: Record<string, string> = {
  text: 'Text',
  image: 'Image',
  shape: 'Shape',
  sticker: 'Sticker',
  group: 'Group',
  page: 'Page',
  video: 'Video',
  audio: 'Audio'
};

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The block's kind: the editor's own, else read from its type and fill (a block made by code has none). */
export function pickedKind(
  kind: string,
  type: string,
  fillType: string
): string {
  if (kind !== '') return kind;
  const name = type.split('/').at(-1) ?? '';
  if (name !== 'graphic') return name;
  return fillType.endsWith('/image') ? 'image' : 'shape';
}

export function pickedLabel(kind: string, text?: string): string {
  const name =
    KINDS[kind] ??
    (kind === '' ? 'Element' : kind[0]!.toUpperCase() + kind.slice(1));
  const words = oneLine(text ?? '').replace(/[“”"]/g, "'");
  if (words === '') return name;
  const snippet =
    words.length > SNIPPET
      ? `${words.slice(0, SNIPPET - 1).trimEnd()}…`
      : words;
  return `${name} “${snippet}”`;
}

export function withSelection(text: string, picked: readonly Picked[]): string {
  if (picked.length === 0) return text;
  const block = [
    HEADER,
    ...picked.map((p) => `- ${oneLine(p.label)} (block ${p.id}, ${p.kind})`)
  ].join('\n');
  return text === '' ? block : `${text}\n\n${block}`;
}

export function splitSelection(message: string): {
  text: string;
  picked: Picked[];
} {
  const at = message.lastIndexOf(HEADER);
  if (at === -1 || (at !== 0 && !message.slice(0, at).endsWith('\n\n')))
    return { text: message, picked: [] };
  const matches = message
    .slice(at + HEADER.length + 1)
    .split('\n')
    .map((l) => LINE.exec(l));
  if (matches.some((m) => m === null)) return { text: message, picked: [] };
  return {
    text: message.slice(0, Math.max(0, at - 2)),
    picked: matches.map((m) => ({
      id: Number(m![2]),
      kind: m![3]!,
      label: m![1]!
    }))
  };
}

/** The pills a row shows: the first three, and how many more are carried. */
export function pillsFor(
  picked: readonly Picked[],
  max = 3
): { shown: Picked[]; more: number } {
  return {
    shown: picked.slice(0, max),
    more: Math.max(0, picked.length - max)
  };
}
