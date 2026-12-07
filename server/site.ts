// The page's build, served as files: what serve.ts answers for every path the backend does not own.

import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm'
};

export function siteHandler(dir: string) {
  const root = resolve(dir) + sep;
  const notFound = (res: ServerResponse) => {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found.');
  };
  return (req: IncomingMessage, res: ServerResponse): void => {
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      return notFound(res);
    }
    const file = resolve(
      join(root, path.endsWith('/') ? `${path}index.html` : path)
    );
    if (
      !file.startsWith(root) ||
      !existsSync(file) ||
      !statSync(file).isFile()
    ) {
      return notFound(res);
    }
    const stream = createReadStream(file);
    // Opened first, so a file that cannot be read gets an answer instead of crashing the server.
    stream.once('open', () => {
      res.writeHead(200, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream'
      });
      pipeline(stream, res).catch(() => undefined);
    });
    stream.once('error', (err) => {
      if (res.headersSent) return;
      console.error(`site: ${file}: ${err.message}`);
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end('This file cannot be read.');
    });
  };
}
