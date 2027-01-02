import { Component, Injector, afterNextRender, effect, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from './components/header';
import { AccountScreen } from './screens/account/account-screen';
import { CodesScreen } from './screens/codes/codes-screen';
import { HomeScreen } from './screens/home/home-screen';
import { InvitationScreen } from './screens/invitation/invitation-screen';
import { WelcomeScreen } from './screens/welcome/welcome-screen';
import { backButton } from './services/back-button';
import { SessionService, type ScreenState } from './services/session.service';

@Component({
  selector: 'app-root',
  imports: [AccountScreen, CodesScreen, Header, HomeScreen, InvitationScreen, TranslateModule, WelcomeScreen],
  templateUrl: './app.html',
})
export class App {
  private readonly injector = inject(Injector);
  readonly session = inject(SessionService);

  constructor() {
    void this.session.load();
    backButton(this.session.canGoBack, () => this.session.goBack());
    let before: ScreenState = 'loading';
    effect(() => {
      const screen = this.session.screen();
      window.scrollTo(0, 0);
      if (before !== 'loading') afterNextRender(focusTitle, { injector: this.injector });
      before = screen;
    });
  }
}

/** The button that led to a new screen is gone, and the keyboard would start from the top. */
function focusTitle(): void {
  const title = document.querySelector<HTMLElement>('.title');
  if (!title || document.activeElement !== document.body) return;
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}
