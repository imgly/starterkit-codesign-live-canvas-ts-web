// The backend behind Node's `http` server, as the dev server and serve.ts run it.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';

import { ownsPath } from './backend.js';

type Backend = (request: Request) => Promise<Response | undefined>;

/** Larger than any image the agent uploads to the gateway. */
const MAX_BODY_BYTES = 32 * 1024 * 1024;

class TooLarge extends Error {}

/** Answers a request the backend owns, or calls `next` for any other, its body unread. */
export function nodeHandler(backend: Backend) {
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void
  ): Promise<void> => {
    const url = new URL(
      req.originalUrl ?? req.url ?? '/',
      `http://${req.headers.host ?? 'localhost'}`
    );
    if (!ownsPath(url.pathname)) return next();
    // The client left: stop the upstream call, which would otherwise run, and spend, to its end.
    const left = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) left.abort();
    });
    try {
      const answer = await backend(await toRequest(req, url, left.signal));
      if (answer === undefined) return next();
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      if (answer.body === null) {
        res.end();
        return;
      }
      await pipeline(
        Readable.fromWeb(answer.body as NodeReadableStream),
        res
      ).catch((err: unknown) => {
        // The upstream broke off or the client left: the answer ends here.
        if (!left.signal.aborted)
          console.warn('backend: answer ended early:', err);
      });
    } catch (err) {
      const tooLarge = err instanceof TooLarge;
      // A client that left mid-upload: nothing failed.
      if (!tooLarge && !left.signal.aborted) console.error('backend:', err);
      if (!res.headersSent) {
        res.writeHead(tooLarge ? 413 : 400, {
          'content-type': 'application/json',
          ...(tooLarge ? { connection: 'close' } : {})
        });
      }
      res.end(
        JSON.stringify({
          error: {
            message: tooLarge
              ? 'The request is too large.'
              : 'The backend failed.'
          }
        })
      );
    }
  };
}

async function toRequest(
  req: IncomingMessage,
  url: URL,
  signal: AbortSignal
): Promise<Request> {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value])
      headers.append(name, v);
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const chunks: Buffer[] = [];
  let size = 0;
  if (hasBody) {
    if (Number(req.headers['content-length'] ?? 0) > MAX_BODY_BYTES) {
      throw new TooLarge();
    }
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > MAX_BODY_BYTES) throw new TooLarge();
      chunks.push(chunk as Buffer);
    }
  }
  return new Request(url, {
    method: req.method,
    headers,
    body: hasBody ? Buffer.concat(chunks) : undefined,
    signal
  });
}

declare module 'node:http' {
  interface IncomingMessage {
    /** Set by Connect (the dev server) when a middleware is mounted under a path. */
    originalUrl?: string;
  }
}
