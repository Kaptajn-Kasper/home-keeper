import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { openDatabase } from './database.ts';
import { Store } from './store.ts';

const MIGRATIONS = join(import.meta.dirname, '../../migrations');

it('keeps people and homes from the first release', () => {
  const dir = mkdtempSync(join(tmpdir(), 'home-keeper-'));
  const first = join(dir, 'migrations');
  mkdirSync(first);
  const file = readdirSync(MIGRATIONS).find((f) => f.startsWith('001-'))!;
  copyFileSync(join(MIGRATIONS, file), join(first, file));

  const before = openDatabase(dir, first);
  const store = new Store(before);
  store.addPerson('anna', 'Anna', 'da');
  const home = store.addHome({ name: 'Skovvej 1', type: 'house' }, 'anna');
  before.close();

  const after = openDatabase(dir, MIGRATIONS);
  const upgraded = new Store(after);
  expect(upgraded.me('anna').homes).toEqual([{ id: home, name: 'Skovvej 1', type: 'house', role: 'owner' }]);
  upgraded.addOwnTask(home, { title: 'Rens dammen', description: '', months: [3] });
  expect(upgraded.ownTasks(home)).toHaveLength(1);
  after.close();
  rmSync(dir, { recursive: true });
});

// After a failed deploy, this version may run on a database that the next one has added columns to
it('works when every table has a column it does not know', () => {
  const dir = mkdtempSync(join(tmpdir(), 'home-keeper-'));
  const db = openDatabase(dir, MIGRATIONS);
  const tables = db
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map(({ name }) => String(name));
  for (const table of tables) db.exec(`ALTER TABLE ${table} ADD COLUMN added_later TEXT`);

  const store = new Store(db);
  store.addPerson('anna', 'Anna', 'da');
  store.addPasskey('anna', { id: 'key', public_key: new Uint8Array([1]), counter: 0, transports: [] });
  store.replaceRecoveryCodes('anna', ['code']);
  store.addSession('session', 'anna');
  store.addInvitation('invitation', null, 'anna');
  const home = store.addHome({ name: 'Skovvej 1', type: 'house' }, 'anna');
  store.addOwnTask(home, { title: 'Rens dammen', description: '', months: [3] });
  store.hideTask(home, 'clean-gutters');
  store.complete(home, store.ownTasks(home)[0]!.id, { year: 2026, month: 3 }, 'done', 'anna');
  const copy = store.addHome({ name: 'Skovvej 2', type: 'house' }, 'anna');
  store.fillHome(copy, store.contents(home));

  for (const table of tables) {
    expect(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()!['n'], table).toBeGreaterThan(0);
  }
  expect(store.contents(copy)).toMatchObject({
    ownTasks: [{ title: 'Rens dammen' }],
    hiddenTasks: ['clean-gutters'],
    completions: [{ year: 2026, month: 3, status: 'done' }],
  });
  db.close();
  rmSync(dir, { recursive: true });
});
