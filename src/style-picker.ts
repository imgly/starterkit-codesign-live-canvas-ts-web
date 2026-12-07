// The composer's style picker: "No style" and one line per folder under skills/, in the model picker's manner.

import type { Skill } from './skills.js';

const CHEVRON =
  '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';

export interface StylePicker {
  /** The picked skill, or undefined for "No style". */
  current(): Skill | undefined;
}

export function stylePicker(
  button: HTMLButtonElement,
  menu: HTMLElement,
  skills: readonly Skill[],
  start: string | null,
  opts: { busy: () => boolean; onPick: (id: string | null) => void }
): StylePicker {
  let current = start;
  const skill = () => skills.find((s) => s.id === current);
  // No folder, no picker.
  button.parentElement!.hidden = skills.length === 0;
  const render = () => {
    button.innerHTML = `<span class="style-name"></span>${CHEVRON}`;
    button.querySelector('.style-name')!.textContent =
      skill()?.name ?? 'No style';
    button.classList.toggle('is-set', skill() !== undefined);
    button.title = 'Choose a style';
  };
  const items = (): HTMLButtonElement[] => [
    ...menu.querySelectorAll<HTMLButtonElement>('[data-style]')
  ];
  const entry = (id: string, name: string, description?: string) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'menuitemradio');
    item.dataset.style = id;
    const label = document.createElement('span');
    label.className = 'style-entry-name';
    label.textContent = name;
    item.append(label);
    if (description !== undefined) {
      const line = document.createElement('span');
      line.className = 'style-entry-description';
      line.textContent = description;
      item.append(line);
    }
    return item;
  };
  menu.replaceChildren(
    entry('', 'No style'),
    ...skills.map((s) => entry(s.id, s.name, s.description))
  );
  const note = document.createElement('div');
  note.className = 'style-note';
  note.id = 'style-note';
  note.setAttribute('role', 'presentation');
  note.textContent = 'Applies from the next message.';
  menu.append(note);

  const close = (focus = false) => {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  };
  const open = () => {
    for (const item of items())
      item.setAttribute(
        'aria-checked',
        String((item.dataset.style || null) === (skill()?.id ?? null))
      );
    note.hidden = !opts.busy();
    if (note.hidden) menu.removeAttribute('aria-describedby');
    else menu.setAttribute('aria-describedby', note.id);
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    (
      items().find(
        (i) => (i.dataset.style || null) === (skill()?.id ?? null)
      ) ?? items()[0]
    )?.focus();
  };

  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => (menu.hidden ? open() : close()));
  menu.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-style]')
      ?.dataset.style;
    if (id === undefined) return;
    const next = id === '' ? null : id;
    if (next !== current) {
      current = next;
      render();
      opts.onPick(next);
    }
    close(true);
  });
  menu.addEventListener('keydown', (e) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      // Only the menu closes: on the page, Escape stops the agent.
      e.stopPropagation();
      close(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      list[(at + step + list.length) % list.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      (e.key === 'Home' ? list[0] : list.at(-1))?.focus();
    } else if (e.key === 'Tab') {
      close();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target as Node) && !button.contains(e.target as Node))
      close();
  });
  render();
  return { current: skill };
}
