/** Whether the chat follows new content: the reader is at (or within a few lines of) its end. */
export function nearBottom(
  el: Pick<HTMLElement, 'scrollTop' | 'clientHeight' | 'scrollHeight'>
): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 48;
}

/** Whether the chat follows after a scroll: it stops only when the reader moved up, and follows again at the end. */
export function followsAfterScroll(
  following: boolean,
  el: Pick<HTMLElement, 'scrollTop' | 'clientHeight' | 'scrollHeight'>,
  previousTop: number
): boolean {
  const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
  // Moving up stops it, unless the browser only clamped the chat to its new end.
  if (el.scrollTop < previousTop && gap > 1) return false;
  return nearBottom(el) || following;
}
