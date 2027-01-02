import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { addMonths, currentTasks, occurrencesIn } from '@home-keeper/shared/schedule';
import { TranslateModule } from '@ngx-translate/core';
import { Problem } from '../../components/problem';
import { TaskForm } from '../../components/task-form';
import { TaskRow } from '../../components/task-row';
import { keepFocus } from '../../services/keep-focus';
import { MonthPipe } from '../../services/months';
import { TasksService } from '../../services/tasks.service';

/** With more late tasks than this, they are folded. */
const FEW = 3;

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
  private readonly late = viewChild<ElementRef<HTMLDetailsElement>>('late');

  readonly current = computed(() => {
    const tasks = this.service.tasks();
    return tasks && { month: tasks.now.month, ...currentTasks(tasks) };
  });
  /** What is left next month, as some may have been done early. */
  readonly next = computed(() => {
    const tasks = this.service.tasks()!;
    const when = addMonths(tasks.now, 1);
    return { month: when.month, n: occurrencesIn(tasks, when).filter((o) => !o.completion).length };
  });
  readonly anySkipped = computed(() => this.current()?.completed.some((o) => o.completion?.status === 'skipped'));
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
    // Only when it appears. After that it is up to the person, however many are ticked off
    effect(() => {
      const late = this.late()?.nativeElement;
      if (late) late.open = untracked(() => this.current()!.late.length) <= FEW;
    });
  }

  stopAdding(): void {
    this.adding.set(false);
    afterNextRender(() => this.addButton()?.nativeElement.focus(), { injector: this.injector });
  }
}
