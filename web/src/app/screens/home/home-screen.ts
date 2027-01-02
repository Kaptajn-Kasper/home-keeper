import { Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { SessionService, type Tab } from '../../services/session.service';
import { PeopleTab } from './people-tab';
import { TasksTab } from './tasks-tab';

@Component({
  selector: 'app-home-screen',
  imports: [Header, PeopleTab, TasksTab, TranslateModule],
  templateUrl: './home-screen.html',
})
export class HomeScreen {
  readonly session = inject(SessionService);
  readonly tabs: Tab[] = ['now', 'year', 'people'];
}
