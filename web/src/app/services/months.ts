import { Pipe, PipeTransform, inject } from '@angular/core';
import type { YearMonth } from '@home-keeper/shared';
import { LanguageService } from './language.service';

/** Name of a month, like "april", "apr" or "april 2027". Names follow the language. */
@Pipe({ name: 'month', pure: false })
export class MonthPipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(month: number | YearMonth, style: 'long' | 'short' = 'long'): string {
    const when = typeof month === 'number' ? { year: 2000, month } : month;
    const options: Intl.DateTimeFormatOptions = {
      month: style, ...(typeof month !== 'number' && { year: 'numeric' }),
    };
    const date = new Date(when.year, when.month - 1, 1);
    return date.toLocaleDateString(this.language.current(), options).replace('.', '');
  }
}
