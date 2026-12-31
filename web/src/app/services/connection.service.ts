import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import type { Health } from '@home-keeper/shared';

export type ConnectionState = 'checking' | 'ok' | 'failed';

/** Whether the server can be reached. The app doesn't work without it. */
@Injectable({ providedIn: 'root' })
export class ConnectionService {
  private readonly http = inject(HttpClient);

  readonly state = signal<ConnectionState>('checking');

  check(): void {
    this.state.set('checking');
    this.http.get<Health>('/api/health').subscribe({
      next: ({ status }) => this.state.set(status === 'ok' ? 'ok' : 'failed'),
      error: () => this.state.set('failed'),
    });
  }
}
