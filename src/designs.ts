// The designs kept in this browser: their keys under the page's record key, their names, dates and order.

import { historyEvents } from '../shared/src/runner/events.js';

import { splitAttachments } from './chat/attachments.js';
import { splitSelection } from './chat/selection.js';
import { splitTurnText } from './skills.js';

/** What the overview shows of a design, kept apart from its scene and chat so listing reads no scene. */
export interface DesignTile {
  id: string;
  title: string;
  savedAt: number;
  size: string;
  thumbnail?: Blob;
}

export const designKey = (base: string, id: string) => `${base}#${id}`;
export const cardKey = (base: string, id: string) => `card:${base}#${id}`;

/** Every card key of one page and engine version, as bounds for an IndexedDB key range. */
export function cardRange(base: string) {
  const lower = cardKey(base, '');
  const upper = `${lower}￿`;
  return { lower, upper, includes: (k: string) => k >= lower && k <= upper };
}

const MAX_NAME = 60;

/** The design's largest text, else its first brief as the person typed it, else "Untitled design". */
export function designName(
  headline: string | undefined,
  messages: readonly unknown[]
): string {
  const first = historyEvents(messages).find((e) => e.type === 'user');
  const brief =
    first?.type === 'user' && first.text !== undefined
      ? splitSelection(splitAttachments(splitTurnText(first.text).text).text)
          .text
      : '';
  const name = (headline?.trim() || brief).replace(/\s+/g, ' ').trim();
  if (name === '') return 'Untitled design';
  return name.length <= MAX_NAME
    ? name
    : `${name.slice(0, MAX_NAME - 1).trimEnd()}…`;
}

/** Whether the person said anything yet: a new chat holds only the instructions. */
export const hasUserMessage = (messages: readonly unknown[]): boolean =>
  messages.some((m) => (m as { role?: unknown }).role === 'user');

/** Today's time, else the day, with the year when it is not this one. */
export function dateLabel(savedAt: number, now = Date.now()): string {
  const at = new Date(savedAt);
  const today = new Date(now);
  if (at.toDateString() === today.toDateString()) {
    const two = (n: number) => String(n).padStart(2, '0');
    return `Today, ${two(at.getHours())}:${two(at.getMinutes())}`;
  }
  return at.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(at.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {})
  });
}

export const newestFirst = <T extends { savedAt: number }>(cards: T[]): T[] =>
  [...cards].sort((a, b) => b.savedAt - a.savedAt);
