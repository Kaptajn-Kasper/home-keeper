import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Tasks } from '@home-keeper/shared';
import { BUILT_IN_TASKS } from '@home-keeper/shared/built-in-tasks';
import { currentTasks, danishMonth } from '@home-keeper/shared/schedule';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ORIGIN, Visitor } from '../test/visitor.ts';
import { buildApp } from './app.ts';
import { openDatabase } from './db/database.ts';
import { Store } from './db/store.ts';
import { hash } from './secrets.ts';

let dir: string;
let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
let anna: Visitor;
let home: string;

/** Anna starts a house in mid-March 2027. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-15T12:00:00Z') });
  dir = mkdtempSync(join(tmpdir(), 'home-keeper-'));
  db = openDatabase(dir, join(import.meta.dirname, '../migrations'));
  app = buildApp({ db, origin: ORIGIN });
  anna = new Visitor(app);
  new Store(db).addInvitation(hash('first'), null, null);
  home = `/homes/${(await anna.signUp('first', 'Anna', { name: 'Skovvej 1', type: 'house' })).homes[0]!.id}`;
});
afterEach(async () => {
  await app.close();
  db.close();
  rmSync(dir, { recursive: true });
  vi.useRealTimers();
});

/** Later. Anna may have been away so long that she has to sign in again. */
async function comeBack(time: string) {
  vi.setSystemTime(new Date(time));
  await anna.signIn();
}
const load = () => anna.ask<Tasks>('GET', `${home}/tasks`);
const complete = (path: string, status = 'done') =>
  anna.ask<Tasks>('PUT', `${home}/completions/${path}`, { status });
/** Ids of the current tasks, with the month for the late ones. */
function current(tasks: Tasks) {
  const { late, open, completed } = currentTasks(tasks);
  return {
    late: late.map((o) => `${o.task.id} ${o.month}`),
    open: open.map((o) => o.task.id),
    completed: completed.map((o) => o.task.id),
  };
}
async function addTask(title: string, months: number[]) {
  const { tasks } = await anna.ask<Tasks>('POST', `${home}/tasks`, { title, description: '', months });
  return tasks.at(-1)!;
}

describe('built-in tasks', () => {
  it('have unique ids, and months in order', () => {
    expect(new Set(BUILT_IN_TASKS.map((t) => t.id)).size).toBe(BUILT_IN_TASKS.length);
    for (const { id, months } of BUILT_IN_TASKS) {
      expect(id).toMatch(/^[a-z-]+$/);
      expect(months.length).toBeGreaterThan(0);
      expect(months).toEqual([...new Set(months)].sort((a, b) => a - b));
      expect(months.every((m) => m >= 1 && m <= 12)).toBe(true);
    }
  });

  it("follow the type of home and the person's language", async () => {
    const house = (await load()).tasks;
    expect(house.find((t) => t.id === 'clean-gutters')).toMatchObject({ title: 'Rens tagrenderne', months: [4, 11] });
    await anna.ask('PATCH', home, { type: 'apartment' });
    await anna.ask('PATCH', '/me', { language: 'en' });
    const apartment = (await load()).tasks;
    expect(apartment.some((t) => t.id === 'clean-gutters')).toBe(false);
    expect(apartment.find((t) => t.id === 'clean-balcony-drain')?.title).toBe('Clean the balcony drain');
  });

  it('can be hidden and shown again, but not changed or deleted', async () => {
    const isHidden = (t: Tasks) => t.tasks.find((x) => x.id === 'test-rcd')!.hidden;
    const hidden = await anna.ask<Tasks>('PUT', `${home}/hidden-tasks/test-rcd`);
    expect(isHidden(hidden)).toBe(true);
    expect(current(hidden).open).not.toContain('test-rcd');
    expect(isHidden(await anna.ask('DELETE', `${home}/hidden-tasks/test-rcd`))).toBe(false);
    expect(await anna.fail('PUT', `${home}/hidden-tasks/made-up`)).toBe('404 not-found');
    expect(await anna.fail('DELETE', `${home}/tasks/test-rcd`)).toBe('404 not-found');
  });
});

describe('what to do now', () => {
  it('starts clean, without tasks from earlier months', async () => {
    const tasks = await load();
    expect(tasks.now).toEqual({ year: 2027, month: 3 });
    expect(current(tasks)).toEqual({
      late: [],
      open: ['test-rcd', 'service-lawnmower', 'clean-vents', 'clean-washing-machine'],
      completed: [],
    });
  });

  it('keeps what was not done, until it is done or skipped', async () => {
    await complete('clean-vents/2027/3');
    await comeBack('2027-04-10T12:00:00Z');
    expect(current(await load()).late).toEqual(['test-rcd 3', 'service-lawnmower 3', 'clean-washing-machine 3']);

    const after = current(await complete('service-lawnmower/2027/3', 'skipped'));
    expect(after.late).toEqual(['test-rcd 3', 'clean-washing-machine 3']);
    expect(after.completed).toEqual(['service-lawnmower']); // In sight for the rest of the month

    await comeBack('2027-05-10T12:00:00Z');
    expect(current(await load()).completed).toEqual([]);
  });

  it('drops what was not done when its next month comes', async () => {
    const task = await addTask('Rens dammen', [3, 5]);
    await comeBack('2027-04-30T12:00:00Z');
    expect(current(await load()).late).toContain(`${task.id} 3`);
    await comeBack('2027-05-01T12:00:00Z');
    const may = current(await load());
    expect(may.late).not.toContain(`${task.id} 3`);
    expect(may.open).toContain(task.id);
  });

  it('drops what was not done after 5 months, without forgetting anything', async () => {
    await complete('clean-vents/2027/3');
    await comeBack('2027-08-31T12:00:00Z');
    expect(current(await load()).late).toEqual(
      expect.arrayContaining(['test-rcd 3', 'service-lawnmower 3', 'clean-washing-machine 3'])
    );
    await comeBack('2027-09-01T12:00:00Z');
    const september = await load();
    expect(current(september).late.filter((l) => l.endsWith(' 3'))).toEqual([]);
    expect(current(september).late).toContain('check-roof 4');
    expect(september.tasks.map((t) => t.id)).toContain('test-rcd');
    expect(september.completions.map((c) => c.task)).toEqual(['clean-vents']);
  });

  it('keeps a late task that is done in its last month in sight, and can undo it', async () => {
    await comeBack('2027-08-10T12:00:00Z');
    const done = current(await complete('service-lawnmower/2027/3'));
    expect(done.late).not.toContain('service-lawnmower 3');
    expect(done.completed).toEqual(['service-lawnmower']);
    const undone = current(await anna.ask('DELETE', `${home}/completions/service-lawnmower/2027/3`));
    expect(undone.late).toContain('service-lawnmower 3');
    expect(undone.completed).toEqual([]);
  });

  it('counts the 5 months across New Year', async () => {
    await comeBack('2028-03-10T12:00:00Z');
    expect(current(await load()).late).toContain('bleed-radiators 10');
    await comeBack('2028-04-10T12:00:00Z');
    expect(current(await load()).late).not.toContain('bleed-radiators 10');
  });

  it('goes across New Year', async () => {
    await comeBack('2027-12-10T12:00:00Z');
    expect(current(await load()).open).toEqual(['test-smoke-alarms']);
    await comeBack('2028-01-10T12:00:00Z');
    expect(current(await load()).late).toContain('test-smoke-alarms 12');
    expect(current(await complete('test-smoke-alarms/2027/12')).late).not.toContain('test-smoke-alarms 12');
  });

  it('counts a task done early', async () => {
    await complete('clean-gutters/2027/4');
    await comeBack('2027-04-10T12:00:00Z');
    expect(current(await load()).completed).toEqual(['clean-gutters']);
  });

  it('follows Danish time, also in summer', () => {
    expect(danishMonth(Date.parse('2026-12-31T22:59:59Z'))).toEqual({ year: 2026, month: 12 });
    expect(danishMonth(Date.parse('2026-12-31T23:00:00Z'))).toEqual({ year: 2027, month: 1 });
    expect(danishMonth(Date.parse('2027-06-30T22:00:00Z'))).toEqual({ year: 2027, month: 7 });
  });
});

describe('ticking off', () => {
  it('remembers who was first, and can be undone', async () => {
    const bo = new Visitor(app);
    await bo.signUp(await anna.invite(home.replace('/homes/', '')), 'Bo');
    await complete('test-rcd/2027/3');
    const { completions } = await bo.ask<Tasks>('PUT', `${home}/completions/test-rcd/2027/3`, { status: 'done' });
    expect(completions).toEqual([
      { task: 'test-rcd', year: 2027, month: 3, status: 'done', on: { year: 2027, month: 3 }, by: 'Anna' },
    ]);
    const undone = await bo.ask<Tasks>('DELETE', `${home}/completions/test-rcd/2027/3`);
    expect(undone.completions).toEqual([]);
  });

  it('keeps the history without the name when a person is deleted', async () => {
    const bo = new Visitor(app);
    await bo.signUp(await anna.invite(home.replace('/homes/', '')), 'Bo');
    await bo.ask('PUT', `${home}/completions/test-rcd/2027/3`, { status: 'done' });
    await bo.ask('DELETE', '/me');
    const { completions } = await load();
    expect(completions).toHaveLength(1);
    expect(completions[0]).not.toHaveProperty('by');
  });

  it('refuses what makes no sense', async () => {
    const attempt = (path: string, status = 'done') =>
      anna.fail('PUT', `${home}/completions/${path}`, { status });
    expect(await attempt('test-rcd/2027/4')).toBe('400 bad-request'); // Not one of its months
    expect(await attempt('test-rcd/2030/3')).toBe('400 bad-request');
    expect(await attempt('test-rcd/2027/13')).toBe('400 bad-request');
    expect(await attempt('test-rcd/2027/3', 'maybe')).toBe('400 bad-request');
    expect(await attempt('clean-balcony-drain/2027/4')).toBe('404 not-found'); // For apartments
  });
});

describe('own tasks', () => {
  it('can be added, changed and deleted with their history', async () => {
    const task = await addTask(' Rens dammen ', [9, 3]);
    expect(task).toMatchObject({ title: 'Rens dammen', months: [3, 9], builtIn: false });
    await complete(`${task.id}/2027/3`);

    const changed = await anna.ask<Tasks>('PUT', `${home}/tasks/${task.id}`, {
      title: 'Rens bassinet', description: 'Med net', months: [3],
    });
    expect(changed.tasks.at(-1)).toMatchObject({ title: 'Rens bassinet', description: 'Med net', months: [3] });
    expect(changed.completions).toHaveLength(1);

    const deleted = await anna.ask<Tasks>('DELETE', `${home}/tasks/${task.id}`);
    expect(deleted.tasks.some((t) => t.id === task.id)).toBe(false);
    expect(deleted.completions).toEqual([]);
  });

  it('are not late for months before they were added, or before their months were changed', async () => {
    await comeBack('2027-07-15T12:00:00Z');
    const task = await addTask('Rens dammen', [5]);
    const isLate = (t: Tasks) => current(t).late.some((l) => l.startsWith(task.id));
    expect(isLate(await load())).toBe(false);

    const details = { title: 'Rens dammen', description: '', months: [6, 7] };
    await anna.ask('PUT', `${home}/tasks/${task.id}`, details);
    await comeBack('2027-08-15T12:00:00Z');
    expect(isLate(await load())).toBe(true);
    expect(isLate(await anna.ask('PUT', `${home}/tasks/${task.id}`, { ...details, title: 'Ny' }))).toBe(true);
    expect(isLate(await anna.ask('PUT', `${home}/tasks/${task.id}`, { ...details, months: [6] }))).toBe(false);
  });

  it('belong to one home', async () => {
    const task = await addTask('Rens dammen', [3]);
    new Store(db).addInvitation(hash('second'), null, null);
    const eva = new Visitor(app);
    const evaHome = `/homes/${(await eva.signUp('second', 'Eva', { name: 'Byen', type: 'house' })).homes[0]!.id}`;
    expect((await eva.ask<Tasks>('GET', `${evaHome}/tasks`)).tasks.some((t) => t.id === task.id)).toBe(false);
    const details = { title: 'X', description: '', months: [1] };
    expect(await eva.fail('PUT', `${evaHome}/tasks/${task.id}`, details)).toBe('404 not-found');
    expect(await eva.fail('DELETE', `${evaHome}/tasks/${task.id}`)).toBe('404 not-found');
    expect(await eva.fail('PUT', `${evaHome}/completions/${task.id}/2027/3`, { status: 'done' })).toBe('404 not-found');
  });

  it('need a title and at least one month', async () => {
    const attempt = (title: string, months: number[]) =>
      anna.fail('POST', `${home}/tasks`, { title, description: '', months });
    expect(await attempt(' ', [1])).toBe('400 bad-request');
    expect(await attempt('X', [])).toBe('400 bad-request');
    expect(await attempt('X', [13])).toBe('400 bad-request');
  });
});
