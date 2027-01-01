import { randomUUID } from 'node:crypto';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { danishMonth } from '@home-keeper/shared/schedule';
import type {
  Completion, CompletionStatus, Home, HomeChange, HomeContents, HomeDetails, HomeType, Me, MeChange, Passkey, Role, Task, TaskDetails, YearMonth,
} from '@home-keeper/shared';

const DAY = 24 * 60 * 60_000;
export const SESSION_LIFETIME = 90 * DAY;
export const INVITATION_LIFETIME = 7 * DAY;

export interface PasskeyRecord {
  id: string;
  person_id: string;
  public_key: Uint8Array<ArrayBuffer>;
  counter: number;
  transports: string;
}
export type NewPasskey = Omit<PasskeyRecord, 'person_id' | 'transports'> & { transports: string[] };

export interface InvitationRecord {
  hash: string;
  home_id: string | null;
  home_name: string | null;
  home_type: HomeType | null;
  invited_by: string | null;
}

/** Everything the server asks the database. Takes and gives hashes, never the secrets themselves. */
export class Store {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  /** All of `work` happens, or nothing. `work` can't be async: others would get in between. */
  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK');
      throw e;
    }
  }

  isAnswering(): boolean {
    return this.get('SELECT 1 AS yes')?.['yes'] === 1;
  }

  // ── People ────────────────────────────────────────────────

  addPerson(id: string, name: string, language: Me['language']): void {
    this.run(
      'INSERT INTO person (id, name, language, created_at) VALUES (?, ?, ?, ?)',
      id, name, language, Date.now()
    );
  }

  me(personId: string): Me {
    const person = this.get<Pick<Me, 'id' | 'name' | 'language'>>(
      'SELECT id, name, language FROM person WHERE id = ?', personId
    )!;
    const codes = this.get<{ n: number }>(
      'SELECT count(*) AS n FROM recovery_code WHERE person_id = ?', personId
    )!;
    const homes = this.all<Me['homes'][number]>(
      `SELECT home.id, home.name, home.type, membership.role
       FROM membership JOIN home ON home.id = home_id
       WHERE person_id = ? ORDER BY membership.rowid`,
      personId
    );
    return { ...person, recoveryCodesLeft: codes.n, homes };
  }

  changePerson(id: string, { name = null, language = null }: Partial<Record<keyof MeChange, string | null>>): void {
    this.run(
      'UPDATE person SET name = coalesce(?, name), language = coalesce(?, language) WHERE id = ?',
      name, language, id
    );
  }

  /** Homes nobody else lives in go too. */
  deletePerson(id: string): void {
    this.run(
      `DELETE FROM home WHERE id IN (
         SELECT home_id FROM membership GROUP BY home_id HAVING count(*) = 1 AND max(person_id) = ?)`,
      id
    );
    this.run('DELETE FROM person WHERE id = ?', id);
  }

  // ── Ways to sign in ───────────────────────────────────────

  addPasskey(personId: string, { id, public_key, counter, transports }: NewPasskey): void {
    const now = Date.now();
    this.run(
      `INSERT INTO passkey (id, person_id, public_key, counter, transports, created_at, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id, personId, public_key, counter, JSON.stringify(transports), now, now
    );
  }

  passkey(id: string): PasskeyRecord | undefined {
    return this.get('SELECT * FROM passkey WHERE id = ?', id);
  }

  passkeyUsed(id: string, counter: number): void {
    this.run('UPDATE passkey SET counter = ?, last_used_at = ? WHERE id = ?', counter, Date.now(), id);
  }

  passkeys(personId: string): Passkey[] {
    return this.all(
      `SELECT id, created_at AS createdAt, last_used_at AS lastUsedAt
       FROM passkey WHERE person_id = ? ORDER BY rowid`,
      personId
    );
  }

  deletePasskey(personId: string, id: string): boolean {
    return this.run('DELETE FROM passkey WHERE person_id = ? AND id = ?', personId, id) > 0;
  }

  replaceRecoveryCodes(personId: string, hashes: string[]): void {
    this.run('DELETE FROM recovery_code WHERE person_id = ?', personId);
    for (const hash of hashes) {
      this.run('INSERT INTO recovery_code (hash, person_id) VALUES (?, ?)', hash, personId);
    }
  }

  /** The person whose code it was. It can't be used again. */
  useRecoveryCode(hash: string): string | undefined {
    return this.get<{ person_id: string }>(
      'DELETE FROM recovery_code WHERE hash = ? RETURNING person_id', hash
    )?.person_id;
  }

  // ── Sessions ──────────────────────────────────────────────

  addSession(hash: string, personId: string): void {
    const now = Date.now();
    this.run('DELETE FROM session WHERE last_seen_at <= ?', now - SESSION_LIFETIME);
    this.run('INSERT INTO session (hash, person_id, last_seen_at) VALUES (?, ?, ?)', hash, personId, now);
  }

  /** `renewed` is true at most once a day, so not every request writes to the database. */
  session(hash: string): { personId: string; renewed: boolean } | undefined {
    const now = Date.now();
    const found = this.get<{ person_id: string; last_seen_at: number }>(
      'SELECT person_id, last_seen_at FROM session WHERE hash = ? AND last_seen_at > ?',
      hash, now - SESSION_LIFETIME
    );
    if (!found) return undefined;
    const renewed = found.last_seen_at < now - DAY;
    if (renewed) this.run('UPDATE session SET last_seen_at = ? WHERE hash = ?', now, hash);
    return { personId: found.person_id, renewed };
  }

  deleteSession(hash: string): void {
    this.run('DELETE FROM session WHERE hash = ?', hash);
  }

  deleteOtherSessions(personId: string, hash: string): void {
    this.run('DELETE FROM session WHERE person_id = ? AND hash <> ?', personId, hash);
  }

  // ── Homes ─────────────────────────────────────────────────

  addHome({ name, type }: HomeDetails, ownerId: string): string {
    const id = randomUUID();
    this.run(
      'INSERT INTO home (id, name, type, created_at) VALUES (?, ?, ?, ?)',
      id, name.trim(), type, Date.now()
    );
    this.addMember(id, ownerId, 'owner');
    return id;
  }

  home(id: string): Home {
    const home = this.get<Omit<Home, 'people' | 'invitations'>>('SELECT id, name, type FROM home WHERE id = ?', id)!;
    const people = this.all<Home['people'][number]>(
      `SELECT person.id, person.name, membership.role
       FROM membership JOIN person ON person.id = person_id
       WHERE home_id = ? ORDER BY membership.rowid`,
      id
    );
    return { ...home, people, invitations: this.invitations(id) };
  }

  changeHome(id: string, { name, type }: HomeChange): void {
    this.run(
      'UPDATE home SET name = coalesce(?, name), type = coalesce(?, type) WHERE id = ?',
      name?.trim() ?? null, type ?? null, id
    );
  }

  deleteHome(id: string): void {
    this.run('DELETE FROM home WHERE id = ?', id);
  }

  addMember(homeId: string, personId: string, role: Role): void {
    this.run(
      'INSERT INTO membership (home_id, person_id, role, joined_at) VALUES (?, ?, ?, ?)',
      homeId, personId, role, Date.now()
    );
  }

  role(homeId: string, personId: string): Role | undefined {
    return this.get<{ role: Role }>(
      'SELECT role FROM membership WHERE home_id = ? AND person_id = ?', homeId, personId
    )?.role;
  }

  /** Their unused invitations go too, or they could use one to come back. */
  removeMember(homeId: string, personId: string): void {
    this.run('DELETE FROM membership WHERE home_id = ? AND person_id = ?', homeId, personId);
    this.run('DELETE FROM invitation WHERE home_id = ? AND created_by = ?', homeId, personId);
  }

  changeOwner(homeId: string, personId: string): void {
    this.run("UPDATE membership SET role = 'member' WHERE home_id = ? AND role = 'owner'", homeId);
    this.run(
      "UPDATE membership SET role = 'owner' WHERE home_id = ? AND person_id = ?", homeId, personId
    );
  }

  /** Whether the person owns a home where others live too. */
  isNeededAsOwner(personId: string): boolean {
    return !!this.get(
      `SELECT 1 FROM membership AS mine WHERE person_id = ? AND role = 'owner'
       AND EXISTS (SELECT 1 FROM membership WHERE home_id = mine.home_id AND person_id <> mine.person_id)`,
      personId
    );
  }

  // ── Tasks ─────────────────────────────────────────────────

  /** When the home was started. */
  homeStart(homeId: string): YearMonth {
    const home = this.get<{ created_at: number }>('SELECT created_at FROM home WHERE id = ?', homeId)!;
    return danishMonth(home.created_at);
  }

  ownTasks(homeId: string): Omit<Task, 'builtIn' | 'hidden'>[] {
    const rows = this.all<{ id: string; title: string; description: string; months: string; months_set_at: number }>(
      'SELECT * FROM own_task WHERE home_id = ? ORDER BY rowid', homeId
    );
    return rows.map(({ id, title, description, months, months_set_at }) => ({
      id, title, description, months: JSON.parse(months) as number[], from: danishMonth(months_set_at),
    }));
  }

  addOwnTask(homeId: string, { title, description, months }: TaskDetails): void {
    const now = Date.now();
    this.run(
      `INSERT INTO own_task (id, home_id, title, description, months, months_set_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(), homeId, title.trim(), description.trim(), toJson(months), now, now
    );
  }

  /** With other months, the task starts afresh. */
  changeOwnTask(homeId: string, id: string, { title, description, months }: TaskDetails): boolean {
    return this.run(
      `UPDATE own_task SET title = ?, description = ?, months = ?,
         months_set_at = CASE WHEN months = ? THEN months_set_at ELSE ? END
       WHERE home_id = ? AND id = ?`,
      title.trim(), description.trim(), toJson(months), toJson(months), Date.now(), homeId, id
    ) > 0;
  }

  /** Its history goes too. */
  deleteOwnTask(homeId: string, id: string): boolean {
    if (this.run('DELETE FROM own_task WHERE home_id = ? AND id = ?', homeId, id) === 0) return false;
    this.run('DELETE FROM completion WHERE home_id = ? AND task_id = ?', homeId, id);
    return true;
  }

  hiddenTasks(homeId: string): Set<string> {
    const rows = this.all<{ task_id: string }>('SELECT task_id FROM hidden_task WHERE home_id = ?', homeId);
    return new Set(rows.map((r) => r.task_id));
  }

  hideTask(homeId: string, id: string): void {
    this.run('INSERT INTO hidden_task (home_id, task_id) VALUES (?, ?) ON CONFLICT DO NOTHING', homeId, id);
  }

  showTask(homeId: string, id: string): void {
    this.run('DELETE FROM hidden_task WHERE home_id = ? AND task_id = ?', homeId, id);
  }

  completions(homeId: string, fromYear: number): Completion[] {
    const rows = this.all<Omit<Completion, 'on' | 'by'> & { completed_at: number; by: string | null }>(
      `SELECT task_id AS task, year, month, status, completed_at, person.name AS by
       FROM completion LEFT JOIN person ON person.id = person_id
       WHERE home_id = ? AND year >= ? ORDER BY year, month, task_id`,
      homeId, fromYear
    );
    return rows.map(({ completed_at, by, ...rest }) => ({
      ...rest, on: danishMonth(completed_at), ...(by && { by }),
    }));
  }

  /** When two people tick off the same task, the first one is remembered. */
  complete(homeId: string, task: string, { year, month }: YearMonth, status: CompletionStatus, personId: string): void {
    this.run(
      `INSERT INTO completion (home_id, task_id, year, month, status, person_id, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE
       SET status = excluded.status, person_id = excluded.person_id, completed_at = excluded.completed_at
       WHERE status <> excluded.status`,
      homeId, task, year, month, status, personId, Date.now()
    );
  }

  undoCompletion(homeId: string, task: string, { year, month }: YearMonth): void {
    this.run(
      'DELETE FROM completion WHERE home_id = ? AND task_id = ? AND year = ? AND month = ?',
      homeId, task, year, month
    );
  }

  // ── Export and import ─────────────────────────────────────

  contents(homeId: string): HomeContents {
    const home = this.get<{ created_at: number }>('SELECT created_at FROM home WHERE id = ?', homeId)!;
    const ownTasks = this.all<Omit<HomeContents['ownTasks'][number], 'months'> & { months: string }>(
      `SELECT id, title, description, months, months_set_at AS monthsSetAt
       FROM own_task WHERE home_id = ? ORDER BY rowid`,
      homeId
    );
    return {
      startedAt: home.created_at,
      ownTasks: ownTasks.map((t) => ({ ...t, months: JSON.parse(t.months) as number[] })),
      hiddenTasks: [...this.hiddenTasks(homeId)],
      completions: this.all(
        `SELECT task_id AS task, year, month, status, completed_at AS completedAt
         FROM completion WHERE home_id = ? ORDER BY year, month, task_id`,
        homeId
      ),
    };
  }

  /** For a home that was just added. Own tasks get new ids, as the old home may still exist. */
  fillHome(homeId: string, { startedAt, ownTasks, hiddenTasks, completions }: HomeContents): void {
    this.run('UPDATE home SET created_at = ? WHERE id = ?', startedAt, homeId);
    const newIds = new Map<string, string>();
    for (const { id, title, description, months, monthsSetAt } of ownTasks) {
      newIds.set(id, randomUUID());
      this.run(
        `INSERT INTO own_task (id, home_id, title, description, months, months_set_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        newIds.get(id)!, homeId, title, description, toJson(months), monthsSetAt, monthsSetAt
      );
    }
    for (const id of hiddenTasks) this.hideTask(homeId, id);
    for (const { task, year, month, status, completedAt } of completions) {
      this.run(
        `INSERT INTO completion (home_id, task_id, year, month, status, person_id, completed_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?) ON CONFLICT DO NOTHING`,
        homeId, newIds.get(task) ?? task, year, month, status, completedAt
      );
    }
  }

  // ── Invitations ───────────────────────────────────────────

  /** Without a home, it is an invitation to start a new one. Returns when it expires. */
  addInvitation(hash: string, homeId: string | null, createdBy: string | null): number {
    const now = Date.now();
    this.run('DELETE FROM invitation WHERE expires_at <= ?', now);
    this.run(
      'INSERT INTO invitation (hash, home_id, created_by, expires_at) VALUES (?, ?, ?, ?)',
      hash, homeId, createdBy, now + INVITATION_LIFETIME
    );
    return now + INVITATION_LIFETIME;
  }

  invitation(hash: string): InvitationRecord | undefined {
    return this.get(
      `SELECT invitation.hash, home_id, home.name AS home_name, home.type AS home_type,
              person.name AS invited_by
       FROM invitation LEFT JOIN home ON home.id = home_id LEFT JOIN person ON person.id = created_by
       WHERE hash = ? AND expires_at > ?`,
      hash, Date.now()
    );
  }

  /** Identified by their hash, which can't be turned back into a link. */
  private invitations(homeId: string): Home['invitations'] {
    return this.all(
      `SELECT hash AS id, person.name AS invitedBy, expires_at AS expiresAt
       FROM invitation JOIN person ON person.id = created_by
       WHERE home_id = ? AND expires_at > ? ORDER BY expires_at`,
      homeId, Date.now()
    );
  }

  deleteInvitation(hash: string): void {
    this.run('DELETE FROM invitation WHERE hash = ?', hash);
  }

  cancelInvitation(homeId: string, hash: string): boolean {
    return this.run('DELETE FROM invitation WHERE home_id = ? AND hash = ?', homeId, hash) > 0;
  }

  // ──────────────────────────────────────────────────────────

  private get<T = Record<string, unknown>>(sql: string, ...values: SQLInputValue[]): T | undefined {
    return this.db.prepare(sql).get(...values) as T | undefined;
  }

  private all<T>(sql: string, ...values: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...values) as T[];
  }

  private run(sql: string, ...values: SQLInputValue[]): number {
    return Number(this.db.prepare(sql).run(...values).changes);
  }
}

/** In order, so the same months always look the same. */
function toJson(months: number[]): string {
  return JSON.stringify([...months].sort((a, b) => a - b));
}
