import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { PasskeyAnswer, PasskeyQuestion } from '@home-keeper/shared';
import { Ceremonies } from './ceremonies.ts';
import type { NewPasskey, PasskeyRecord, Store } from './db/store.ts';
import { ApiError } from './errors.ts';

interface NewOwner {
  personId: string;
  name: string;
}

/**
 * Making and using passkeys. `T` is what to remember between question and answer when
 * making one. Nothing is saved here, except that a passkey was used.
 */
export class Passkeys<T extends NewOwner> {
  private readonly creations = new Ceremonies<{ challenge: string; data: T }>();
  private readonly signIns = new Ceremonies<{ challenge: string }>();
  private readonly store: Store;
  private readonly origin: string;
  private readonly site: string;

  constructor(store: Store, origin: string) {
    this.store = store;
    this.origin = origin;
    this.site = new URL(origin).hostname;
  }

  async askToCreate(data: T): Promise<PasskeyQuestion> {
    const options = await generateRegistrationOptions({
      rpName: 'Home Keeper',
      rpID: this.site,
      userID: new TextEncoder().encode(data.personId),
      userName: data.name,
      userDisplayName: data.name,
      excludeCredentials: this.store.passkeys(data.personId).map(({ id }) => ({ id })),
      // Kept on the device with the person's name, so nobody has to type who they are
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    return { ceremony: this.creations.start({ challenge: options.challenge, data }), options };
  }

  async create({ ceremony, response }: PasskeyAnswer): Promise<{ data: T; passkey: NewPasskey }> {
    const { challenge, data } = this.creations.finish(ceremony);
    const { registrationInfo } = await orFail(
      verifyRegistrationResponse({
        response: response as RegistrationResponseJSON,
        expectedChallenge: challenge,
        expectedOrigin: this.origin,
        expectedRPID: this.site,
      })
    );
    if (!registrationInfo) throw new ApiError(400, 'passkey-failed');
    const { id, publicKey, counter, transports = [] } = registrationInfo.credential;
    if (this.store.passkey(id)) throw new ApiError(400, 'passkey-failed');
    return { data, passkey: { id, public_key: new Uint8Array(publicKey), counter, transports } };
  }

  async askToSignIn(): Promise<PasskeyQuestion> {
    const options = await generateAuthenticationOptions({
      rpID: this.site,
      userVerification: 'required',
    });
    return { ceremony: this.signIns.start({ challenge: options.challenge }), options };
  }

  /** The id of the person whose passkey it was. */
  async signIn({ ceremony, response }: PasskeyAnswer): Promise<string> {
    const { challenge } = this.signIns.finish(ceremony);
    const { id } = response as Partial<AuthenticationResponseJSON>;
    const passkey = typeof id === 'string' ? this.store.passkey(id) : undefined;
    if (!passkey) throw new ApiError(400, 'passkey-failed');

    const { verified, authenticationInfo } = await orFail(
      verifyAuthenticationResponse({
        response: response as AuthenticationResponseJSON,
        expectedChallenge: challenge,
        expectedOrigin: this.origin,
        expectedRPID: this.site,
        credential: toCredential(passkey),
      })
    );
    if (!verified) throw new ApiError(400, 'passkey-failed');
    this.store.passkeyUsed(passkey.id, authenticationInfo.newCounter);
    return passkey.person_id;
  }
}

function toCredential({ id, public_key, counter, transports }: PasskeyRecord) {
  return { id, publicKey: public_key, counter, transports: JSON.parse(transports) as string[] };
}

/** SimpleWebAuthn throws at anything wrong with an answer. */
async function orFail<R>(verification: Promise<R>): Promise<R> {
  try {
    return await verification;
  } catch (cause) {
    throw Object.assign(new ApiError(400, 'passkey-failed'), { cause });
  }
}
