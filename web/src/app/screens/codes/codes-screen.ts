import { Component, inject, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { SessionService } from '../../services/session.service';
import { ShareService } from '../../services/share.service';

/** Shows new recovery codes. The server only has their hashes, so this is the only time. */
@Component({
  selector: 'app-codes-screen',
  imports: [Header, TranslateModule],
  template: `
    <main class="screen column">
      <app-header />
      <h1 class="title">{{ 'CODES.TITLE' | translate }}</h1>
      <p>{{ 'CODES.EXPLANATION' | translate }}</p>
      <ul class="card">
        @for (code of session.recoveryCodes(); track code) { <li>{{ code }}</li> }
      </ul>
      <button type="button" class="sticker sticker--secondary" (click)="copy()">
        {{ (copied() ? 'APP.COPIED' : 'CODES.COPY') | translate }}
      </button>
      <button type="button" class="sticker sticker--cta" (click)="session.recoveryCodes.set([])">
        {{ 'CODES.SAVED' | translate }}
      </button>
    </main>
  `,
  styles: `
    ul { list-style: none; font-family: ui-monospace, monospace; font-size: 18px; font-weight: 700; line-height: 1.9; }
  `,
})
export class CodesScreen {
  readonly session = inject(SessionService);
  private readonly share = inject(ShareService);
  readonly copied = signal(false);

  async copy(): Promise<void> {
    this.copied.set(await this.share.copy(this.session.recoveryCodes().join('\n')));
  }
}
