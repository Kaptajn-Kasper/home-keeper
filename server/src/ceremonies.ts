import { randomUUID } from 'node:crypto';
import { ApiError } from './errors.ts';

const LIFETIME = 5 * 60_000;
const MAX_OPEN = 10_000;

/**
 * Passkey questions waiting for an answer. Each can be answered once, within five minutes.
 * They are only in memory: after a restart, people just try again.
 */
export class Ceremonies<T> {
  private readonly open = new Map<string, { data: T; expiresAt: number }>();

  start(data: T): string {
    for (const [id, { expiresAt }] of this.open) {
      // Oldest first, so the rest is newer
      if (expiresAt > Date.now() && this.open.size < MAX_OPEN) break;
      this.open.delete(id);
    }
    const id = randomUUID();
    this.open.set(id, { data, expiresAt: Date.now() + LIFETIME });
    return id;
  }

  finish(id: string): T {
    const found = this.open.get(id);
    this.open.delete(id);
    if (!found || found.expiresAt <= Date.now()) throw new ApiError(400, 'passkey-failed');
    return found.data;
  }
}
