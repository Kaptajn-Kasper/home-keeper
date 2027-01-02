import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import type { ApiErrorBody, ErrorCode } from '@home-keeper/shared';
import { firstValueFrom } from 'rxjs';

/** Why something didn't work. Each has a text under `ERROR` in the language files. */
export type Problem = ErrorCode | 'file-invalid' | 'month-missing' | 'offline' | 'passkey-cancelled' | 'passkey-exists';

export class Failure extends Error {
  constructor(readonly problem: Problem) {
    super(problem);
  }
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  /** Goes up each time the server says that nobody is signed in. */
  readonly signedOut = signal(0);

  /** Throws a `Failure` when it doesn't work. */
  async send<T = void>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: object): Promise<T> {
    try {
      return await firstValueFrom(this.http.request<T>(method, `/api${path}`, { body }));
    } catch (e) {
      const problem = problemOf(e);
      if (problem === 'signed-out') this.signedOut.update((n) => n + 1);
      throw new Failure(problem);
    }
  }
}

function problemOf(e: unknown): Problem {
  if (!(e instanceof HttpErrorResponse)) return 'internal';
  // Caddy answers 502 while a new version starts
  if (e.status === 0 || e.status === 502) return 'offline';
  return (e.error as Partial<ApiErrorBody> | null)?.error ?? 'internal';
}
