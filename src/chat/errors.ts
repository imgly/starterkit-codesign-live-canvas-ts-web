/** An error as the person reads it: a proxy's JSON `error.message` (a 402 from the daily cap) or the text itself. */
export function readableError(raw: string): string {
  const start = raw.indexOf('{');
  if (start !== -1) {
    try {
      const body = JSON.parse(raw.slice(start)) as {
        error?: { message?: unknown } | string;
        message?: unknown;
      };
      const message =
        typeof body.error === 'object'
          ? body.error.message
          : (body.error ?? body.message);
      if (typeof message === 'string' && message !== '') return message;
    } catch {
      // Not JSON after all: show the text.
    }
  }
  const text = raw.trim();
  return text.length > 300 ? `${text.slice(0, 300)}…` : text;
}

/** What the chat says when the credits are used up, whichever limit ended them. */
export const CREDITS_NOTICE =
  'The assistant has reached its usage limit for now. Please try again later.';

const CREDITS =
  /^(?:\w*Error:\s*)?402\b|insufficient[_ ]credits|out of credits|out of budget/i;

/** Whether an error says the credits are used up: the backend's limit (`server/quota.ts`), the key's credit at the gateway, or the SDK's refusal of an image. */
export const creditsUsedUp = (raw: string): boolean => CREDITS.test(raw.trim());

const SERVER =
  /^(?:\w*Error:\s*)?(?:5\d\d\b.*|internal server error|bad gateway|service unavailable|gateway timeout)$/is;
const CONNECTION =
  /^(?:\w*Error:\s*)?(?:failed to fetch|network ?error(?: when attempting to fetch resource)?|connection (?:error|reset|closed)|terminated|load failed)\.?$/i;
/** The daily cap and rate limits: trying again at once cannot help. */
const LIMIT = /^(?:\w*Error:\s*)?(?:402|429)\b/;

/** What an error card says, and whether "Try again" can help: only when the model call met a server or connection failure. */
export function errorForPerson(
  raw: string,
  modelCall: boolean
): {
  message: string;
  retry: boolean;
} {
  const text = raw.trim();
  if (!modelCall || LIMIT.test(text))
    return { message: readableError(text), retry: false };
  if (SERVER.test(text))
    return {
      message: 'The design assistant did not answer. Please try again.',
      retry: true
    };
  if (CONNECTION.test(text))
    return {
      message: 'The connection dropped. Please try again.',
      retry: true
    };
  return { message: readableError(text), retry: false };
}

/** Whether the turn ended on a failed model call: the guard, the cost cap and Stop end it by abort instead. */
export function endedOnModelError(messages: readonly unknown[]): boolean {
  const role = (m: unknown) =>
    typeof m === 'object' && m !== null
      ? (m as { role?: unknown }).role
      : undefined;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (role(messages[i]) === 'user') return false;
    if (role(messages[i]) === 'assistant')
      return (messages[i] as { stopReason?: unknown }).stopReason === 'error';
  }
  return false;
}
