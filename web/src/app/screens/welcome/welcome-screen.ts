import { Component, inject, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { Problem } from '../../components/problem';
import { Action } from '../../services/action';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-welcome-screen',
  imports: [Header, Problem, TranslateModule],
  templateUrl: './welcome-screen.html',
  styleUrl: './welcome-screen.scss',
})
export class WelcomeScreen {
  private readonly session = inject(SessionService);
  readonly action = new Action();
  readonly recovering = signal(false);

  signIn(): void {
    void this.action.run(() => this.session.signIn());
  }

  recover(event: Event, code: string): void {
    event.preventDefault();
    void this.action.run(() => this.session.recover(code));
  }
}
