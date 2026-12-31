import { Component, inject, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { SessionService } from '../../services/session.service';
import { PeopleTab } from './people-tab';
import { TasksTab } from './tasks-tab';

type Tab = 'now' | 'year' | 'people';

@Component({
  selector: 'app-home-screen',
  imports: [Header, PeopleTab, TasksTab, TranslateModule],
  templateUrl: './home-screen.html',
})
export class HomeScreen {
  readonly session = inject(SessionService);
  readonly tabs: Tab[] = ['now', 'year', 'people'];
  readonly tab = signal<Tab>('now');
}
