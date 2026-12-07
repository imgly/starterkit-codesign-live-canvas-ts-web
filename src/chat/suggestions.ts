// "Suggested next": a reply that ends in a short list of next steps shows them as chips instead of a list.

const ITEM = /^(?:[-*+]|\d+[.)])\s+(.+)$/;
const LEAD_IN =
  /\b(next|suggest\w*|want me to|would you like|you could|ideas? to try)\b/i;
const MIN_ITEMS = 2;
const MAX_ITEMS = 5;
const MAX_ITEM_CHARS = 80;

export interface Split {
  prose: string;
  suggestions: string[];
}

/** Only a trailing list of 2 to 5 short items under its own next-steps line becomes chips; anything else stays prose. */
export function splitSuggestions(text: string): Split {
  const keep = { prose: text, suggestions: [] };
  const lines = text.trimEnd().split('\n');
  let first = lines.length;
  while (first > 0 && ITEM.test(lines[first - 1])) first -= 1;
  const items = lines.slice(first).map((l) => plain(ITEM.exec(l)![1]));
  if (
    items.length < MIN_ITEMS ||
    items.length > MAX_ITEMS ||
    items.some((i) => i === '' || i.length > MAX_ITEM_CHARS)
  )
    return keep;

  let lead = first - 1;
  while (lead >= 0 && lines[lead].trim() === '') lead -= 1;
  // The lead-in is a paragraph or heading of its own, so dropping it leaves the prose whole.
  if (lead < 0 || !LEAD_IN.test(lines[lead]) || /[.!?]\s+\S/.test(lines[lead]))
    return keep;
  if (lead > 0 && lines[lead - 1].trim() !== '' && !isHeading(lines[lead]))
    return keep;
  return {
    prose: lines.slice(0, lead).join('\n').trimEnd(),
    suggestions: items
  };
}

const isHeading = (line: string) => /^#{1,6}\s/.test(line);

/** The item as a person would type it: no emphasis or code marks, no closing full stop. */
const plain = (item: string) =>
  item
    .replace(/[*_`]+/g, '')
    .trim()
    .replace(/\.$/, '');

/** A chip sends its text as the person's message, unless the agent is working. */
export function sendSuggestion(
  text: string,
  composer: { busy(): boolean; send(text: string): void }
): void {
  if (!composer.busy()) composer.send(text);
}
