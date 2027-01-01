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
  /** Goes up with each load and change, to tell whether an answer is still the newest. */
  private newest = 0;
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
    const mine = ++this.newest;
    const home = this.session.home()!.id;
    await this.action.load(
      () => this.api.send<Tasks>('GET', `/homes/${home}/tasks`),
      () => mine === this.newest,
      (tasks) => this.loaded.set({ home, tasks })
    );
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

  private async send(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: object): Promise<void> {
    const before = this.newest;
    const home = this.session.home()!.id;
    const tasks = await this.api.send<Tasks>(method, `/homes/${home}${path}`, body);
    if (this.newest !== before) return this.load(); // Another home, or from before the change
    this.newest++; // A load from before the change may still be on its way
    this.loaded.set({ home, tasks });
  }
}
