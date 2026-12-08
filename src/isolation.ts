// Where the agent's edit code runs, from the page's `?isolation=` parameter.

import type { EditIsolation } from '@imgly/codesign-sdk/browser';

const LEVELS: readonly EditIsolation[] = ['none', 'worker', 'standard'];

/** `worker` or `standard` when the parameter names it; anything else runs the code in the page. */
export function isolationFrom(param: string | null): EditIsolation {
  return LEVELS.find((level) => level === param) ?? 'none';
}
