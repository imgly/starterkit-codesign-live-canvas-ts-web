// The composer's model picker: a button with the current model's name, a menu grouped by provider above it.

import { MODELS, shortName } from './models.js';

const CHEVRON =
  '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';

export interface ModelPicker {
  current(): string;
}

/** `busy`: a turn runs, so a pick applies from the next message, which the menu says. */
export function modelPicker(
  button: HTMLButtonElement,
  menu: HTMLElement,
  start: string,
  opts: { busy: () => boolean; onPick: (id: string) => void }
): ModelPicker {
  let current = start;
  const render = () => {
    button.innerHTML = `<span class="model-name"></span>${CHEVRON}`;
    button.querySelector('.model-name')!.textContent = shortName(current);
    button.title = 'Choose the model';
  };
  const items = (): HTMLButtonElement[] => [
    ...menu.querySelectorAll<HTMLButtonElement>('[data-model]')
  ];
  menu.replaceChildren(
    ...['Claude', 'CoDesign'].map((group) => {
      const section = document.createElement('div');
      section.className = 'model-group';
      section.setAttribute('role', 'group');
      const name = document.createElement('div');
      name.id = `model-group-${group.toLowerCase()}`;
      name.setAttribute('role', 'presentation');
      section.setAttribute('aria-labelledby', name.id);
      name.className = 'model-group-name';
      name.textContent = group;
      section.append(name);
      for (const m of MODELS.filter((m) => m.group === group)) {
        const item = document.createElement('button');
        item.type = 'button';
        item.setAttribute('role', 'menuitemradio');
        item.dataset.model = m.id;
        item.textContent = m.label;
        section.append(item);
      }
      return section;
    })
  );
  const note = document.createElement('div');
  note.className = 'model-note';
  note.id = 'model-note';
  note.setAttribute('role', 'presentation');
  note.textContent = 'Applies from the next turn.';
  menu.append(note);

  const close = (focus = false) => {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  };
  const open = () => {
    for (const item of items())
      item.setAttribute('aria-checked', String(item.dataset.model === current));
    note.hidden = !opts.busy();
    if (note.hidden) menu.removeAttribute('aria-describedby');
    else menu.setAttribute('aria-describedby', note.id);
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    (items().find((i) => i.dataset.model === current) ?? items()[0])?.focus();
  };

  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => (menu.hidden ? open() : close()));
  menu.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-model]')
      ?.dataset.model;
    if (id === undefined) return;
    if (id !== current) {
      current = id;
      render();
      opts.onPick(id);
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
  return { current: () => current };
}
