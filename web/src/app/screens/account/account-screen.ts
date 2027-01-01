import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import type { Me, Passkey, RecoveryCodes } from '@home-keeper/shared';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { Problem } from '../../components/problem';
import { Action } from '../../services/action';
import { ApiService } from '../../services/api.service';
import { PasskeyService } from '../../services/passkey.service';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-account-screen',
  imports: [DatePipe, Header, Problem, TranslateModule],
  templateUrl: './account-screen.html',
})
export class AccountScreen {
  private readonly api = inject(ApiService);
  private readonly passkeyService = inject(PasskeyService);
  private readonly translate = inject(TranslateService);
  readonly session = inject(SessionService);

  readonly action = new Action();
  readonly passkeys = signal<Passkey[]>([]);
  readonly othersSignedOut = signal(false);

  constructor() {
    void this.action.run(async () => this.passkeys.set(await this.api.send<Passkey[]>('GET', '/me/passkeys')));
  }

  rename(event: Event, name: string): void {
    event.preventDefault();
    void this.action.run(async () => this.session.me.set(await this.api.send<Me>('PATCH', '/me', { name })));
  }

  addPasskey(): void {
    void this.action.run(async () => {
      this.passkeys.set(await this.passkeyService.create<Passkey[]>('/me/passkeys'));
      this.session.recovered.set(false);
    });
  }

  removePasskey(passkey: Passkey): void {
    if (!this.confirm('ACCOUNT.CONFIRM_REMOVE_PASSKEY')) return;
    void this.action.run(async () =>
      this.passkeys.set(await this.api.send<Passkey[]>('DELETE', `/me/passkeys/${passkey.id}`))
    );
  }

  newCodes(): void {
    if (!this.confirm('ACCOUNT.CONFIRM_NEW_CODES')) return;
    void this.action.run(async () => {
      const { recoveryCodes } = await this.api.send<RecoveryCodes>('POST', '/me/recovery-codes');
      this.session.recoveryCodes.set(recoveryCodes);
      await this.session.refresh();
    });
  }

  signOut(): void {
    void this.action.run(() => this.session.signOut());
  }

  signOutOthers(): void {
    void this.action.run(async () => {
      await this.api.send('POST', '/auth/sign-out-others');
      this.othersSignedOut.set(true);
    });
  }

  delete(): void {
    if (!this.confirm('ACCOUNT.CONFIRM_DELETE')) return;
    void this.action.run(async () => {
      await this.api.send('DELETE', '/me');
      this.session.forget();
    });
  }

  private confirm(question: string): boolean {
    return window.confirm(this.translate.instant(question));
  }
}
