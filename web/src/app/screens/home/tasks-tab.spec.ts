import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Completion, Task, Tasks, YearMonth } from '@home-keeper/shared';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import da from '../../../assets/i18n/da.json';
import en from '../../../assets/i18n/en.json';
import { LanguageService } from '../../services/language.service';
import { SessionService } from '../../services/session.service';
import { TasksTab } from './tasks-tab';

const APRIL: YearMonth = { year: 2027, month: 4 };
const MARCH: YearMonth = { year: 2027, month: 3 };

const task = (id: string, ...months: number[]): Task => ({
  id, title: id, description: '', months, builtIn: true, hidden: false, from: { year: 2026, month: 1 },
});
const completed = (id: string, when: YearMonth, status: Completion['status'] = 'done'): Completion => ({
  task: id, ...when, status, on: APRIL, by: 'Bo',
});

describe('TasksTab, now', () => {
  async function show(tasks: Tasks, language: 'da' | 'en' = 'da') {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [TasksTab],
      providers: [provideTranslateService(), provideHttpClient(), provideHttpClientTesting()],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('da', da);
    translate.setTranslation('en', en);
    if (language === 'en') TestBed.inject(LanguageService).toggle();
    TestBed.inject(SessionService).me.set({
      id: 'a', name: 'Anna', language, recoveryCodesLeft: 8,
      homes: [{ id: 'h', name: 'Skovvej 1', type: 'house', role: 'owner' }],
    });
    const fixture = TestBed.createComponent(TasksTab);
    fixture.componentRef.setInput('show', 'now');
    const server = TestBed.inject(HttpTestingController);
    const answer = async (next: Tasks) => {
      fixture.detectChanges();
      server.expectOne('/api/homes/h/tasks').flush(next);
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };
    await answer(tasks);
    return {
      /** What the server says when the app is looked at again. */
      change: (next: Tasks) => {
        document.dispatchEvent(new Event('visibilitychange'));
        return answer(next);
      },
      text: () => fixture.nativeElement.textContent.replace(/\s+/g, ' ') as string,
      headings: () =>
        [...fixture.nativeElement.querySelectorAll('h2')].map((h) => (h as HTMLElement).textContent!.trim()),
      late: () => [...fixture.nativeElement.querySelectorAll('details')]
        .find((d) => (d as HTMLElement).querySelector('h2')) as HTMLDetailsElement,
    };
  }

  const late = (n: number): Tasks => ({
    now: APRIL,
    tasks: [task('tag', 4), ...Array.from({ length: n }, (_, i) => task(`sen-${i}`, 3))],
    completions: [],
  });

  it('puts this month first, and then what is late and what is done', async () => {
    const { headings, change } = await show({ ...late(1), completions: [completed('tag', APRIL)] });
    expect(headings()).toEqual(['I april', 'Mangler stadig (1)', 'Klaret']);
    await change({ ...late(2), completions: [completed('sen-0', MARCH, 'skipped')] });
    expect(headings()).toEqual(['I april', 'Mangler stadig (1)', 'Klaret eller sprunget over']);
  });

  it('unfolds up to three late tasks', async () => {
    expect((await show(late(3))).late().open).toBe(true);
  });

  it('folds more, and leaves the fold alone after that', async () => {
    const tab = await show(late(5));
    expect(tab.late().open).toBe(false);
    tab.late().open = true;
    await tab.change(late(4));
    expect(tab.late().open).toBe(true);
    await tab.change(late(3));
    await tab.change(late(4)); // One was undone
    expect(tab.late().open).toBe(true);

    tab.late().open = false;
    await tab.change(late(2));
    expect(tab.late().open).toBe(false);
  });

  it('tells about next month when there is nothing more to do', async () => {
    const may = (n: number): Tasks => ({
      now: APRIL, tasks: Array.from({ length: n }, (_, i) => task(`maj-${i}`, 5)), completions: [],
    });
    const { text, change } = await show(may(3));
    expect(text()).toContain('Der er ikke mere at gøre i april. I maj er der 3 opgaver.');
    await change(may(1));
    expect(text()).toContain('I maj er der 1 opgave.');
    await change(may(0));
    expect(text()).toContain('Der er heller ikke noget at gøre i maj.');
    await change({ ...may(2), completions: [completed('maj-0', { year: 2027, month: 5 })] }); // Done early
    expect(text()).toContain('I maj er der 1 opgave.');
  });

  it('tells about January in December', async () => {
    const { text } = await show({
      now: { year: 2027, month: 12 },
      tasks: [task('a', 1), task('b', 1)],
      completions: [completed('a', { year: 2027, month: 1 })], // Not the coming one
    }, 'en');
    expect(text()).toContain('There is nothing more to do in December. There are 2 tasks in January.');
  });
});
