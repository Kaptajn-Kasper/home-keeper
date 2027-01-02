/** When tasks are to be done. */
import type { Completion, Task, Tasks, YearMonth } from '@home-keeper/shared';

/** One time to do a task. */
export interface Occurrence extends YearMonth {
  task: Task;
  completion?: Completion;
}

const danishTime = new Intl.DateTimeFormat('en', {
  timeZone: 'Europe/Copenhagen', year: 'numeric', month: 'numeric',
});

export function danishMonth(time: number): YearMonth {
  const part = (type: string) =>
    Number(danishTime.formatToParts(time).find((p) => p.type === type)!.value);
  return { year: part('year'), month: part('month') };
}

export function addMonths({ year, month }: YearMonth, n: number): YearMonth {
  const months = year * 12 + month - 1 + n;
  return { year: Math.floor(months / 12), month: (months % 12) + 1 };
}

/** Negative when `a` is before `b`, 0 when they are the same. */
export function compareMonths(a: YearMonth, b: YearMonth): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

/** What to do in a month, done or not. */
export function occurrencesIn({ tasks, completions }: Tasks, when: YearMonth): Occurrence[] {
  return tasks
    .filter((task) => !task.hidden && task.months.includes(when.month))
    .map((task) => ({
      task,
      ...when,
      completion: completions.find((c) => c.task === task.id && compareMonths(c, when) === 0),
    }));
}

/** For how many months after its own a task that wasn't done stays in sight. */
const LATE_MONTHS = 5;

/**
 * What to look at now. A task that wasn't done stays as `late` until it is done or skipped, its
 * next month comes, or `LATE_MONTHS` have passed. What was late and is done this month stays in
 * sight, so it can be undone.
 */
export function currentTasks(all: Tasks): Record<'late' | 'open' | 'completed', Occurrence[]> {
  const { now } = all;
  const thisMonth = occurrencesIn(all, now);
  const taken = new Set(thisMonth.map((o) => o.task.id));
  const earlier: Occurrence[] = [];
  for (let ago = 1; ago < 12; ago++) {
    for (const occurrence of occurrencesIn(all, addMonths(now, -ago))) {
      if (taken.has(occurrence.task.id)) continue;
      taken.add(occurrence.task.id); // Only the latest time counts
      earlier.push(occurrence);
    }
  }
  return {
    late: earlier.filter(
      (o) => !o.completion && compareMonths(o, o.task.from) >= 0 && compareMonths(now, o) <= LATE_MONTHS
    ),
    open: thisMonth.filter((o) => !o.completion),
    completed: [...thisMonth, ...earlier].filter(
      ({ completion, ...when }) =>
        completion && (compareMonths(when, now) === 0 || compareMonths(completion.on, now) === 0)
    ),
  };
}
