// The editor is the agent's while a turn runs (the CoDesign app's lock): no input reaches it, no selection, no undo.
// The one thing left to the person is scrolling the canvas: the wheel, never a zoom.

import type CreativeEditorSDK from '@cesdk/cesdk-js';

/** What the person could still reach in a locked editor: the undo buttons and the keyboard. */
const CONTROLS = [
  'ly.img.navigation.undoRedo',
  'ly.img.keyboard.shortcuts'
] as const;

let follow: ResizeObserver | undefined;
let stopScrolling: (() => void) | undefined;

/** The inert editor takes no events, so its frame hands each wheel to the canvas; a zoom (Ctrl, Cmd, a pinch) goes nowhere. Returns the stop. */
export function scrollWhileLocked(
  frame: HTMLElement,
  canvas: () => Element | undefined
): () => void {
  const onWheel = (e: WheelEvent) => {
    // The handed-on wheel bubbles back up through the frame, out of the editor's shadow root.
    const target = canvas();
    if (target !== undefined && e.composedPath().includes(target)) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) return;
    target?.dispatchEvent(
      new WheelEvent('wheel', {
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaZ: e.deltaZ,
        deltaMode: e.deltaMode,
        clientX: e.clientX,
        clientY: e.clientY,
        screenX: e.screenX,
        screenY: e.screenY,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        bubbles: true,
        cancelable: true,
        composed: true
      })
    );
  };
  frame.addEventListener('wheel', onWheel, { passive: false });
  return () => frame.removeEventListener('wheel', onWheel);
}

/** Keeps the notice (`--canvas-centre` on the stage) centred over the canvas, beside any open panel, while locked. */
function centreNotice(host: HTMLElement, locked: boolean) {
  follow?.disconnect();
  follow = undefined;
  const stage = host.closest<HTMLElement>('#stage');
  if (!stage || !locked) return;
  stage.style.removeProperty('--canvas-centre');
  let watched: Element | undefined;
  const observer = new ResizeObserver(place);
  function place() {
    // The SDK may build the canvas area anew (editor-chrome.ts): find it each time.
    const area = host
      .querySelector('.ubq-public')
      ?.shadowRoot?.querySelector('[class*="Canvas-module__uiElements"]');
    if (area && area !== watched) observer.observe((watched = area));
    const a = area?.getBoundingClientRect();
    if (!stage || !a || a.width === 0) {
      stage?.style.removeProperty('--canvas-centre');
      return;
    }
    const s = stage.getBoundingClientRect();
    stage.style.setProperty(
      '--canvas-centre',
      `${Math.round(a.left + a.width / 2 - s.left)}px`
    );
  }
  observer.observe(stage);
  follow = observer;
  place();
}

/** Nothing selected: what is selected is the person's to choose. */
export function deselectAll(engine: CreativeEditorSDK['engine']): void {
  for (const id of engine.block.findAllSelected())
    engine.block.setSelected(id, false);
}

export function setEditorLocked(
  cesdk: CreativeEditorSDK,
  host: HTMLElement,
  locked: boolean
): void {
  host.inert = locked;
  host.classList.toggle('locked', locked);
  host.setAttribute('aria-busy', String(locked));
  centreNotice(host, locked);
  stopScrolling?.();
  stopScrolling = undefined;
  if (locked && host.parentElement)
    stopScrolling = scrollWhileLocked(
      host.parentElement,
      () => cesdk.engine.element
    );
  if (locked) {
    (document.activeElement as HTMLElement | null)?.blur?.();
    deselectAll(cesdk.engine);
    cesdk.engine.editor.setEditMode('Transform');
    cesdk.feature.disable([...CONTROLS]);
  } else {
    // What the agent left selected is not the person's choice.
    deselectAll(cesdk.engine);
    cesdk.feature.enable([...CONTROLS]);
  }
}
