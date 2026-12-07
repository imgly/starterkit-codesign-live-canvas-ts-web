/** A download's name from the design's headline: "Anna & Ben" as a PDF is `anna-ben.pdf`. */
export function fileNameFor(
  headline: string | undefined,
  format: string
): string {
  const words = (headline ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '');
  let stem = words[0]?.slice(0, 40) ?? '';
  for (const word of words.slice(1)) {
    const next = stem === '' ? word : `${stem}-${word}`;
    if (next.length > 40) break;
    stem = next;
  }
  return `${stem === '' ? 'design' : stem}.${format}`;
}
