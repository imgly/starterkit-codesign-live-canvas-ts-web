// The options a question lists, as inline code (`A` · `B`) or as a short list after it, as buttons that send their text.

const MAX_OPTION = 60;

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

/** The text a list follows: the block before it, or the words of the item it is nested in. */
function leadOf(list: Element): string {
  const before = list.previousElementSibling;
  if (before !== null) return before.textContent ?? '';
  const item = list.parentElement;
  if (item?.nodeName !== 'LI') return '';
  return [...item.childNodes]
    .filter((n) => n.nodeName !== 'UL' && n.nodeName !== 'OL')
    .map((n) => n.textContent)
    .join('');
}

/** A list's items when it answers a question and each is one short option; otherwise none. */
function listOptions(list: Element): HTMLElement[] {
  if (!leadOf(list).trim().endsWith('?')) return [];
  const items = [...list.children] as HTMLElement[];
  const short = (item: HTMLElement) => {
    const text = (item.textContent ?? '').trim();
    return (
      text !== '' &&
      text.length <= MAX_OPTION &&
      item.querySelector('ul, ol, pre, .choice') === null
    );
  };
  return items.length > 0 && items.every(short) ? items : [];
}

function choiceButton(label: string, pick: (label: string) => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'choice';
  button.addEventListener('click', () => pick(label));
  return button;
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
        const button = choiceButton(code.textContent ?? '', pick);
        code.replaceWith(button);
        button.append(code);
      }
    }
  }
  for (const list of reply.querySelectorAll('ul, ol')) {
    for (const item of listOptions(list)) {
      const button = choiceButton((item.textContent ?? '').trim(), pick);
      button.classList.add('option');
      button.append(...item.childNodes);
      item.append(button);
    }
  }
}
