import { click, expect, newHomeLink, signUp, test } from './app';

const SIZES = { 'small phone': [360, 640], 'phone on its side': [844, 390], computer: [1440, 900] } as const;

for (const [name, [width, height]] of Object.entries(SIZES)) {
  test(`fits a ${name}, and keeps the keyboard's place`, async ({ phone }) => {
    const page = await phone();
    await page.setViewportSize({ width, height });
    await signUp(page, newHomeLink(), 'Anna', 'Skovvej 1');

    for (const tab of ['Nu', 'Hjemmet', 'Året']) {
      await click(page, tab);
      await expect(page.locator('section').first()).toBeVisible();
      await expect(page.getByRole('button', { name: tab, exact: true })).toBeInViewport({ ratio: 1 });
      const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(tooWide, `${tab} scrolls sideways`).toBeLessThanOrEqual(0);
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
