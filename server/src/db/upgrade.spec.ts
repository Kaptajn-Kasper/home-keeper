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
