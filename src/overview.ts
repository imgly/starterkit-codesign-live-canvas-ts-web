// "Your designs": a page of tiles over the editor, as the CoDesign app's library shows designs. The page owns the data.

import { ICONS } from './chat/captions.js';
import { dateLabel, newestFirst, type DesignTile } from './designs.js';

export interface Overview {
  show(tiles: DesignTile[], current: string): void;
  hide(): void;
  shown(): boolean;
}

export function designsOverview(
  root: HTMLElement,
  on: {
    open(id: string): void;
    remove(tile: DesignTile): void;
    create(): void;
    back(): void;
  }
): Overview {
  const grid = root.querySelector<HTMLUListElement>('.designs-grid')!;
  const empty = root.querySelector<HTMLParagraphElement>('.designs-empty')!;
  const back = root.querySelector<HTMLButtonElement>('#designs-back')!;
  back.innerHTML = ICONS.back;
  back.addEventListener('click', () => on.back());
  root
    .querySelector<HTMLButtonElement>('#designs-new')!
    .addEventListener('click', () => on.create());
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') on.back();
  });
  let urls: string[] = [];

  const tileOf = (tile: DesignTile, current: boolean): HTMLLIElement => {
    const li = document.createElement('li');
    li.className = 'tile';
    li.dataset.design = tile.id;
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'tile-open';
    open.setAttribute('aria-label', `Open ${tile.title}`);
    const thumb = document.createElement('div');
    thumb.className = 'tile-picture';
    if (tile.thumbnail !== undefined) {
      const img = document.createElement('img');
      const url = URL.createObjectURL(tile.thumbnail);
      urls.push(url);
      img.src = url;
      img.alt = '';
      thumb.append(img);
    }
    if (current) {
      const badge = document.createElement('span');
      badge.className = 'tile-current';
      badge.textContent = 'Open now';
      thumb.append(badge);
    }
    const title = document.createElement('span');
    title.className = 'tile-title';
    title.textContent = tile.title;
    const meta = document.createElement('span');
    meta.className = 'tile-meta';
    meta.textContent = [dateLabel(tile.savedAt), tile.size]
      .filter((p) => p !== '')
      .join(' · ');
    open.append(thumb, title, meta);
    open.addEventListener('click', () => on.open(tile.id));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tile-delete';
    remove.innerHTML = ICONS.trash;
    remove.setAttribute('aria-label', `Delete ${tile.title}`);
    remove.title = 'Delete';
    remove.addEventListener('click', () => on.remove(tile));
    li.append(open, remove);
    return li;
  };

  return {
    show(tiles, current) {
      for (const u of urls) URL.revokeObjectURL(u);
      urls = [];
      grid.replaceChildren(
        ...newestFirst(tiles).map((t) => tileOf(t, t.id === current))
      );
      empty.hidden = tiles.length > 0;
      if (root.hidden) {
        root.hidden = false;
        back.focus();
      }
    },
    hide() {
      root.hidden = true;
    },
    shown: () => !root.hidden
  };
}
