// The backend as the environment configures it (`.env` in development, your platform's variables in production).

import { createBackend } from './backend.js';
import { allow } from './quota.js';
import { userOf } from './sign-in.js';

export type BackendEnv = Record<string, string | undefined>;

export const backendFromEnv = (env: BackendEnv, cesdkVersion: string) =>
  createBackend({
    key: env.IMGLY_GATEWAY_API_KEY ?? '',
    cesdkVersion,
    userOf: (request) => userOf(request, env),
    allow,
    gatewayURL: env.IMGLY_GATEWAY_UPSTREAM,
    apiURL: env.IMGLY_API_URL,
    origins: (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o !== '')
  });

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1'];

/** Why a server on `host` must not start with this environment: a dev sign-in reachable from outside. */
export function localOnlyProblem(
  env: BackendEnv,
  host: string,
  server: 'dev' | 'start' = 'start'
): string | undefined {
  if (LOCAL_HOSTS.includes(host)) return undefined;
  if ((env.DEV_USER ?? '') === '') return undefined;
  if (server === 'dev') {
    return 'The dev server signs everybody in as `DEV_USER`, so it listens only on this machine. To serve other devices, build and run `npm start` with your sign-in.';
  }
  return `DEV_USER signs everybody in as one person, so it works only on localhost: unset it to listen on ${host}.`;
}
