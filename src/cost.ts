// What the model calls of a chat cost: pi's list price × tokens, as its saved messages carry them. The gateway returns no price.

export interface Spend {
  usd: number;
  tokens: number;
  /** Images `asset_generate` made: billed apart from tokens, and their price is not known here. */
  images: number;
  /** The person's messages, one per reply. */
  replies: number;
}

type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose =>
  typeof v === 'object' && v !== null;
const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;

/** Adds up the messages' usage; anything of another shape counts as nothing. */
export function spendOf(messages: readonly unknown[]): Spend {
  const spend: Spend = { usd: 0, tokens: 0, images: 0, replies: 0 };
  const made = new Set<string>();
  const failed = new Set<string>();
  for (const message of messages) {
    if (!isObject(message)) continue;
    if (message.role === 'user') spend.replies += 1;
    if (message.role === 'toolResult' && message.isError === true)
      failed.add(String(message.toolCallId));
    if (message.role !== 'assistant') continue;
    const usage = isObject(message.usage) ? message.usage : {};
    spend.tokens +=
      count(usage.input) +
      count(usage.output) +
      count(usage.cacheRead) +
      count(usage.cacheWrite);
    spend.usd += count(isObject(usage.cost) ? usage.cost.total : undefined);
    for (const part of Array.isArray(message.content) ? message.content : []) {
      if (
        isObject(part) &&
        part.type === 'toolCall' &&
        part.name === 'asset_generate' &&
        isObject(part.arguments) &&
        typeof part.arguments.prompt === 'string' &&
        part.arguments.schema !== true
      )
        made.add(String(part.id));
    }
  }
  spend.images = [...made].filter((id) => !failed.has(id)).length;
  return spend;
}

/** An estimate at list price, not what the gateway charges. */
const dollars = (usd: number): string =>
  usd < 0.001
    ? 'est. < $0.001'
    : `est. $${usd < 0.01 ? usd.toFixed(3) : usd.toFixed(2)}`;

const tokens = (n: number): string =>
  n < 1000
    ? String(n)
    : n < 100_000
      ? `${Math.round(n / 100) / 10}k`
      : `${Math.round(n / 1000)}k`;

const images = (n: number) => `${n} image${n === 1 ? '' : 's'}`;

const price = (s: Spend): string =>
  dollars(s.usd) + (s.images > 0 ? ` + ${images(s.images)}` : '');

/** The quiet line under a reply: "Sonnet 5.5 · 457k tokens · est. $0.20 · 45 s"; nothing when no model call was made. */
export function replyLine(
  model: string,
  s: Spend,
  seconds: number
): string | undefined {
  if (s.tokens === 0) return undefined;
  return `${model} · ${tokens(s.tokens)} tokens · ${price(s)} · ${Math.round(seconds)} s`;
}

/** The design card's total, at its right: `est. $0.29` over `3 replies · 1 image`. */
export function designTotal(
  s: Spend
): { cost: string; over: string } | undefined {
  if (s.tokens === 0) return undefined;
  const replies = `${s.replies} ${s.replies === 1 ? 'reply' : 'replies'}`;
  return {
    cost: dollars(s.usd),
    over: s.images > 0 ? `${replies} · ${images(s.images)}` : replies
  };
}
