import { Component, computed, inject, input, signal } from '@angular/core';
import type { Occurrence } from '@home-keeper/shared/schedule';
import { compareMonths } from '@home-keeper/shared/schedule';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { MonthPipe } from '../services/months';
import { TasksService } from '../services/tasks.service';
import { TaskForm } from './task-form';

/** One time to do a task: tick it off, or unfold it to read more and change it. */
@Component({
  selector: 'app-task-row',
  imports: [MonthPipe, TaskForm, TranslateModule],
  templateUrl: './task-row.html',
  styleUrl: './task-row.scss',
})
export class TaskRow {
  private readonly translate = inject(TranslateService);
  readonly service = inject(TasksService);
  readonly occurrence = input.required<Occurrence>();
  readonly showMonth = input(false);
  readonly editing = signal(false);

  /** The time before this one. */
  readonly lastDone = computed(() => {
    const now = this.occurrence();
    return this.service
      .tasks()
      ?.completions.filter((c) => c.task === now.task.id && c.status === 'done' && compareMonths(c, now) < 0)
      .at(-1);
  });

  toggle(event: Event): void {
    const box = event.target as HTMLInputElement;
    if (box.checked) this.service.complete(this.occurrence(), 'done');
    else this.service.undo(this.occurrence());
    // Only ticked once the server has it. Not disabled meanwhile, as that would lose focus
    box.checked = this.occurrence().completion?.status === 'done';
  }

  delete(): void {
    const { task } = this.occurrence();
    if (window.confirm(this.translate.instant('TASKS.CONFIRM_DELETE', task))) this.service.delete(task);
  }
}
