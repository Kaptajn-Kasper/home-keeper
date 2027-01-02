import { Component, input, linkedSignal } from '@angular/core';
import type { HomeDetails, HomeType } from '@home-keeper/shared';
import { TranslateModule } from '@ngx-translate/core';

/** Name and type of a home. Read `value()` when the form is sent. */
@Component({
  selector: 'app-home-fields',
  imports: [TranslateModule],
  template: `
    <label class="field">
      {{ 'HOME.NAME' | translate }}
      <input
        required maxlength="60" autocomplete="off"
        [placeholder]="'HOME.NAME_EXAMPLE' | translate"
        [value]="name()" (input)="name.set($any($event.target).value)"
      />
    </label>
    <div class="types" role="group" [attr.aria-label]="'HOME.TYPE' | translate">
      @for (t of types; track t) {
        <button
          type="button" class="button" [class.button--on]="type() === t"
          [attr.aria-pressed]="type() === t" (click)="type.set(t)"
        >
          {{ 'HOME.TYPE_' + t | translate }}
        </button>
      }
    </div>
  `,
  styles: `
    .types { display: flex; flex-wrap: wrap; gap: var(--kk-space-2); margin-top: var(--kk-space-4); }
  `,
})
export class HomeFields {
  readonly home = input<HomeDetails>({ name: '', type: 'house' });
  readonly types: HomeType[] = ['house', 'apartment'];
  readonly name = linkedSignal(() => this.home().name);
  readonly type = linkedSignal(() => this.home().type);

  value(): HomeDetails {
    return { name: this.name(), type: this.type() };
  }
}
