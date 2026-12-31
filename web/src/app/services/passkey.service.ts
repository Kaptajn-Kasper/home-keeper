import { Injectable, inject } from '@angular/core';
import type { PasskeyAnswer, PasskeyQuestion } from '@home-keeper/shared';
import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { ApiService, Failure } from './api.service';

/** Asks the server for a question, the person for a finger or face, and sends the answer back. */
@Injectable({ providedIn: 'root' })
export class PasskeyService {
  private readonly api = inject(ApiService);

  create<T>(path: string, body?: object): Promise<T> {
    return this.ceremony(path, body, (options) =>
      startRegistration({ optionsJSON: options as PublicKeyCredentialCreationOptionsJSON })
    );
  }

  use<T>(path: string): Promise<T> {
    return this.ceremony(path, undefined, (options) =>
      startAuthentication({ optionsJSON: options as PublicKeyCredentialRequestOptionsJSON })
    );
  }

  private async ceremony<T>(
    path: string,
    body: object | undefined,
    ask: (options: object) => Promise<object>
  ): Promise<T> {
    const { ceremony, options } = await this.api.send<PasskeyQuestion>('POST', `${path}/options`, body);
    let response: object;
    try {
      response = await ask(options);
    } catch (e) {
      const exists = e instanceof Error && e.name === 'InvalidStateError';
      throw new Failure(exists ? 'passkey-exists' : 'passkey-cancelled');
    }
    return this.api.send<T>('POST', path, { ceremony, response } satisfies PasskeyAnswer);
  }
}
