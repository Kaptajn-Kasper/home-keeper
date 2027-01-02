import type { Page } from '@playwright/test';
import { click, expect, newHomeLink, signUp, test } from './app';

const SIZES = { 'small phone': [360, 640], 'phone on its side': [844, 390], computer: [1440, 900] } as const;

async function expectNoSidewaysScroll(page: Page, tab: string): Promise<void> {
  const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(tooWide, `${tab} scrolls sideways`).toBeLessThanOrEqual(0);
}

for (const [name, [width, height]] of Object.entries(SIZES)) {
  test(`fits a ${name}, and keeps the keyboard's place`, async ({ phone }) => {
    const page = await phone();
    await page.setViewportSize({ width, height });
    await signUp(page, newHomeLink(), 'Anna', 'Skovvej 1');

    for (const tab of ['Nu', 'Hjemmet', 'Året']) {
      await click(page, tab);
      await expect(page.locator('section').first()).toBeVisible();
      await expect(page.getByRole('button', { name: tab, exact: true })).toBeInViewport({ ratio: 1 });
      await expectNoSidewaysScroll(page, tab);
    }
    const add = page.getByRole('button', { name: 'Tilføj egen opgave' });
    await expect(add).toBeInViewport({ ratio: 1 });

    // In the year a task stays where it is
    const task = page.getByRole('checkbox', { name: 'Rens tagrenderne' }).first();
    await task.press('Space');
    await expect(task).toBeChecked();
    await expect(task).toBeFocused();

    // A form takes over from its button, and gives back
    await add.press('Enter');
    await expect(page.getByLabel('Opgave', { exact: true })).toBeFocused();
    await click(page, 'Annullér');
    await expect(add).toBeFocused();

    // Under "Nu" a task moves when it is ticked off, and the next one takes over
    await click(page, 'Nu');
    const open = page.locator('section').filter({ has: page.getByRole('heading', { name: /^I / }) });
    const done = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Klaret' }) });
    const before = await done.getByRole('checkbox').count();
    await open.getByRole('checkbox').first().press('Space');
    await expect(done.getByRole('checkbox')).toHaveCount(before + 1);
    await expect(page.locator(':focus')).toBeInViewport();
  });
}

test('warns before the codes are lost, goes back with Back, and fits a phone zoomed to 200 %', async ({ phone }) => {
  const page = await phone();
  await page.setViewportSize({ width: 195, height: 422 });
  await page.goto(newHomeLink());
  await page.getByLabel('Dit navn').fill('Birthe');
  await page.getByLabel('Hjemmets navn').fill('Skovvej 1');
  await click(page, 'Opret hjemmet');
  await expect(page.getByRole('heading', { name: 'Gem dine koder' })).toBeVisible();
  const warning = page.waitForEvent('dialog'); // Accepted, so the page is loaded again
  await page.reload();
  expect((await warning).type()).toBe('beforeunload');

  const tab = (name: string) => page.getByRole('button', { name, exact: true });
  const isOpen = (name: string) => expect(tab(name)).toHaveAttribute('aria-pressed', 'true');
  for (const name of ['Nu', 'Året', 'Hjemmet']) {
    await click(page, name);
    await expectNoSidewaysScroll(page, name);
  }
  expect((await tab('Birthe').boundingBox())!.height).toBeLessThan(50); // On one line
  await page.goBack();
  await isOpen('Nu');

  // The account goes back to where it was opened
  await click(page, 'Året');
  await click(page, 'Birthe');
  await expect(page.getByRole('heading', { name: 'Din konto' })).toBeVisible();
  await page.goBack();
  await isOpen('Året');
  await page.goBack();
  await isOpen('Nu');
});
