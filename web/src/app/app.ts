import { Component, effect, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from './components/header';
import { AccountScreen } from './screens/account/account-screen';
import { CodesScreen } from './screens/codes/codes-screen';
import { HomeScreen } from './screens/home/home-screen';
import { InvitationScreen } from './screens/invitation/invitation-screen';
import { WelcomeScreen } from './screens/welcome/welcome-screen';
import { SessionService } from './services/session.service';

@Component({
  selector: 'app-root',
  imports: [AccountScreen, CodesScreen, Header, HomeScreen, InvitationScreen, TranslateModule, WelcomeScreen],
  templateUrl: './app.html',
})
export class App {
  readonly session = inject(SessionService);

  constructor() {
    void this.session.load();
    effect(() => {
      this.session.screen();
      window.scrollTo(0, 0);
    });
  }
}
