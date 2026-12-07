// The per-user limit: return false and the backend refuses the model call, the image or the export. Count `use`
// against the user's day in your own store; as it is, everything is allowed.

import type { Use, User } from './backend.js';

export async function allow(_user: User, _use: Use): Promise<boolean> {
  return true;
}
