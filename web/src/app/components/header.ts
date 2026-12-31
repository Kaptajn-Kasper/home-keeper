import { Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Action } from '../services/action';
import { LanguageService } from '../services/language.service';
import { SessionService } from '../services/session.service';

@Component({
  selector: 'app-header',
  imports: [TranslateModule],
  template: `
    <div class="top-row">
      <img src="assets/brand/icon-primary-dark.svg" alt="Kaptajn Kasper" class="logo" />
      <div class="buttons">
        @if (session.screen() === 'home') {
          <button type="button" class="sticker sticker--small" (click)="session.accountOpen.set(true)">
            {{ session.me()?.name }}
          </button>
        }
        <button
          type="button"
          class="sticker sticker--small"
          (click)="action.run(toggleLanguage)"
          [attr.aria-label]="'LANGUAGE.SWITCH_LABEL' | translate"
        >
          {{ language.current() === 'da' ? 'DA' : 'EN' }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .logo { display: block; width: 40px; height: 40px; }
    .buttons { display: flex; gap: 10px; min-width: 0; }
  `,
})
export class Header {
  readonly session = inject(SessionService);
  readonly language = inject(LanguageService);
  readonly action = new Action();
  readonly toggleLanguage = () => this.session.toggleLanguage();
}
