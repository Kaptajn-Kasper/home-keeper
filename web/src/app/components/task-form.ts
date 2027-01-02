import { Component, ElementRef, afterNextRender, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import type { Task } from '@home-keeper/shared';
import { TranslateModule } from '@ngx-translate/core';
import { Problem } from './problem';
import { MonthPipe } from '../services/months';
import { TasksService } from '../services/tasks.service';

/** Adds an own task, or changes the one given. */
@Component({
  selector: 'app-task-form',
  imports: [MonthPipe, Problem, TranslateModule],
  template: `
    <form (submit)="save($event, title.value, description.value)">
      <label class="field">
        {{ 'TASKS.TITLE' | translate }}
        <input #title required maxlength="100" autocomplete="off" [value]="task()?.title ?? ''" />
      </label>
      <label class="field">
        {{ 'TASKS.DESCRIPTION' | translate }}
        <textarea #description maxlength="1000" rows="3" [value]="task()?.description ?? ''"></textarea>
      </label>
      <div class="field" role="group" [attr.aria-label]="'TASKS.MONTHS' | translate">
        {{ 'TASKS.MONTHS' | translate }}
        <div class="months">
          @for (month of allMonths; track month) {
            <button
              type="button" class="button" [class.button--on]="months().includes(month)"
              [attr.aria-label]="month | month" [attr.aria-pressed]="months().includes(month)"
              (click)="toggle(month)"
            >
              {{ month | month: 'short' }}
            </button>
          }
        </div>
      </div>
      <p class="hint">{{ 'TASKS.MONTHS_HINT' | translate }}</p>
      <app-problem [code]="monthMissing() ? 'month-missing' : null" />
      <div class="buttons">
        <button type="submit" class="button button--primary" [disabled]="service.action.busy()">{{ 'APP.SAVE' | translate }}</button>
        <button type="button" class="button" (click)="closed.emit()">
          {{ 'TASKS.CANCEL' | translate }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .months { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--kk-space-2); margin-top: var(--kk-space-2); }
    .months .button { min-width: 0; padding: 0; }
    .hint, app-problem { display: block; margin: var(--kk-space-2) 0 var(--kk-space-4); }
  `,
})
export class TaskForm {
  readonly service = inject(TasksService);
  readonly task = input<Task>();
  readonly closed = output();
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  readonly allMonths = Array.from({ length: 12 }, (_, i) => i + 1);
  readonly months = linkedSignal(() => this.task()?.months ?? []);
  private readonly tried = signal(false);
  readonly monthMissing = computed(() => this.tried() && this.months().length === 0);

  constructor() {
    // The button that opened the form is gone
    afterNextRender(() => this.title().nativeElement.focus());
  }

  toggle(month: number): void {
    this.months.update((all) => (all.includes(month) ? all.filter((m) => m !== month) : [...all, month]));
  }

  async save(event: Event, title: string, description: string): Promise<void> {
    event.preventDefault();
    this.tried.set(true);
    if (this.monthMissing()) return;
    if (await this.service.save({ title, description, months: this.months() }, this.task())) this.closed.emit();
  }
}
