// A skill's SKILL.md frontmatter: its top-level `name` and `description`, plain or as a `|`/`>` block.

const FENCE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

export interface SkillFrontmatter {
  name: string;
  description: string;
}

/** Minimal YAML-subset reader for SKILL.md frontmatter: top-level `name` and `description`, plain or `|`/`>` block values. */
export function parseSkillFrontmatter(text: string): SkillFrontmatter | null {
  const fence = text.match(FENCE);
  if (!fence) return null;
  const lines = fence[1].split(/\r?\n/);
  const values: Record<string, string> = {};
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^(name|description):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (/^[|>][+-]?$/.test(value)) {
      const block: string[] = [];
      while (
        i + 1 < lines.length &&
        (lines[i + 1].trim() === '' || /^\s/.test(lines[i + 1]))
      ) {
        block.push(lines[++i]);
      }
      const indents = block
        .filter((l) => l.trim() !== '')
        .map((l) => (/^\s*/.exec(l) as RegExpExecArray)[0].length);
      if (indents.length === 0) continue; // empty block → key stays unset
      const base = Math.min(...indents);
      value = block
        .map((l) => l.slice(base))
        .join('\n')
        .trim();
    }
    values[kv[1]] = value;
  }
  if (!values.name || !values.description) return null;
  return { name: values.name, description: values.description };
}
