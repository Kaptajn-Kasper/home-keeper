import type { Role } from '@home-keeper/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { SESSION_LIFETIME, type Store } from './db/store.ts';
import { ApiError } from './errors.ts';
import { hash, newSecret } from './secrets.ts';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Can be used without being signed in. */
    public?: boolean;
  }
  interface FastifyRequest {
    /** Id of the person who is signed in. Not set on public paths. */
    person: string;
    /** The person's role in the home. Only set on paths under a home. */
    role: Role;
  }
}

/** `__Host-` makes browsers insist on HTTPS and on this exact site. */
const COOKIE = '__Host-session';
const COOKIE_OPTIONS = { path: '/', httpOnly: true, secure: true, sameSite: 'strict' } as const;

/**
 * Who may do what, for the whole API:
 *
 * - Everything needs a signed-in person, unless the path says `config: { public: true }`.
 * - Changes must come from our own pages.
 */
export function guardApi(app: FastifyInstance, store: Store, origin: string): void {
  app.decorateRequest('person', '');
  app.decorateRequest('role', 'member');

  app.addHook('onRequest', async (request, reply) => {
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.origin !== origin) {
      throw new ApiError(403, 'not-allowed');
    }
    if (request.routeOptions.config.public) return;

    const secret = request.cookies[COOKIE];
    const session = secret ? store.session(hash(secret)) : undefined;
    if (!secret || !session) throw new ApiError(401, 'signed-out');
    if (session.renewed) setCookie(reply, secret);
    request.person = session.personId;
  });
}

/** For paths with `:home`: only for people in it. To others, the home doesn't exist. */
export function guardHome(app: FastifyInstance, store: Store): void {
  app.addHook('onRequest', async (request) => {
    const { home } = request.params as { home: string };
    const role = store.role(home, request.person);
    if (!role) throw new ApiError(404, 'not-found');
    request.role = role;
  });
}

export function requireOwner(request: FastifyRequest): void {
  if (request.role !== 'owner') throw new ApiError(403, 'not-allowed');
}

export function signIn(store: Store, reply: FastifyReply, personId: string): void {
  const secret = newSecret();
  store.addSession(hash(secret), personId);
  setCookie(reply, secret);
}

export function signOut(store: Store, request: FastifyRequest, reply: FastifyReply): void {
  store.deleteSession(sessionHash(request));
  reply.clearCookie(COOKIE, COOKIE_OPTIONS);
}

export function sessionHash(request: FastifyRequest): string {
  return hash(request.cookies[COOKIE] ?? '');
}

function setCookie(reply: FastifyReply, secret: string): void {
  reply.setCookie(COOKIE, secret, { ...COOKIE_OPTIONS, maxAge: SESSION_LIFETIME / 1000 });
}
