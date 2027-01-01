import { randomUUID } from 'node:crypto';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import {
  AcceptInvitation, Invitation, InvitationSecret, Me, MeChange, Passkey, PasskeyAnswer,
  PasskeyQuestion, Recover, RecoveryCodes, SignUp, type NewHome,
} from '@home-keeper/shared';
import { Type } from 'typebox';
import { sessionHash, signIn, signOut } from '../access.ts';
import type { InvitationRecord, Store } from '../db/store.ts';
import { ApiError } from '../errors.ts';
import { Passkeys } from '../passkeys.ts';
import { hash, hashRecoveryCode, newRecoveryCode } from '../secrets.ts';

const RECOVERY_CODES = 8;

/** What to remember while the browser makes a passkey. `signUp` is for new people only. */
interface PasskeyOwner {
  personId: string;
  name: string;
  signUp?: SignUp;
}

/** Signing up and in, invitations, and people's own account. */
export function peopleRoutes(store: Store, origin: string): FastifyPluginAsyncTypebox {
  const passkeys = new Passkeys<PasskeyOwner>(store, origin);

  const newRecoveryCodes = (personId: string) => {
    const recoveryCodes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
    store.replaceRecoveryCodes(personId, recoveryCodes.map(hashRecoveryCode));
    return { recoveryCodes };
  };
  const findInvitation = (secret: string, home: NewHome | undefined) => {
    const invitation = store.invitation(hash(secret));
    if (!invitation) throw new ApiError(404, 'invitation-invalid');
    if (!invitation.home_id && !home) throw new ApiError(400, 'home-needed');
    return invitation;
  };
  const useInvitation = (invitation: InvitationRecord, personId: string, home?: NewHome) => {
    store.deleteInvitation(invitation.hash);
    if (invitation.home_id) {
      store.addMember(invitation.home_id, personId, 'member');
      return;
    }
    const id = store.addHome(home!, personId);
    if (home!.contents) store.fillHome(id, home!.contents);
  };

  return async (app) => {
    const open = { public: true, rateLimit: { max: 30, timeWindow: '1 minute' } };

    // ── Without being signed in ─────────────────────────────

    app.post(
      '/invitations/look',
      { config: open, schema: { body: InvitationSecret, response: { 200: Invitation } } },
      async ({ body }) => {
        const invitation = store.invitation(hash(body.invitation));
        if (!invitation) throw new ApiError(404, 'invitation-invalid');
        const { home_name: name, home_type: type, invited_by } = invitation;
        return {
          ...(name && type && { home: { name, type } }),
          ...(invited_by && { invitedBy: invited_by }),
        };
      }
    );

    app.post(
      '/auth/sign-up/options',
      { config: open, schema: { body: SignUp, response: { 200: PasskeyQuestion } } },
      async ({ body }) => {
        findInvitation(body.invitation, body.home);
        return passkeys.askToCreate({ personId: randomUUID(), name: body.name.trim(), signUp: body });
      }
    );

    app.post(
      '/auth/sign-up',
      { config: open, schema: { body: PasskeyAnswer, response: { 200: RecoveryCodes } } },
      async ({ body }, reply) => {
        const { data, passkey } = await passkeys.create(body);
        const { personId, name, signUp } = data;
        if (!signUp) throw new ApiError(400, 'passkey-failed'); // Made for POST /me/passkeys
        return store.transaction(() => {
          // Again, as somebody else may have used it in the meantime
          const invitation = findInvitation(signUp.invitation, signUp.home);
          store.addPerson(personId, name, signUp.language);
          store.addPasskey(personId, passkey);
          useInvitation(invitation, personId, signUp.home);
          signIn(store, reply, personId);
          return newRecoveryCodes(personId);
        });
      }
    );

    app.post(
      '/auth/sign-in/options',
      { config: open, schema: { response: { 200: PasskeyQuestion } } },
      async () => passkeys.askToSignIn()
    );

    app.post(
      '/auth/sign-in',
      { config: open, schema: { body: PasskeyAnswer, response: { 200: Me } } },
      async ({ body }, reply) => {
        const personId = await passkeys.signIn(body);
        signIn(store, reply, personId);
        return store.me(personId);
      }
    );

    app.post(
      '/auth/recover',
      { config: open, schema: { body: Recover, response: { 200: Me } } },
      async ({ body }, reply) => {
        const personId = store.useRecoveryCode(hashRecoveryCode(body.code));
        if (!personId) throw new ApiError(400, 'recovery-code-invalid');
        signIn(store, reply, personId);
        return store.me(personId);
      }
    );

    // ── Signed in ───────────────────────────────────────────

    app.post('/auth/sign-out', async (request, reply) => {
      signOut(store, request, reply);
      return reply.code(204).send();
    });

    app.post('/auth/sign-out-others', async (request, reply) => {
      store.deleteOtherSessions(request.person, sessionHash(request));
      return reply.code(204).send();
    });

    app.post(
      '/invitations/accept',
      { schema: { body: AcceptInvitation, response: { 200: Me } } },
      async ({ body, person }) =>
        store.transaction(() => {
          const invitation = findInvitation(body.invitation, body.home);
          if (invitation.home_id && store.role(invitation.home_id, person)) {
            throw new ApiError(409, 'already-member');
          }
          useInvitation(invitation, person, body.home);
          return store.me(person);
        })
    );

    app.get('/me', { schema: { response: { 200: Me } } }, async ({ person }) => store.me(person));

    app.patch(
      '/me',
      { schema: { body: MeChange, response: { 200: Me } } },
      async ({ body, person }) => {
        store.changePerson(person, { name: body.name?.trim(), language: body.language });
        return store.me(person);
      }
    );

    app.delete('/me', async (request, reply) => {
      store.transaction(() => {
        if (store.isNeededAsOwner(request.person)) throw new ApiError(409, 'owner-must-hand-over');
        store.deletePerson(request.person);
      });
      signOut(store, request, reply);
      return reply.code(204).send();
    });

    // Maybe because somebody else has seen the old ones, and may have signed in with one
    app.post(
      '/me/recovery-codes',
      { schema: { response: { 200: RecoveryCodes } } },
      async (request) =>
        store.transaction(() => {
          store.deleteOtherSessions(request.person, sessionHash(request));
          return newRecoveryCodes(request.person);
        })
    );

    app.get(
      '/me/passkeys',
      { schema: { response: { 200: Type.Array(Passkey) } } },
      async ({ person }) => store.passkeys(person)
    );

    app.post(
      '/me/passkeys/options',
      { schema: { response: { 200: PasskeyQuestion } } },
      async ({ person }) => passkeys.askToCreate({ personId: person, name: store.me(person).name })
    );

    app.post(
      '/me/passkeys',
      { schema: { body: PasskeyAnswer, response: { 200: Type.Array(Passkey) } } },
      async ({ body, person }) => {
        const { data, passkey } = await passkeys.create(body);
        if (data.signUp || data.personId !== person) throw new ApiError(400, 'passkey-failed');
        store.addPasskey(person, passkey);
        return store.passkeys(person);
      }
    );

    // Often because a device is lost, so whoever has it is signed out as well
    app.delete(
      '/me/passkeys/:passkey',
      { schema: { params: Type.Object({ passkey: Type.String() }), response: { 200: Type.Array(Passkey) } } },
      async (request) =>
        store.transaction(() => {
          const { person, params } = request;
          if (!store.deletePasskey(person, params.passkey)) throw new ApiError(404, 'not-found');
          if (store.passkeys(person).length === 0) throw new ApiError(409, 'last-passkey');
          store.deleteOtherSessions(person, sessionHash(request));
          return store.passkeys(person);
        })
    );
  };
}
