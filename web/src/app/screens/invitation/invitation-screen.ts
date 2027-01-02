import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import type { HomeDetails, HomeFile, Invitation } from '@home-keeper/shared';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { HomeFields } from '../../components/home-fields';
import { Problem } from '../../components/problem';
import { Recovery } from '../../components/recovery';
import { Action } from '../../services/action';
import { ApiService, Failure } from '../../services/api.service';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-invitation-screen',
  imports: [Header, HomeFields, NgTemplateOutlet, Problem, Recovery, TranslateModule],
  templateUrl: './invitation-screen.html',
})
export class InvitationScreen {
  private readonly api = inject(ApiService);
  readonly session = inject(SessionService);
  readonly look = new Action();
  readonly action = new Action();
  readonly signingIn = new Action();
  readonly triedToSignIn = signal(false);
  readonly invitation = signal<Invitation | null>(null);
  /** A home exported earlier, to go on with instead of starting from scratch. */
  readonly file = signal<HomeFile | null>(null);
  readonly fileInvalid = computed(() => this.action.problem() === 'file-invalid');
  readonly emptyHome: HomeDetails = { name: '', type: 'house' };
  private readonly homeFields = viewChild(HomeFields);

  constructor() {
    void this.look.run(async () => {
      const body = { invitation: this.session.invitation() };
      this.invitation.set(await this.api.send<Invitation>('POST', '/invitations/look', body));
    });
  }

  /** The invitation stays open, ready to accept once signed in. */
  signIn(): void {
    void this.signingIn.run(async () => {
      try {
        await this.session.signIn();
      } finally {
        this.triedToSignIn.set(true);
      }
    });
  }

  openFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    void this.action.run(async () => {
      this.file.set(null);
      if (file) this.file.set(await readHomeFile(file));
    });
  }

  accept(event: Event, name?: string): void {
    event.preventDefault();
    const fields = this.homeFields()?.value();
    const home = fields && { ...fields, contents: this.file()?.contents };
    void this.action.run(() =>
      name === undefined ? this.session.acceptInvitation(home) : this.session.signUp(name, home)
    );
  }
}

/** Only a first look, to explain a wrong file. The server checks all of it. */
async function readHomeFile(file: File): Promise<HomeFile> {
  try {
    const content = JSON.parse(await file.text()) as Partial<HomeFile> | null;
    if (content?.format === 'home-keeper' && content.version === 1 && content.home && content.contents) {
      return content as HomeFile;
    }
  } catch {
    // Not JSON
  }
  throw new Failure('file-invalid');
}
