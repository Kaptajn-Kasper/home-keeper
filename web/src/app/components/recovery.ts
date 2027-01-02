import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Action } from '../services/action';
import { SessionService } from '../services/session.service';
import { Problem } from './problem';

/** What to do when signing in doesn't work. Trying again may never help, for instance on a new device. A code does. */
@Component({
  selector: 'app-recovery',
  imports: [Problem, TranslateModule],
  template: `
    <app-problem [code]="passkeyProblem() ? null : signIn().problem()" />
    <div role="alert">
      @if (passkeyProblem(); as problem) {
        <div class="notice">
          <p>{{ (problem === 'passkey-cancelled' ? 'WELCOME.NO_PASSKEY' : 'ERROR.' + problem) | translate }}</p>
          @if (!recovering()) {
            <button type="button" class="button" (click)="start()">{{ 'WELCOME.RECOVER' | translate }}</button>
          }
        </div>
      }
    </div>
    <ng-content />

    @if (recovering()) {
      <form class="panel" (submit)="recover($event, code.value)">
        <label class="field">
          {{ 'WELCOME.CODE' | translate }}
          <input #code required maxlength="100" autocomplete="off" autocapitalize="characters" spellcheck="false" />
        </label>
        <button type="submit" class="button" [disabled]="signIn().busy()">{{ 'WELCOME.USE_CODE' | translate }}</button>
      </form>
    } @else if (!passkeyProblem()) {
      <button type="button" class="link" (click)="start()">{{ 'WELCOME.LOST' | translate }}</button>
    }
  `,
  styles: `
    :host { display: contents; }
    .link { align-self: flex-start; }
  `,
})
export class Recovery {
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);
  /** The attempt to sign in with a passkey. */
  readonly signIn = input.required<Action>();
  readonly recovering = signal(false);
  private readonly code = viewChild<ElementRef<HTMLElement>>('code');
  readonly passkeyProblem = computed(() => {
    const problem = this.signIn().problem();
    return problem === 'passkey-cancelled' || problem === 'passkey-failed' ? problem : null;
  });

  start(): void {
    this.signIn().problem.set(null);
    this.recovering.set(true);
    afterNextRender(() => this.code()?.nativeElement.focus(), { injector: this.injector });
  }

  recover(event: Event, code: string): void {
    event.preventDefault();
    void this.signIn().run(() => this.session.recover(code));
  }
}
