import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import type { PasskeyAnswer, PasskeyQuestion } from '@home-keeper/shared';

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest();
const PRESENT_AND_VERIFIED = 0x05;
const HAS_CREDENTIAL = 0x40;

/** Stands in for a phone with a fingerprint reader: makes real passkeys and signatures. */
export class Authenticator {
  id = randomBytes(16);
  origin: string;
  counter = 0;
  private keys: { publicKey: KeyObject; privateKey: KeyObject };

  constructor(origin: string) {
    this.origin = origin;
    this.keys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  }

  create({ ceremony, options }: PasskeyQuestion): PasskeyAnswer {
    const { x, y } = this.keys.publicKey.export({ format: 'jwk' });
    const key = cbor(new Map<number, unknown>([
      [1, 2], [3, -7], [-1, 1], [-2, Buffer.from(x!, 'base64url')], [-3, Buffer.from(y!, 'base64url')],
    ]));
    const length = Buffer.from([0, this.id.length]);
    const authData = this.authData(HAS_CREDENTIAL, Buffer.concat([Buffer.alloc(16), length, this.id, key]));
    const attestation = cbor(new Map<string, unknown>([
      ['fmt', 'none'], ['attStmt', new Map()], ['authData', authData],
    ]));
    return this.answer(ceremony, {
      clientDataJSON: this.clientData('webauthn.create', options).toString('base64url'),
      attestationObject: attestation.toString('base64url'),
      transports: ['internal'],
    });
  }

  signIn({ ceremony, options }: PasskeyQuestion): PasskeyAnswer {
    const clientData = this.clientData('webauthn.get', options);
    const authData = this.authData(0);
    const signature = sign('sha256', Buffer.concat([authData, sha256(clientData)]), this.keys.privateKey);
    return this.answer(ceremony, {
      clientDataJSON: clientData.toString('base64url'),
      authenticatorData: authData.toString('base64url'),
      signature: signature.toString('base64url'),
    });
  }

  private answer(ceremony: string, response: object): PasskeyAnswer {
    const id = this.id.toString('base64url');
    return { ceremony, response: { id, rawId: id, type: 'public-key', clientExtensionResults: {}, response } };
  }

  private clientData(type: string, options: object): Buffer {
    const { challenge } = options as { challenge: string };
    return Buffer.from(JSON.stringify({ type, challenge, origin: this.origin, crossOrigin: false }));
  }

  private authData(flags: number, credential = Buffer.alloc(0)): Buffer {
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(this.counter);
    const site = sha256(new URL(this.origin).hostname);
    return Buffer.concat([site, Buffer.from([PRESENT_AND_VERIFIED | flags]), counter, credential]);
  }
}

/** The little of the CBOR format that passkeys need. */
function cbor(value: unknown): Buffer {
  const head = (type: number, n: number) =>
    n < 24 ? Buffer.from([(type << 5) | n])
    : n < 256 ? Buffer.from([(type << 5) | 24, n])
    : Buffer.from([(type << 5) | 25, n >> 8, n & 255]);
  if (typeof value === 'number') return value < 0 ? head(1, -1 - value) : head(0, value);
  if (typeof value === 'string') return Buffer.concat([head(3, Buffer.byteLength(value)), Buffer.from(value)]);
  if (value instanceof Uint8Array) return Buffer.concat([head(2, value.length), value]);
  if (value instanceof Map) {
    return Buffer.concat([head(5, value.size), ...[...value].flat().map(cbor)]);
  }
  throw new Error('Not supported');
}
