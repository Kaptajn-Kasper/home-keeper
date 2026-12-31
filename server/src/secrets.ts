import { createHash, randomBytes, randomInt } from 'node:crypto';

/** For sessions and links: impossible to guess, so a plain hash is enough to store it safely. */
export function newSecret(): string {
  return randomBytes(32).toString('base64url');
}

export function hash(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

// Without letters that look like others: no I, L, O or U
const CODE_LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Like K3ZT-9QXA-04NB-YD7M: 80 random bits, in a form people can write down. */
export function newRecoveryCode(): string {
  const letters = Array.from({ length: 16 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]);
  return letters.join('').replace(/.{4}(?=.)/g, '$&-');
}

/** Forgives small letters, spaces, missing dashes and letters mistaken for digits. */
export function hashRecoveryCode(typed: string): string {
  const letters = typed.toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
  return hash(letters.replace(/[^0-9A-Z]/g, ''));
}
