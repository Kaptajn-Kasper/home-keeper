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

  /**
   * Fetches something to show. Unlike `run` it starts at once, whatever else is going on, as
   * the person may have moved on to something else. What is no longer wanted is ignored.
   */
  async load<T>(get: () => Promise<T>, isWanted: () => boolean, show: (answer: T) => void): Promise<void> {
    this.problem.set(null);
    try {
      const answer = await get();
      if (isWanted()) show(answer);
    } catch (e) {
      if (!(e instanceof Failure)) throw e;
      if (isWanted()) this.problem.set(e.problem);
    }
  }
}
