import type { ErrorCode, HomeDetails, Me, PasskeyQuestion, RecoveryCodes } from '@home-keeper/shared';
import type { InjectOptions } from 'fastify';
import type { buildApp } from '../src/app.ts';
import { Authenticator } from './authenticator.ts';

export const ORIGIN = 'https://example.com';

/** A browser with a passkey, keeping its cookie between requests. */
export class Visitor {
  cookie = '';
  passkey = new Authenticator(ORIGIN);
  recoveryCodes: string[] = [];
  private app: ReturnType<typeof buildApp>;

  constructor(app: ReturnType<typeof buildApp>) {
    this.app = app;
  }

  async send(method: InjectOptions['method'], path: string, body?: object, headers: object = {}) {
    const response = await this.app.inject({
      method,
      url: `/api${path}`,
      headers: { origin: ORIGIN, cookie: this.cookie, ...headers },
      ...(body && { payload: body }),
    });
    const set = response.cookies.find((c) => c.name === '__Host-session');
    if (set) this.cookie = `${set.name}=${set.value}`;
    return response;
  }

  /** The answer to a request that has to succeed. */
  async ask<T = unknown>(method: InjectOptions['method'], path: string, body?: object): Promise<T> {
    const response = await this.send(method, path, body);
    if (response.statusCode >= 300) throw new Error(`${method} ${path}: ${response.statusCode} ${response.body}`);
    return (response.body ? response.json() : undefined) as T;
  }

  /** Status and code of a request that has to fail, like "404 not-found". */
  async fail(method: InjectOptions['method'], path: string, body?: object): Promise<string> {
    const response = await this.send(method, path, body);
    if (response.statusCode < 300) throw new Error(`${method} ${path} succeeded`);
    return `${response.statusCode} ${response.json<{ error: ErrorCode }>().error}`;
  }

  async signUp(invitation: string, name: string, home?: HomeDetails): Promise<Me> {
    const question = await this.ask<PasskeyQuestion>('POST', '/auth/sign-up/options', {
      invitation, name, language: 'da', home,
    });
    const answer = this.passkey.create(question);
    this.recoveryCodes = (await this.ask<RecoveryCodes>('POST', '/auth/sign-up', answer)).recoveryCodes;
    return this.me();
  }

  async signIn(): Promise<Me> {
    return this.ask('POST', '/auth/sign-in', this.passkey.signIn(await this.ask('POST', '/auth/sign-in/options')));
  }

  me(): Promise<Me> {
    return this.ask('GET', '/me');
  }

  async invite(home: string): Promise<string> {
    return (await this.ask<{ invitation: string }>('POST', `/homes/${home}/invitations`)).invitation;
  }
}
