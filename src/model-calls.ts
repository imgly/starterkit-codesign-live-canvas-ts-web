// The agent's model calls go through `/gateway`; a failed attempt there is what the agent retries.

import { CODESIGN_MODEL_ID, rewordUpstream } from './codesign-model.js';

type Fetch = typeof fetch;

/**
 * `fetch`, reporting each model call under `gateway` that a server error, a rate limit or a dropped connection ended.
 * The CoDesign model's stream has the gateway's "Upstream service error" reworded, as the app does, so it is retried.
 */
export function watchModelCalls(
  original: Fetch,
  gateway: string,
  onFailedAttempt: () => void
): Fetch {
  return async (input, init) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (!url.startsWith(gateway) || !url.includes('/chat/completions'))
      return original(input, init);
    try {
      const response = await original(input, init);
      if (response.status >= 500 || response.status === 429) onFailedAttempt();
      if (
        response.body === null ||
        !(response.headers.get('content-type') ?? '').includes(
          'event-stream'
        ) ||
        modelOf(init?.body) !== CODESIGN_MODEL_ID
      )
        return response;
      return new Response(rewordUpstream(response.body), {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError'))
        onFailedAttempt();
      throw err;
    }
  };
}

/** The model a chat request names, when its body is JSON text. */
function modelOf(body: BodyInit | null | undefined): unknown {
  if (typeof body !== 'string') return undefined;
  try {
    return (JSON.parse(body) as { model?: unknown } | null)?.model;
  } catch {
    return undefined;
  }
}
