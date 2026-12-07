// What the page needs from your backend, so the CoDesign license key never reaches the browser: the routes the agent
// calls at IMG.LY's AI gateway, the editor's grant, and the charge of every export. A plain fetch handler: it runs in
// Node (serve.ts), in the dev server (vite-plugin.ts), and on any platform that takes a `Request` and answers a
// `Response`.

export interface User {
  id: string;
}

/** What a signed-in user is about to spend, for the quota hook. */
export type Use =
  | { kind: 'model'; model: string | undefined }
  | { kind: 'image'; model: string | undefined }
  /** `pages`: one per page or image, a video or audio file one per started 10 seconds. */
  | { kind: 'export'; exportId: string | undefined; pages: number };

export interface BackendOptions {
  /** The CoDesign license key. */
  key: string;
  /** The editor's CE.SDK version, which its grant is for. */
  cesdkVersion: string;
  /** Who sent the request, or undefined when nobody is signed in. */
  userOf(request: Request): Promise<User | undefined> | User | undefined;
  /** Whether the user may spend this now. Default: always. */
  allow?(user: User, use: Use): Promise<boolean> | boolean;
  /** Default `https://gateway.img.ly`. */
  gatewayURL?: string;
  /** IMG.LY's licence service, default `https://api.img.ly`. */
  apiURL?: string;
  /** Lets a trial key's grant, which carries the key, through on localhost: local development only. */
  allowTrialGrant?: boolean;
  /** The page's origins, when a proxy in front rewrites the host. Default: any origin on the request's own host. */
  origins?: string[];
  /** How long a charge or a grant may take before it is refused. Default 30 s. */
  chargeTimeoutMs?: number;
  fetch?: typeof fetch;
}

const NO_KEY =
  'This server has no CoDesign license key. Contact sales (https://img.ly/forms/contact-sales/) to get a CoDesign license key.';

const FREE_GETS = [
  /^\/v1\/models$/,
  /^\/v1\/models\/schema$/,
  /^\/v1\/responses\/[^/%]+$/
];
const EXPORT_ACTIONS = ['claim', 'confirm', 'cancel'];
/** Larger than any claim the SDK sends. */
const MAX_CHARGE_BYTES = 64 * 1024;

const DROP_REQUEST = [
  'host',
  'authorization',
  'cookie',
  'origin',
  'referer',
  'content-length',
  'accept-encoding'
];
const DROP_RESPONSE = [
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'set-cookie'
];

const refuse = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ error: { message } }, { status, headers });

/** Whether a request was made on this machine: to a loopback host, and not through a proxy, which would forward it. */
export function isLocalRequest(request: Request): boolean {
  const { hostname } = new URL(request.url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return false;
  for (const name of request.headers.keys()) {
    if (name === 'forwarded' || name.startsWith('x-forwarded-')) return false;
  }
  return true;
}

/** Whether the backend answers this path; a server hands it every other. */
export const ownsPath = (pathname: string): boolean =>
  pathname.startsWith('/gateway/') || pathname.startsWith('/metering/');

/** The routes under `/gateway/` and `/metering/`; undefined for any other path. */
export function createBackend(
  opts: BackendOptions
): (request: Request) => Promise<Response | undefined> {
  const gateway = (opts.gatewayURL || 'https://gateway.img.ly').replace(
    /\/$/,
    ''
  );
  const api = (opts.apiURL || 'https://api.img.ly').replace(/\/$/, '');
  const fetchImpl = opts.fetch ?? fetch;
  const allow = opts.allow ?? (() => true);
  const chargeTimeout = opts.chargeTimeoutMs ?? 30_000;

  const fromPage = (origin: string, url: URL): boolean => {
    if (opts.origins !== undefined && opts.origins.length > 0) {
      return opts.origins.includes(origin);
    }
    try {
      // The host alone: behind an HTTPS proxy, the page is https and this server sees http.
      return new URL(origin).host === url.host;
    } catch {
      return false;
    }
  };

  return async (request) => {
    const url = new URL(request.url);
    if (!ownsPath(url.pathname)) return undefined;
    const gatewayRoute = url.pathname.startsWith('/gateway/');
    try {
      // A cookie-based sign-in would otherwise let another site spend on the user's behalf.
      const origin = request.headers.get('origin');
      if (origin !== null && !fromPage(origin, url)) {
        return refuse(403, 'Not this page.');
      }
      const user = await opts.userOf(request);
      if (user === undefined) return refuse(401, 'Sign in first.');
      if (opts.key === '') return refuse(403, NO_KEY);
      return gatewayRoute
        ? await gatewayCall(request, url, user)
        : await meteringCall(request, url, user);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // A page that left stopped its own model call: nothing failed. A charge is always logged.
      if (!(gatewayRoute && request.signal.aborted))
        console.error(`backend: ${url.pathname}: ${message}`);
      // Not a 5xx on /metering/exports: the SDK takes one for an outage and delivers the export unbilled.
      const charge = url.pathname.startsWith('/metering/exports/');
      return refuse(charge ? 400 : 502, `The backend failed: ${message}`);
    }
  };

  async function gatewayCall(
    request: Request,
    url: URL,
    user: User
  ): Promise<Response> {
    const route = url.pathname.slice('/gateway'.length);
    const target = `${gateway}${route}${url.search}`;
    if (request.method === 'GET' && FREE_GETS.some((r) => r.test(route))) {
      return forward(request, target);
    }
    if (request.method !== 'POST') return refuse(404, 'Not found.');
    if (route === '/v1/uploads') return forward(request, target);
    const kind =
      route === '/v1/chat/completions'
        ? 'model'
        : route === '/v1/responses'
          ? 'image'
          : undefined;
    if (kind === undefined) return refuse(404, 'Not found.');
    const body = await request.text();
    const model = (parseObject(body) as { model?: unknown } | undefined)?.model;
    // 402, not 429: the agent's model client retries a 429 by itself.
    if (
      !(await allow(user, {
        kind,
        model: typeof model === 'string' ? model : undefined
      }))
    ) {
      return refuse(402, 'You have reached your limit for today.');
    }
    return forward(request, target, body);
  }

  async function meteringCall(
    request: Request,
    url: URL,
    user: User
  ): Promise<Response> {
    const path = url.pathname.slice('/metering'.length);
    const action = /^\/exports\/([a-z]+)$/.exec(path)?.[1];
    if (path !== '/grant' && !EXPORT_ACTIONS.includes(action ?? ''))
      return refuse(404, 'Not found.');
    if (request.method !== 'POST') return refuse(405, 'Use POST.');
    if (path === '/grant') return grant(request, url, user);

    const bytes = await request.arrayBuffer();
    const body = new TextDecoder().decode(bytes);
    const charge =
      bytes.byteLength > MAX_CHARGE_BYTES ? undefined : parseObject(body);
    if (charge === undefined)
      return refuse(400, `Not a ${action} this backend forwards.`);
    if (action === 'claim') {
      const exportId =
        typeof charge.export_id === 'string' ? charge.export_id : undefined;
      if (
        !(await allow(user, {
          kind: 'export',
          exportId,
          pages: exportsIn(charge.pages)
        }))
      ) {
        // No Retry-After: the SDK waits one out, where this should refuse the export.
        return refuse(429, 'You have reached your export limit for today.');
      }
    }
    const answer = await fetchImpl(`${gateway}/v1/charges/${action}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${opts.key}`,
        'content-type': 'application/json'
      },
      body,
      // Followed, a redirect would carry the key to another address. Its own timeout, not the page's: a charge finishes.
      redirect: 'manual',
      signal: AbortSignal.timeout(chargeTimeout)
    });
    if (answer.status >= 300 && answer.status < 400) {
      return refuse(400, 'The charge was answered with a redirect.');
    }
    const retryAfter = answer.headers.get('retry-after');
    // Read whole before answering, so a timeout is a clean refusal, never a cut-off answer.
    const text = await answer.text();
    return new Response(text, {
      status: answer.status,
      headers: {
        'content-type': 'application/json',
        ...(retryAfter !== null ? { 'retry-after': retryAfter } : {})
      }
    });
  }

  async function grant(
    request: Request,
    url: URL,
    user: User
  ): Promise<Response> {
    const answer = await fetchImpl(`${api}/activate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        apiKey: opts.key,
        userId: user.id,
        version: opts.cesdkVersion
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(chargeTimeout)
    });
    const { status, license } = ((await answer.json().catch(() => ({}))) ??
      {}) as {
      status?: unknown;
      license?: unknown;
    };
    const claims =
      typeof license === 'string' ? grantClaims(license) : undefined;
    if (status !== 'valid' || claims === undefined) {
      console.error(
        `backend: activation answered ${answer.status} ${String(status)}`
      );
      return refuse(502, 'The license was not accepted.');
    }
    const local = isLocalRequest(request);
    // A trial key's grant carries the key itself, and the page, the model's code included, reads the grant.
    if (
      claims.text.includes(opts.key) &&
      !(opts.allowTrialGrant === true && local)
    ) {
      console.error(
        'backend: refused a grant that carries the license key (a trial key?)'
      );
      return refuse(500, 'This license cannot be handed to a browser.');
    }
    return Response.json({ license, expiresAt: claims.exp * 1000 });
  }

  /** The request as the page sent it, with the key instead of its placeholder bearer and without its cookies. */
  async function forward(
    request: Request,
    target: string,
    body?: string
  ): Promise<Response> {
    const headers = new Headers(request.headers);
    for (const name of DROP_REQUEST) headers.delete(name);
    headers.set('authorization', `Bearer ${opts.key}`);
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const answer = await fetchImpl(target, {
      method: request.method,
      headers,
      body: hasBody ? (body ?? (await request.arrayBuffer())) : undefined,
      redirect: 'manual',
      // A page that leaves stops the call, which would otherwise run on, and spend, to its end.
      signal: request.signal
    });
    const out = new Headers(answer.headers);
    for (const name of DROP_RESPONSE) out.delete(name);
    return new Response(answer.body, { status: answer.status, headers: out });
  }
}

/** A claim's exports: one per page, and a page with a length (video, audio) one per started 10 seconds. */
function exportsIn(pages: unknown): number {
  if (!Array.isArray(pages)) return 1;
  return pages.reduce<number>((sum, page) => {
    const ms = (page as { duration_ms?: unknown } | null)?.duration_ms;
    return (
      sum +
      (typeof ms === 'number' && Number.isFinite(ms) && ms > 0
        ? Math.ceil(ms / 10_000)
        : 1)
    );
  }, 0);
}

function parseObject(text: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/** A grant's expiry, and its decoded claims as text: a key inside them is base64 in the grant itself. */
function grantClaims(grant: string): { exp: number; text: string } | undefined {
  const part = grant.split('.')[1];
  if (part === undefined || grant.length < 128) return undefined;
  try {
    const text = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    const { exp } = JSON.parse(text) as { exp?: unknown };
    return typeof exp === 'number' ? { exp, text } : undefined;
  } catch {
    return undefined;
  }
}
