import { Component, inject, signal, viewChild } from '@angular/core';
import type { Invitation } from '@home-keeper/shared';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { HomeFields } from '../../components/home-fields';
import { Problem } from '../../components/problem';
import { Action } from '../../services/action';
import { ApiService } from '../../services/api.service';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-invitation-screen',
  imports: [Header, HomeFields, Problem, TranslateModule],
  templateUrl: './invitation-screen.html',
})
export class InvitationScreen {
  private readonly api = inject(ApiService);
  readonly session = inject(SessionService);
  readonly look = new Action();
  readonly action = new Action();
  readonly invitation = signal<Invitation | null>(null);
  private readonly homeFields = viewChild(HomeFields);

  constructor() {
    void this.look.run(async () => {
      const body = { invitation: this.session.invitation() };
      this.invitation.set(await this.api.send<Invitation>('POST', '/invitations/look', body));
    });
  }

  /** The invitation stays open, ready to accept once signed in. */
  signIn(): void {
    void this.action.run(() => this.session.signIn());
  }

  accept(event: Event, name?: string): void {
    event.preventDefault();
    const home = this.homeFields()?.value();
    void this.action.run(() =>
      name === undefined ? this.session.acceptInvitation(home) : this.session.signUp(name, home)
    );
  }
}
