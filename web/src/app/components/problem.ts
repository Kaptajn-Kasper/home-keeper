import { Component, input } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import type { Problem as ProblemCode } from '../services/api.service';

/** Tells what went wrong, also to screen readers. */
@Component({
  selector: 'app-problem',
  imports: [TranslateModule],
  template: `
    <div role="alert">
      @if (code(); as code) {
        <p class="problem">{{ 'ERROR.' + code | translate }}</p>
      }
    </div>
  `,
})
export class Problem {
  readonly code = input.required<ProblemCode | null>();
}
