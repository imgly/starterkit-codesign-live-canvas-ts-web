// A turn's quality verdict, from the agent's `scorecard` calls: it covers the design only until the next change.

export type Verdict = 'pass' | 'fail';

export function turnQuality(): {
  call(tool: string, args: unknown): void;
  result(tool: string, isError: boolean): void;
  verdict(): Verdict | undefined;
} {
  let asked: unknown;
  let verdict: Verdict | undefined;
  return {
    call(tool, args) {
      if (tool === 'scorecard')
        asked = (args as { verdict?: unknown } | null)?.verdict;
    },
    result(tool, isError) {
      if (isError) return;
      if (tool === 'edit') verdict = undefined;
      if (tool === 'scorecard')
        verdict = asked === 'pass' || asked === 'fail' ? asked : undefined;
    },
    verdict: () => verdict
  };
}
