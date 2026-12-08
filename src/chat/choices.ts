// The options a question lists as inline code (`A` · `B` · `Decide automatically`), as buttons that send their label.

const BETWEEN = /^[\s·•,/|–—-]*(?:or\s*)?[\s·•,/|–—-]*$/i;

/** A block's lines: its nodes between `<br>`s. */
function linesOf(block: Element): Node[][] {
  const lines: Node[][] = [[]];
  for (const node of block.childNodes) {
    if (node.nodeName === 'BR') lines.push([]);
    else lines.at(-1)!.push(node);
  }
  return lines;
}

/** The code spans of a line that lists options, or none: an optional `Label:` first, then only code and separators. */
function optionsIn(line: Node[], listItem: boolean): HTMLElement[] {
  const codes = line.filter((n): n is HTMLElement => n.nodeName === 'CODE');
  if (codes.length === 0 || (codes.length < 2 && !listItem)) return [];
  const first = line.indexOf(codes[0]!);
  const before = line
    .slice(0, first)
    .map((n) => n.textContent)
    .join('')
    .trim();
  if (before !== '' && !(before.endsWith(':') && !listItem)) return [];
  const rest = line.slice(first).filter((n) => n.nodeName !== 'CODE');
  return rest.every((n) => BETWEEN.test(n.textContent ?? '')) ? codes : [];
}

/** In a reply that asks something, each option becomes a button that calls `pick` with its label. */
export function markChoices(
  reply: HTMLElement,
  pick: (label: string) => void
): void {
  if (!(reply.textContent ?? '').includes('?')) return;
  for (const block of reply.querySelectorAll('p, li')) {
    for (const line of linesOf(block)) {
      for (const code of optionsIn(line, block.nodeName === 'LI')) {
        const label = code.textContent ?? '';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'choice';
        code.replaceWith(button);
        button.append(code);
        button.addEventListener('click', () => pick(label));
      }
    }
  }
}
