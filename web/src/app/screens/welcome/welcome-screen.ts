import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { Problem } from '../../components/problem';
import { Action } from '../../services/action';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-welcome-screen',
  imports: [Header, Problem, TranslateModule],
  templateUrl: './welcome-screen.html',
})
export class WelcomeScreen {
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);
  readonly action = new Action();
  readonly recovering = signal(false);
  private readonly code = viewChild<ElementRef<HTMLElement>>('code');
  /** Trying again may never help, for instance on a new device. A code does. */
  readonly passkeyProblem = computed(() => {
    const problem = this.action.problem();
    return problem === 'passkey-cancelled' || problem === 'passkey-failed' ? problem : null;
  });

  signIn(): void {
    void this.action.run(() => this.session.signIn());
  }

  startRecovery(): void {
    this.action.problem.set(null);
    this.recovering.set(true);
    afterNextRender(() => this.code()?.nativeElement.focus(), { injector: this.injector });
  }

  recover(event: Event, code: string): void {
    event.preventDefault();
    void this.action.run(() => this.session.recover(code));
  }
}
