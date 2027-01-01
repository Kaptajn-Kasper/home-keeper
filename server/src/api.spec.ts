import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Home, Me, Passkey, PasskeyQuestion } from '@home-keeper/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Authenticator } from '../test/authenticator.ts';
import { ORIGIN, Visitor } from '../test/visitor.ts';
import { buildApp } from './app.ts';
import { openDatabase } from './db/database.ts';
import { Store } from './db/store.ts';
import { hash } from './secrets.ts';

const DAY = 24 * 60 * 60_000;
const HOUSE = { name: 'Skovvej 1', type: 'house' } as const;

let dir: string;
let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
let routes: { method: string; url: string; isPublic: boolean }[];

/** An invitation to start a new home, as made on the server. */
function newHomeInvitation(): string {
  const secret = `new-home-${Math.random()}`;
  new Store(db).addInvitation(hash(secret), null, null);
  return secret;
}

/** Anna owns the home, Bo lives there too, and Eva has a home of her own. */
async function neighbours() {
  const [anna, bo, eva] = [new Visitor(app), new Visitor(app), new Visitor(app)];
  const annaMe = await anna.signUp(newHomeInvitation(), 'Anna', HOUSE);
  const home = annaMe.homes[0]!.id;
  const boMe = await bo.signUp(await anna.invite(home), 'Bo');
  const evaMe = await eva.signUp(newHomeInvitation(), 'Eva', { name: 'Byen', type: 'apartment' });
  return { anna, bo, eva, home, ids: { anna: annaMe.id, bo: boMe.id, eva: evaMe.id } };
}
const names = (home: Home) => home.people.map((p) => `${p.name} ${p.role}`);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-15T12:00:00Z') });
  dir = mkdtempSync(join(tmpdir(), 'home-keeper-'));
  db = openDatabase(dir, join(import.meta.dirname, '../migrations'));
  app = buildApp({ db, origin: ORIGIN });
  routes = [];
  app.addHook('onRoute', ({ method, url, config }) => {
    for (const m of [method].flat()) routes.push({ method: m, url, isPublic: !!config?.public });
  });
  await app.ready();
});
afterEach(async () => {
  await app.close();
  db.close();
  rmSync(dir, { recursive: true });
  vi.useRealTimers();
});

describe('access', () => {
  it('needs a signed-in person for everything but these', () => {
    expect(routes.filter((r) => r.isPublic && r.method !== 'HEAD').map((r) => r.url).sort()).toEqual([
      '/api/auth/recover',
      '/api/auth/sign-in',
      '/api/auth/sign-in/options',
      '/api/auth/sign-up',
      '/api/auth/sign-up/options',
      '/api/health',
      '/api/invitations/look',
    ]);
  });

  it('turns away strangers, and people from other homes, on every path', async () => {
    const { eva, home, ids } = await neighbours();
    const stranger = new Visitor(app);
    const closed = routes.filter((r) => !r.isPublic && r.method !== 'HEAD');
    expect(closed.length).toBeGreaterThan(10);
    for (const { method, url } of closed) {
      const path = url.replace('/api', '').replace(':home', home).replace(':person', ids.bo);
      const response = await stranger.send(method as 'GET', path);
      expect(`${url} ${response.statusCode}`).toBe(`${url} 401`);
      if (!url.includes(':home')) continue;
      expect(`${url} ${await eva.fail(method as 'GET', path)}`).toBe(`${url} 404 not-found`);
    }
  });

  it('refuses changes sent from other sites', async () => {
    const { anna } = await neighbours();
    for (const origin of ['https://evil.example', 'null', '']) {
      expect((await anna.send('PATCH', '/me', { name: 'X' }, { origin })).statusCode).toBe(403);
    }
    expect((await anna.me()).name).toBe('Anna');
  });

  it('keeps the session where neither scripts nor other sites can use it', async () => {
    const anna = new Visitor(app);
    await anna.signUp(newHomeInvitation(), 'Anna', HOUSE);
    const answer = anna.passkey.signIn(await anna.ask('POST', '/auth/sign-in/options'));
    const response = await anna.send('POST', '/auth/sign-in', answer);
    expect(response.cookies[0]).toMatchObject({
      name: '__Host-session', httpOnly: true, secure: true, sameSite: 'Strict', path: '/',
    });
  });

  it('stores no secrets', async () => {
    const { anna, home } = await neighbours();
    const invitation = await anna.invite(home);
    const tables = ['session', 'invitation', 'recovery_code'];
    const stored = JSON.stringify(tables.map((t) => db.prepare(`SELECT * FROM ${t}`).all()));
    for (const secret of [anna.cookie.split('=')[1]!, invitation, anna.recoveryCodes[0]!]) {
      expect(stored).not.toContain(secret);
      expect(stored).not.toContain(secret.replaceAll('-', ''));
    }
    expect(stored).toContain(hash(invitation));
  });

  it('limits how often visitors can try', async () => {
    const guess = (ip: string) =>
      new Visitor(app).send('POST', '/auth/recover', { code: 'X' }, { 'x-forwarded-for': ip });
    for (let i = 0; i < 30; i++) expect((await guess('1.1.1.1')).statusCode).toBe(400);
    const blocked = await guess('1.1.1.1');
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual({ error: 'too-many-requests' });
    expect((await guess('2.2.2.2')).statusCode).toBe(400);
  });
});

describe('signing up and in', () => {
  it('starts a new home, once per invitation', async () => {
    const invitation = newHomeInvitation();
    const anna = new Visitor(app);
    expect(await anna.ask('POST', '/invitations/look', { invitation })).toEqual({});
    expect(await anna.signUp(invitation, ' Anna ', HOUSE)).toMatchObject({
      name: 'Anna', language: 'da', recoveryCodesLeft: 8, homes: [{ ...HOUSE, role: 'owner' }],
    });
    expect(await new Visitor(app).fail('POST', '/invitations/look', { invitation })).toBe('404 invitation-invalid');
  });

  it('asks for the home before making a passkey', async () => {
    const body = { invitation: newHomeInvitation(), name: 'Anna', language: 'da' };
    expect(await new Visitor(app).fail('POST', '/auth/sign-up/options', body)).toBe('400 home-needed');
  });

  it('lets only the first of two people use an invitation', async () => {
    const invitation = newHomeInvitation();
    const [a, b] = [new Visitor(app), new Visitor(app)];
    const body = { invitation, name: 'A', language: 'da', home: HOUSE };
    const questions = [
      await a.ask<PasskeyQuestion>('POST', '/auth/sign-up/options', body),
      await b.ask<PasskeyQuestion>('POST', '/auth/sign-up/options', body),
    ] as const;
    await a.ask('POST', '/auth/sign-up', a.passkey.create(questions[0]));
    expect(await b.fail('POST', '/auth/sign-up', b.passkey.create(questions[1]))).toBe('404 invitation-invalid');
    expect(db.prepare('SELECT count(*) AS n FROM person').get()?.['n']).toBe(1);
    expect(await b.fail('GET', '/me')).toBe('401 signed-out');
  });

  it('signs in with a passkey, and out again', async () => {
    const { anna } = await neighbours();
    const cookie = anna.cookie;
    await anna.ask('POST', '/auth/sign-out');
    expect(anna.cookie).toBe('__Host-session=');
    anna.cookie = cookie; // A copy of the cookie is no use either
    expect(await anna.fail('GET', '/me')).toBe('401 signed-out');
    expect((await anna.signIn()).name).toBe('Anna');
  });

  it('refuses wrong passkeys', async () => {
    const { anna, bo } = await neighbours();
    const ask = () => anna.ask<PasskeyQuestion>('POST', '/auth/sign-in/options');
    const attempt = (answer: object) => new Visitor(app).fail('POST', '/auth/sign-in', answer);

    const unknown = new Authenticator(ORIGIN);
    expect(await attempt(unknown.signIn(await ask()))).toBe('400 passkey-failed');

    const forged = new Authenticator(ORIGIN);
    forged.id = anna.passkey.id; // Right name, wrong key
    expect(await attempt(forged.signIn(await ask()))).toBe('400 passkey-failed');

    bo.passkey.origin = 'https://evil.example';
    expect(await attempt(bo.passkey.signIn(await ask()))).toBe('400 passkey-failed');

    expect(await attempt({ ceremony: 'made-up', response: {} })).toBe('400 passkey-failed');
    expect(await attempt({ ceremony: (await ask()).ceremony, response: {} })).toBe('400 passkey-failed');
  });

  it('accepts an answer once, and only for five minutes', async () => {
    const { anna } = await neighbours();
    const answer = anna.passkey.signIn(await anna.ask('POST', '/auth/sign-in/options'));
    await anna.ask('POST', '/auth/sign-in', answer);
    expect(await anna.fail('POST', '/auth/sign-in', answer)).toBe('400 passkey-failed');

    const late = anna.passkey.signIn(await anna.ask('POST', '/auth/sign-in/options'));
    vi.advanceTimersByTime(6 * 60_000);
    expect(await anna.fail('POST', '/auth/sign-in', late)).toBe('400 passkey-failed');
  });

  it('keeps people signed in for 90 days after their last visit', async () => {
    const { anna } = await neighbours();
    vi.advanceTimersByTime(80 * DAY);
    const visit = await anna.send('GET', '/me');
    expect(visit.cookies[0]?.maxAge).toBe(90 * 24 * 60 * 60);
    expect((await anna.send('GET', '/me')).cookies).toEqual([]); // Once a day is enough
    vi.advanceTimersByTime(80 * DAY);
    await anna.me();
    vi.advanceTimersByTime(91 * DAY);
    expect(await anna.fail('GET', '/me')).toBe('401 signed-out');
  });
});

describe('recovery and passkeys', () => {
  it('lets a person in with each recovery code once, however they type it', async () => {
    const { anna } = await neighbours();
    expect(anna.recoveryCodes[0]).toMatch(/^([0-9A-Z]{4}-){3}[0-9A-Z]{4}$/);
    const code = ` ${anna.recoveryCodes[0]!.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o')}`;
    const phone = new Visitor(app);
    expect(await phone.ask<Me>('POST', '/auth/recover', { code })).toMatchObject({ name: 'Anna', recoveryCodesLeft: 7 });
    expect(await phone.fail('POST', '/auth/recover', { code })).toBe('400 recovery-code-invalid');
  });

  it('replaces the recovery codes', async () => {
    const { anna } = await neighbours();
    await anna.ask('POST', '/me/recovery-codes');
    expect(await new Visitor(app).fail('POST', '/auth/recover', { code: anna.recoveryCodes[0]! })).toBe(
      '400 recovery-code-invalid'
    );
    expect((await anna.me()).recoveryCodesLeft).toBe(8);
  });

  it('signs out other devices, when asked to and when the recovery codes are replaced', async () => {
    const { anna, bo } = await neighbours();
    const thief = new Visitor(app);
    await thief.ask('POST', '/auth/recover', { code: anna.recoveryCodes[0]! });
    await anna.ask('POST', '/me/recovery-codes');
    expect(await thief.fail('GET', '/me')).toBe('401 signed-out');

    const tablet = new Visitor(app);
    tablet.passkey = anna.passkey;
    await tablet.signIn();
    await anna.ask('POST', '/auth/sign-out-others');
    expect(await tablet.fail('GET', '/me')).toBe('401 signed-out');
    expect((await anna.me()).name).toBe('Anna');
    expect((await bo.me()).name).toBe('Bo');
  });

  it('replaces a lost phone: new passkey in, old one and its session out', async () => {
    const { anna } = await neighbours();
    const phone = new Visitor(app);
    await phone.ask('POST', '/auth/recover', { code: anna.recoveryCodes[0]! });
    const added = await phone.ask<Passkey[]>(
      'POST', '/me/passkeys', phone.passkey.create(await phone.ask('POST', '/me/passkeys/options'))
    );
    expect(added.length).toBe(2);

    const left = await phone.ask<Passkey[]>('DELETE', `/me/passkeys/${anna.passkey.id.toString('base64url')}`);
    expect(left.map((p) => p.id)).toEqual([phone.passkey.id.toString('base64url')]);
    expect(await anna.fail('GET', '/me')).toBe('401 signed-out');
    await expect(anna.signIn()).rejects.toThrow('passkey-failed');
    expect((await phone.signIn()).name).toBe('Anna');
    expect(await phone.fail('DELETE', `/me/passkeys/${left[0]!.id}`)).toBe('409 last-passkey');
    expect((await phone.signIn()).name).toBe('Anna');
  });

  it("can't be used to touch other people's passkeys", async () => {
    const { anna, bo } = await neighbours();
    expect(await bo.fail('DELETE', `/me/passkeys/${anna.passkey.id.toString('base64url')}`)).toBe('404 not-found');
    const question = await anna.ask<PasskeyQuestion>('POST', '/me/passkeys/options');
    expect(await bo.fail('POST', '/me/passkeys', new Authenticator(ORIGIN).create(question))).toBe('400 passkey-failed');
  });
});

describe('homes', () => {
  it('shows who invites, and lets a person with an account join a second home', async () => {
    const { anna, eva, home } = await neighbours();
    const invitation = await anna.invite(home);
    expect(await eva.ask('POST', '/invitations/look', { invitation })).toEqual({ home: HOUSE, invitedBy: 'Anna' });
    expect((await eva.ask<Me>('POST', '/invitations/accept', { invitation })).homes.map((h) => h.role)).toEqual([
      'owner', 'member',
    ]);
    expect(names(await anna.ask('GET', `/homes/${home}`))).toEqual(['Anna owner', 'Bo member', 'Eva member']);
  });

  it('keeps the invitation when it is opened by someone who already lives there', async () => {
    const { anna, bo, home } = await neighbours();
    const invitation = await anna.invite(home);
    expect(await bo.fail('POST', '/invitations/accept', { invitation })).toBe('409 already-member');
    await new Visitor(app).ask('POST', '/invitations/look', { invitation });
  });

  it('stops invitations after 7 days', async () => {
    const { anna, home } = await neighbours();
    const invitation = await anna.invite(home);
    vi.advanceTimersByTime(7 * DAY);
    expect(await new Visitor(app).fail('POST', '/invitations/look', { invitation })).toBe('404 invitation-invalid');
  });

  it('shows open invitations, and lets anyone in the home cancel them', async () => {
    const { anna, bo, eva, home } = await neighbours();
    const open = async () => (await anna.ask<Home>('GET', `/homes/${home}`)).invitations;
    expect(await open()).toEqual([]); // Those that were used are gone
    const invitation = await anna.invite(home);
    const [shown] = await open();
    expect(shown).toEqual({ id: expect.any(String), invitedBy: 'Anna', expiresAt: Date.now() + 7 * DAY });
    expect(await new Visitor(app).fail('POST', '/invitations/look', { invitation: shown!.id })).toBe(
      '404 invitation-invalid'
    );

    // Not through another home either
    const other = (await eva.me()).homes[0]!.id;
    expect(await eva.fail('DELETE', `/homes/${home}/invitations/${shown!.id}`)).toBe('404 not-found');
    expect(await eva.fail('DELETE', `/homes/${other}/invitations/${shown!.id}`)).toBe('404 not-found');

    expect(await bo.ask('DELETE', `/homes/${home}/invitations/${shown!.id}`)).toMatchObject({ invitations: [] });
    expect(await eva.fail('POST', '/invitations/accept', { invitation })).toBe('404 invitation-invalid');

    await anna.invite(home);
    vi.advanceTimersByTime(7 * DAY);
    expect(await open()).toEqual([]);
  });

  it('lets everyone change the home, but only the owner remove people or delete it', async () => {
    const { anna, bo, home, ids } = await neighbours();
    expect(await bo.ask('PATCH', `/homes/${home}`, { name: 'Skovvej 2' })).toMatchObject({ name: 'Skovvej 2', type: 'house' });
    expect(await bo.fail('DELETE', `/homes/${home}/people/${ids.anna}`)).toBe('403 not-allowed');
    expect(await bo.fail('PUT', `/homes/${home}/owner`, { person: ids.bo })).toBe('403 not-allowed');
    expect(await bo.fail('DELETE', `/homes/${home}`)).toBe('403 not-allowed');

    await anna.ask('DELETE', `/homes/${home}`);
    expect((await bo.me()).homes).toEqual([]);
  });

  it('shuts out a removed person, with the invitations they made', async () => {
    const { anna, bo, home, ids } = await neighbours();
    const invitation = await bo.invite(home);
    await anna.ask('DELETE', `/homes/${home}/people/${ids.bo}`);
    expect(await bo.fail('GET', `/homes/${home}`)).toBe('404 not-found');
    expect(await bo.fail('POST', '/invitations/accept', { invitation })).toBe('404 invitation-invalid');
  });

  it('always has an owner', async () => {
    const { anna, bo, eva, home, ids } = await neighbours();
    expect(await anna.fail('DELETE', `/homes/${home}/people/${ids.anna}`)).toBe('409 owner-must-hand-over');
    expect(await anna.fail('DELETE', '/me')).toBe('409 owner-must-hand-over');
    expect(await anna.fail('PUT', `/homes/${home}/owner`, { person: ids.eva })).toBe('404 not-found');

    expect(names(await anna.ask('PUT', `/homes/${home}/owner`, { person: ids.bo }))).toEqual(['Anna member', 'Bo owner']);
    await anna.ask('DELETE', `/homes/${home}/people/${ids.anna}`);
    expect(names(await bo.ask('GET', `/homes/${home}`))).toEqual(['Bo owner']);
    expect((await eva.me()).homes.length).toBe(1);
  });

  it('deletes a person, and the home if nobody else lives there', async () => {
    const { bo, eva, home } = await neighbours();
    await bo.ask('DELETE', '/me');
    await eva.ask('DELETE', '/me');
    const count = (table: string) => db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.['n'];
    expect(count('person')).toBe(1);
    expect(db.prepare('SELECT id FROM home').all().map((h) => h['id'])).toEqual([home]);
    for (const table of ['passkey', 'session', 'membership']) expect(`${table} ${count(table)}`).toBe(`${table} 1`);
    expect(count('recovery_code')).toBe(8);
  });
});
