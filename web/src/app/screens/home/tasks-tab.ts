import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { addMonths, currentTasks, occurrencesIn } from '@home-keeper/shared/schedule';
import { TranslateModule } from '@ngx-translate/core';
import { Problem } from '../../components/problem';
import { TaskForm } from '../../components/task-form';
import { TaskRow } from '../../components/task-row';
import { keepFocus } from '../../services/keep-focus';
import { MonthPipe } from '../../services/months';
import { TasksService } from '../../services/tasks.service';

/** What to do now, or in each of the next 12 months. */
@Component({
  selector: 'app-tasks-tab',
  imports: [MonthPipe, NgTemplateOutlet, Problem, TaskForm, TaskRow, TranslateModule],
  templateUrl: './tasks-tab.html',
})
export class TasksTab {
  private readonly injector = inject(Injector);
  readonly service = inject(TasksService);
  readonly show = input.required<'now' | 'year'>();
  readonly adding = signal(false);
  private readonly addButton = viewChild<ElementRef<HTMLElement>>('addButton');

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

  constructor() {
    keepFocus(this.service.action.busy);
  }

  stopAdding(): void {
    this.adding.set(false);
    afterNextRender(() => this.addButton()?.nativeElement.focus(), { injector: this.injector });
  }
}
