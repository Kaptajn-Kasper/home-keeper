import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import type { Task } from '@home-keeper/shared';
import { TranslateModule } from '@ngx-translate/core';
import { MonthPipe } from '../services/months';
import { TasksService } from '../services/tasks.service';

/** Adds an own task, or changes the one given. */
@Component({
  selector: 'app-task-form',
  imports: [MonthPipe, TranslateModule],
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
              type="button" class="sticker sticker--small" [class.sticker--on]="months().includes(month)"
              [attr.aria-label]="month | month" [attr.aria-pressed]="months().includes(month)"
              (click)="toggle(month)"
            >
              {{ month | month: 'short' }}
            </button>
          }
        </div>
      </div>
      <p class="hint">{{ 'TASKS.MONTHS_HINT' | translate }}</p>
      <div class="buttons">
        <button type="submit" class="sticker" [disabled]="!canSave()">{{ 'APP.SAVE' | translate }}</button>
        <button type="button" class="sticker sticker--dashed" (click)="closed.emit()">
          {{ 'TASKS.CANCEL' | translate }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .months { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0 10px; }
    .months .sticker { min-width: 0; padding: 0; }
    .hint { margin-top: 12px; }
  `,
})
export class TaskForm {
  private readonly service = inject(TasksService);
  readonly task = input<Task>();
  readonly closed = output();

  readonly allMonths = Array.from({ length: 12 }, (_, i) => i + 1);
  readonly months = linkedSignal(() => this.task()?.months ?? []);
  readonly canSave = computed(() => this.months().length > 0 && !this.service.action.busy());

  toggle(month: number): void {
    this.months.update((all) => (all.includes(month) ? all.filter((m) => m !== month) : [...all, month]));
  }

  async save(event: Event, title: string, description: string): Promise<void> {
    event.preventDefault();
    if (await this.service.save({ title, description, months: this.months() }, this.task())) this.closed.emit();
  }
}
