// The skills folder as the page sees it: each SKILL.md's text and every other file's URL, read at build time.

import { skillsFrom, type Skill } from './skills.js';

const texts = import.meta.glob<string>('../skills/*/SKILL.md', {
  query: '?raw',
  import: 'default',
  eager: true
});
// Every file as a URL, never a module or a data: URI (whose bytes would go into the prompt).
const urls = import.meta.glob<string>(
  ['../skills/*/**/*', '!../skills/*/SKILL.md'],
  { query: '?url&no-inline', import: 'default', eager: true }
);

export const SKILLS: readonly Skill[] = skillsFrom(
  texts,
  urls,
  document.baseURI
);
