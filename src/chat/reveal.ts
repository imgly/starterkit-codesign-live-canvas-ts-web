// A finished reply shown word by word over about a second, so it reads as it arrives.

const MAX_STEPS = 40;

/** The prefixes to show in turn, each ending at a word end, the last the whole text. */
export function revealSteps(text: string): string[] {
  if (text === '') return [''];
  const ends: number[] = [];
  for (const match of text.matchAll(/\S+/g))
    ends.push(match.index + match[0].length);
  const every = Math.max(1, Math.ceil(ends.length / MAX_STEPS));
  const steps: string[] = [];
  for (let i = every - 1; i < ends.length; i += every)
    steps.push(text.slice(0, ends[i]));
  if (steps.at(-1) !== text) steps.push(text);
  return steps;
}
