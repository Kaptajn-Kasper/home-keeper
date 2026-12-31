import { Component, computed, inject, input, signal } from '@angular/core';
import { addMonths, currentTasks, occurrencesIn } from '@home-keeper/shared/schedule';
import { TranslateModule } from '@ngx-translate/core';
import { Problem } from '../../components/problem';
import { TaskForm } from '../../components/task-form';
import { TaskRow } from '../../components/task-row';
import { MonthPipe } from '../../services/months';
import { TasksService } from '../../services/tasks.service';

/** What to do now, or in each of the next 12 months. */
@Component({
  selector: 'app-tasks-tab',
  imports: [MonthPipe, Problem, TaskForm, TaskRow, TranslateModule],
  templateUrl: './tasks-tab.html',
})
export class TasksTab {
  readonly service = inject(TasksService);
  readonly show = input.required<'now' | 'year'>();
  readonly adding = signal(false);

  readonly current = computed(() => {
    const tasks = this.service.tasks();
    return tasks && { month: tasks.now.month, ...currentTasks(tasks) };
  });
  readonly year = computed(() => {
    const tasks = this.service.tasks();
    if (!tasks) return [];
    return Array.from({ length: 12 }, (_, i) => {
      const when = addMonths(tasks.now, i);
      return { when, occurrences: occurrencesIn(tasks, when) };
    });
  });
  readonly hidden = computed(() => this.service.tasks()?.tasks.filter((t) => t.hidden) ?? []);
}
