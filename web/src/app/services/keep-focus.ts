import { ElementRef, Signal, afterRenderEffect, effect, inject } from '@angular/core';

const ROW = 'app-task-row, li';

/**
 * Keeps the keyboard's place in a list while something in it is changed. Buttons are disabled
 * meanwhile, and a task that is ticked off may move or disappear, which would send focus back
 * to the top of the page. It goes to the same row instead, or else to the nearest one.
 */
export function keepFocus(busy: Signal<boolean>): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  let places: (() => HTMLElement | null)[] = [];

  effect(() => {
    if (!busy()) return;
    const focused = document.activeElement as HTMLElement | null;
    const row = focused?.closest(ROW);
    if (!focused || !row || !host.contains(row)) return;
    const rows = [...host.querySelectorAll(ROW)];
    const at = rows.indexOf(row);
    const control = focused.matches('.check') ? '.check' : 'summary, button';
    places = [
      () => focused,
      ...[row, ...rows.slice(at + 1), ...rows.slice(0, at).reverse()]
        .map((r) => () => r.querySelector<HTMLElement>(control)),
    ];
  });

  afterRenderEffect(() => {
    if (busy()) return;
    if (places.length === 0) return;
    const anywhere = host.querySelectorAll<HTMLElement>('summary, button');
    for (const control of [...places.map((place) => place()), ...anywhere]) {
      if (host.contains(document.activeElement)) break;
      control?.focus(); // Does nothing for what is gone, hidden or disabled
    }
    places = [];
  });
}
