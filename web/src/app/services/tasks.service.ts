import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { CompletionStatus, Task, TaskDetails, Tasks } from '@home-keeper/shared';
import type { Occurrence } from '@home-keeper/shared/schedule';
import { Action } from './action';
import { ApiService } from './api.service';
import { SessionService } from './session.service';

/** The tasks of the home that is shown. The server answers every change with all of them. */
@Injectable({ providedIn: 'root' })
export class TasksService {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  readonly action = new Action();
  private readonly loaded = signal<{ home: string; tasks: Tasks } | null>(null);
  /** Null until loaded. */
  readonly tasks = computed(() => {
    const loaded = this.loaded();
    return loaded?.home === this.session.home()?.id ? (loaded?.tasks ?? null) : null;
  });

  constructor() {
    // Texts are in the person's language, and which tasks there are depends on the type of home
    const source = computed(() => {
      const home = this.session.home();
      return home && `${home.id} ${home.type} ${this.session.me()?.language}`;
    });
    effect(() => {
      if (source()) untracked(() => void this.load());
    });
    // Others may have done something, or a new month begun, since the app was last looked at
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.session.home()) void this.load();
    });
  }

  async load(): Promise<void> {
    await this.action.run(() => this.send('GET', '/tasks'));
  }

  complete({ task, year, month }: Occurrence, status: CompletionStatus): void {
    void this.action.run(() => this.send('PUT', `/completions/${task.id}/${year}/${month}`, { status }));
  }

  undo({ task, year, month }: Occurrence): void {
    void this.action.run(() => this.send('DELETE', `/completions/${task.id}/${year}/${month}`));
  }

  setHidden(task: Task, hidden: boolean): void {
    void this.action.run(() => this.send(hidden ? 'PUT' : 'DELETE', `/hidden-tasks/${task.id}`));
  }

  /** Without a task, a new one is made. Tells whether it worked. */
  async save(details: TaskDetails, task?: Task): Promise<boolean> {
    let saved = false;
    await this.action.run(async () => {
      await (task ? this.send('PUT', `/tasks/${task.id}`, details) : this.send('POST', '/tasks', details));
      saved = true;
    });
    return saved;
  }

  delete(task: Task): void {
    void this.action.run(() => this.send('DELETE', `/tasks/${task.id}`));
  }

  private async send(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: object): Promise<void> {
    const home = this.session.home()!.id;
    this.loaded.set({ home, tasks: await this.api.send<Tasks>(method, `/homes/${home}${path}`, body) });
  }
}
