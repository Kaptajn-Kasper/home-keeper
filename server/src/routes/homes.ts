import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { Home, HomeChange, HomeFile, NewInvitation, NewOwner } from '@home-keeper/shared';
import { Type } from 'typebox';
import { guardHome, requireOwner } from '../access.ts';
import type { Store } from '../db/store.ts';
import { ApiError } from '../errors.ts';
import { taskRoutes } from './tasks.ts';
import { hash, newSecret } from '../secrets.ts';

const Params = Type.Object({ home: Type.String() });

/** Everything about one home. Registered under `/homes/:home`, and only for people in it. */
export function homeRoutes(store: Store): FastifyPluginAsyncTypebox {
  return async (app) => {
    guardHome(app, store);
    app.register(taskRoutes(store));

    app.get('/', { schema: { params: Params, response: { 200: Home } } }, async ({ params }) =>
      store.home(params.home)
    );

    app.patch(
      '/',
      { schema: { params: Params, body: HomeChange, response: { 200: Home } } },
      async ({ params, body }) => {
        store.changeHome(params.home, body);
        return store.home(params.home);
      }
    );

    app.delete('/', { schema: { params: Params } }, async (request, reply) => {
      requireOwner(request);
      store.deleteHome(request.params.home);
      return reply.code(204).send();
    });

    app.get(
      '/export',
      { schema: { params: Params, response: { 200: HomeFile } } },
      async ({ params }, reply) => {
        const { name, type } = store.home(params.home);
        const date = new Date().toISOString().slice(0, 10);
        reply.header('content-disposition', `attachment; filename="home-keeper-${date}.json"`);
        return {
          format: 'home-keeper' as const,
          version: 1 as const,
          home: { name, type },
          contents: store.contents(params.home),
        };
      }
    );

    app.post(
      '/invitations',
      { schema: { params: Params, response: { 200: NewInvitation } } },
      async ({ params, person }) => {
        const invitation = newSecret();
        const id = hash(invitation);
        return { id, invitation, expiresAt: store.addInvitation(id, params.home, person) };
      }
    );

    // By anyone in the home, as anyone can invite
    app.delete(
      '/invitations/:invitation',
      {
        schema: {
          params: Type.Object({ home: Type.String(), invitation: Type.String() }),
          response: { 200: Home },
        },
      },
      async ({ params }) => {
        if (!store.cancelInvitation(params.home, params.invitation)) throw new ApiError(404, 'not-found');
        return store.home(params.home);
      }
    );

    app.put(
      '/owner',
      { schema: { params: Params, body: NewOwner, response: { 200: Home } } },
      async (request) => {
        requireOwner(request);
        const { home } = request.params;
        return store.transaction(() => {
          if (!store.role(home, request.body.person)) throw new ApiError(404, 'not-found');
          store.changeOwner(home, request.body.person);
          return store.home(home);
        });
      }
    );

    // The owner removes others, and anyone else can leave
    app.delete(
      '/people/:person',
      { schema: { params: Type.Object({ home: Type.String(), person: Type.String() }) } },
      async (request, reply) => {
        const { home, person } = request.params;
        const isSelf = person === request.person;
        if (!isSelf) requireOwner(request);
        if (isSelf && request.role === 'owner') throw new ApiError(409, 'owner-must-hand-over');
        store.transaction(() => {
          if (!store.role(home, person)) throw new ApiError(404, 'not-found');
          store.removeMember(home, person);
        });
        return reply.code(204).send();
      }
    );
  };
}
