import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { HomeContents, HomeFile, Me, Tasks } from '@home-keeper/shared';
import { currentTasks } from '@home-keeper/shared/schedule';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

const invitation = (secret: string) => {
  new Store(db).addInvitation(hash(secret), null, null);
  return secret;
};

/** Anna has a home with a bit of everything from March 2027. Now it is April. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-15T12:00:00Z') });
  dir = mkdtempSync(join(tmpdir(), 'home-keeper-'));
  db = openDatabase(dir, join(import.meta.dirname, '../migrations'));
  app = buildApp({ db, origin: ORIGIN });
  anna = new Visitor(app);
  home = `/homes/${(await anna.signUp(invitation('1'), 'Anna', { name: 'Skovvej 1', type: 'house' })).homes[0]!.id}`;
  const details = { title: 'Rens dammen', description: 'Med net', months: [3, 4] };
  const { tasks } = await anna.ask<Tasks>('POST', `${home}/tasks`, details);
  await anna.ask('PUT', `${home}/completions/${tasks.at(-1)!.id}/2027/3`, { status: 'done' });
  await anna.ask('PUT', `${home}/completions/clean-vents/2027/3`, { status: 'skipped' });
  await anna.ask('PUT', `${home}/hidden-tasks/treat-terrace`);
  vi.setSystemTime(new Date('2027-04-10T12:00:00Z'));
});
afterEach(async () => {
  await app.close();
  db.close();
  rmSync(dir, { recursive: true });
  vi.useRealTimers();
});

/** The state without ids of own tasks and names, which an import doesn't keep. */
function comparable(all: Tasks) {
  const titles = new Map(all.tasks.map((t) => [t.id, t.title]));
  return {
    tasks: all.tasks.map(({ id: _, ...task }) => task),
    completions: all.completions
      .map(({ by: _, task, ...rest }) => ({ ...rest, task: titles.get(task)! }))
      .sort((a, b) => a.task.localeCompare(b.task)), // Their order follows the ids
    late: currentTasks(all).late.map((o) => o.task.title),
  };
}

it('is a file without anything about people', async () => {
  const response = await anna.send('GET', `${home}/export`);
  expect(response.headers['content-disposition']).toBe('attachment; filename="home-keeper-2027-04-10.json"');
  expect(response.body).not.toContain('Anna');
  expect(response.body).not.toContain((await anna.me()).id);
  expect(response.json<HomeFile>()).toMatchObject({
    format: 'home-keeper', version: 1, home: { name: 'Skovvej 1', type: 'house' },
  });
});

it('gives a new person the same home, after everything was lost', async () => {
  const before = await anna.ask<Tasks>('GET', `${home}/tasks`);
  const file = await anna.ask<HomeFile>('GET', `${home}/export`);
  db.exec('DELETE FROM home; DELETE FROM person');

  const eva = new Visitor(app);
  const { homes } = await eva.signUp(invitation('2'), 'Eva', { ...file.home, contents: file.contents });
  expect(homes).toMatchObject([{ name: 'Skovvej 1', type: 'house', role: 'owner' }]);
  const after = await eva.ask<Tasks>('GET', `/homes/${homes[0]!.id}/tasks`);
  expect(comparable(after)).toEqual(comparable(before));
  expect(comparable(after).late).toContain('Test HPFI-afbryderen'); // Still counts from March
});

it('makes a separate copy when the old home still exists', async () => {
  const file = await anna.ask<HomeFile>('GET', `${home}/export`);
  const me = await anna.ask<Me>('POST', '/invitations/accept', {
    invitation: invitation('2'), home: { ...file.home, name: 'Kopi', contents: file.contents },
  });
  const copy = `/homes/${me.homes.find((h) => h.name === 'Kopi')!.id}`;
  const task = (await anna.ask<Tasks>('GET', `${copy}/tasks`)).tasks.at(-1)!;
  await anna.ask('DELETE', `${copy}/tasks/${task.id}`);
  const original = await anna.ask<HomeFile>('GET', `${home}/export`);
  expect(original).toEqual(file);
});

it('refuses damaged contents, and keeps the invitation', async () => {
  const { contents } = await anna.ask<HomeFile>('GET', `${home}/export`);
  const secret = invitation('2');
  const attempt = (change: object) =>
    anna.fail('POST', '/invitations/accept', {
      invitation: secret, home: { name: 'X', type: 'house', contents: { ...contents, ...change } },
    });
  expect(await attempt({ startedAt: 1e300 })).toBe('400 bad-request');
  expect(await attempt({ ownTasks: [{ id: 'a' }] })).toBe('400 bad-request');
  expect(await attempt({ completions: [{ ...contents.completions[0], month: 13 }] })).toBe('400 bad-request');
  await anna.ask('POST', '/invitations/look', { invitation: secret });
});

it('copes with doubles in the file', async () => {
  const { contents } = await anna.ask<HomeFile>('GET', `${home}/export`);
  const doubled = Object.fromEntries(
    Object.entries(contents).map(([key, value]) => [key, Array.isArray(value) ? [...value, ...value] : value])
  ) as HomeContents;
  await anna.ask('POST', '/invitations/accept', {
    invitation: invitation('2'), home: { name: 'X', type: 'house', contents: doubled },
  });
});
