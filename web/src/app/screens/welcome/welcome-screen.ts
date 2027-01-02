import { Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { Recovery } from '../../components/recovery';
import { Action } from '../../services/action';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-welcome-screen',
  imports: [Header, Recovery, TranslateModule],
  templateUrl: './welcome-screen.html',
})
export class WelcomeScreen {
  private readonly session = inject(SessionService);
  readonly action = new Action();

  signIn(): void {
    void this.action.run(() => this.session.signIn());
  }
}
