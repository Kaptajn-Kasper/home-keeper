import { signal } from '@angular/core';
import { Failure, Problem } from './api.service';

/** Something a screen does with the server: one at a time, and remembers what went wrong. */
export class Action {
  readonly busy = signal(false);
  readonly problem = signal<Problem | null>(null);

  async run(work: () => Promise<unknown>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.problem.set(null);
    try {
      await work();
    } catch (e) {
      if (!(e instanceof Failure)) throw e;
      this.problem.set(e.problem);
    } finally {
      this.busy.set(false);
    }
  }
}
