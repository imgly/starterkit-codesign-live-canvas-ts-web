// The app's own model on the gateway, with the provider routing and settings the CoDesign app sends it.

import type { DesignAgentOptions } from '../shared/src/runner/agent.js';

export type GatewayModel = Exclude<DesignAgentOptions['model'], string>;

export const CODESIGN_MODEL_ID =
  '@openrouter/deepseek/deepseek-v4.1-flash-1017';

/** List prices per million tokens, the app's "Fast" tier. */
export const CODESIGN_COST = {
  input: 0.3,
  output: 1.2,
  cacheRead: 0.006,
  cacheWrite: 0
};

export function codesignModel(gatewayBaseURL: string): GatewayModel {
  return {
    id: CODESIGN_MODEL_ID,
    name: 'Fast',
    api: 'openai-completions',
    provider: 'imgly-gateway',
    baseUrl: `${gatewayBaseURL}/v1`,
    reasoning: true,
    input: ['text', 'image'],
    cost: CODESIGN_COST,
    contextWindow: 1048576,
    maxTokens: 65536,
    thinkingLevelMap: {
      off: 'none',
      minimal: 'minimal',
      low: 'low',
      medium: 'medium',
      high: 'high',
      xhigh: 'xhigh',
      max: 'max'
    },
    compat: {
      supportsDeveloperRole: false,
      thinkingFormat: 'openrouter',
      supportsStrictMode: true,
      requiresReasoningContentOnAssistantMessages: true,
      openRouterRouting: {
        order: ['together', 'coreweave/fp8', 'mistral/fp8', 'gmicloud/fp8'],
        allow_fallbacks: false
      }
    }
  };
}

const UPSTREAM_FAILURE = /^Upstream service error\b/;

/**
 * One line of the gateway's stream: its mid-stream "Upstream service error" reworded so the agent's retry check takes
 * it, as the app does. In this pi-ai's words: it matches "provider returned error", not the app's "returned an error".
 */
export function rewordUpstreamLine(line: string): string {
  if (!line.startsWith('data:')) return line;
  try {
    const event = JSON.parse(line.slice(5)) as {
      error?: { message?: unknown };
    } | null;
    const error = event?.error;
    if (
      typeof error?.message !== 'string' ||
      !UPSTREAM_FAILURE.test(error.message)
    )
      return line;
    error.message = `${error.message} (provider returned error)`;
    return `data: ${JSON.stringify(event)}`;
  } catch {
    return line;
  }
}

/** A stream's bytes with every line passed through `rewordUpstreamLine`. */
export function rewordUpstream(
  body: ReadableStream<Uint8Array>
): ReadableStream<Uint8Array> {
  let rest = '';
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const lines = (
    text: string,
    out: TransformStreamDefaultController<Uint8Array>
  ) => {
    const all = (rest + text).split('\n');
    rest = all.pop() ?? '';
    if (all.length > 0)
      out.enqueue(
        encoder.encode(`${all.map(rewordUpstreamLine).join('\n')}\n`)
      );
  };
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, out) {
        lines(decoder.decode(chunk, { stream: true }), out);
      },
      flush(out) {
        lines(decoder.decode(), out);
        if (rest !== '') out.enqueue(encoder.encode(rewordUpstreamLine(rest)));
      }
    })
  );
}
