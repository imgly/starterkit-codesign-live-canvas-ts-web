// The one place that says who sent a request. Replace `userOf` with your sign-in: read your session's cookie or token
// from the request, verify it, and return the user it names. Until then only `DEV_USER` exists, for local development.

import { isLocalRequest, type User } from './backend.js';

export async function userOf(
  request: Request,
  env: { DEV_USER?: string }
): Promise<User | undefined> {
  return devUserOf(request, env);
}

/** `DEV_USER`, for a request made on this machine; nobody for one through a proxy, which may come from anywhere. */
export function devUserOf(
  request: Request,
  env: { DEV_USER?: string }
): User | undefined {
  const dev = env.DEV_USER ?? '';
  return dev !== '' && isLocalRequest(request) ? { id: dev } : undefined;
}
