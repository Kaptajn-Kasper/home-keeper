import type { Page } from '@playwright/test';
import { click, expect, invite, newHomeLink, signUp, test } from './app';

/** Part of the page under a heading, like "Klaret". */
const section = (page: Page, heading: string | RegExp) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: heading }) });

/** Adds a task for every month, so the tests work all year. */
async function addTask(page: Page, title: string): Promise<void> {
  await click(page, 'Tilføj egen opgave');
  await page.getByLabel('Opgave', { exact: true }).fill(title);
  for (const month of await page.getByRole('group', { name: 'Hvilke måneder?' }).getByRole('button').all()) {
    await month.click();
  }
  await click(page, 'Gem');
}

test('ticks off a task together, and undoes it', async ({ phone }) => {
  const [anna, bo] = [await phone(), await phone()];
  await signUp(anna, newHomeLink(), 'Anna', 'Skovvej 1');
  await addTask(anna, 'Vand planterne');
  await signUp(bo, await invite(anna), 'Bo');

  await section(bo, /^I /).getByLabel('Vand planterne').click();
  await expect(section(bo, 'Klaret').getByLabel('Vand planterne')).toBeChecked();

  await anna.reload();
  await expect(section(anna, 'Klaret')).toContainText('Klaret af Bo');
  await section(anna, 'Klaret').getByLabel('Vand planterne').click();
  await expect(section(anna, /^I /).getByLabel('Vand planterne')).not.toBeChecked();

  await section(anna, /^I /).getByText('Vand planterne').click();
  await click(anna, 'Spring over');
  await expect(section(anna, 'Klaret')).toContainText('Sprunget over');
});

test('changes and deletes an own task', async ({ phone }) => {
  const page = await phone();
  await signUp(page, newHomeLink(), 'Anna', 'Skovvej 1');

  // A month is needed
  await click(page, 'Tilføj egen opgave');
  await page.getByLabel('Opgave', { exact: true }).fill('Vand planterne');
  await expect(page.getByLabel('Opgave', { exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  const message = page.getByText('Vælg mindst én måned.');
  await expect(message).toBeVisible();
  await click(page, 'januar');
  await expect(message).toHaveCount(0);
  await click(page, 'Annullér');

  await addTask(page, 'Vand planterne');
  await page.getByText('Vand planterne').click();
  await click(page, 'Ret');
  await page.getByLabel('Opgave', { exact: true }).fill('Vand blomsterne');
  await page.getByLabel('Beskrivelse (valgfri)').fill('Også på trappen');
  await click(page, 'Gem');
  await expect(page.getByText('Også på trappen')).toBeVisible();
  await expect(page.getByLabel('Vand planterne')).toHaveCount(0);
  await click(page, 'Slet');
  await expect(page.getByLabel('Vand blomsterne')).toHaveCount(0);
});

test('shows the year, and hides what is not relevant', async ({ phone }) => {
  const page = await phone();
  await signUp(page, newHomeLink(), 'Anna', 'Skovvej 1');
  await click(page, 'Året');
  await expect(page.locator('section')).toHaveCount(12);
  await expect(section(page, /^april/).getByLabel('Rens tagrenderne')).toBeVisible();

  await section(page, /^april/).getByText('Rens tagrenderne').click();
  await section(page, /^april/).getByRole('button', { name: 'Ikke relevant hos os' }).click();
  await expect(page.getByLabel('Rens tagrenderne')).toHaveCount(0);
  await page.getByText('Skjulte opgaver (1)').click();
  await click(page, 'Vis igen');
  await expect(page.getByLabel('Rens tagrenderne')).toHaveCount(2);

  await page.getByRole('button', { name: /^Sprog: dansk/ }).click();
  await expect(section(page, /^April/).getByLabel('Clean the gutters')).toBeVisible();
});

test('follows the type of home', async ({ phone }) => {
  const page = await phone();
  await signUp(page, newHomeLink(), 'Anna', 'Skovvej 1');
  await click(page, 'Hjemmet');
  await page.getByText('Ret hjemmet', { exact: true }).click();
  await click(page, 'Lejlighed');
  await click(page, 'Gem');
  await click(page, 'Året');
  await expect(page.getByLabel('Rens altanens afløb')).toHaveCount(2);
  await expect(page.getByLabel('Rens tagrenderne')).toHaveCount(0);
});

test('folds many late tasks, and stays unfolded while they are ticked off', async ({ phone }) => {
  const page = await phone();
  const now = new Date();
  const month = now.getMonth() || 12; // The one before this, as they count from 0
  const titles = ['Et', 'To', 'Tre', 'Fire', 'Fem'];
  const contents = {
    startedAt: now.getTime(), hiddenTasks: [], completions: [],
    ownTasks: titles.map((title) => ({
      id: title, title, description: '', months: [month], monthsSetAt: now.getTime() - 100 * 24 * 60 * 60 * 1000,
    })),
  };
  const file = { format: 'home-keeper', version: 1, home: { name: 'Skovvej 1', type: 'house' }, contents };
  await page.goto(newHomeLink());
  await page.getByLabel('Dit navn').fill('Anna');
  await page.getByText('Har du en fil fra et tidligere hjem?').click();
  await page.getByLabel('Har du en fil fra et tidligere hjem?').setInputFiles({
    name: 'hjem.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)),
  });
  await expect(page.getByLabel('Hjemmets navn')).toHaveValue('Skovvej 1');
  await click(page, 'Opret hjemmet');
  await click(page, 'Videre');

  const late = (n: number) => page.getByRole('heading', { name: `Mangler stadig (${n})` });
  await expect(late(5)).toBeVisible();
  await expect(page.getByLabel('Et', { exact: true })).toBeHidden();
  await late(5).click();
  for (const [i, title] of titles.entries()) {
    await page.getByRole('checkbox', { name: title, exact: true }).press('Space');
    await expect(section(page, 'Klaret').getByRole('checkbox', { name: title, exact: true })).toBeChecked();
    if (i === 4) break;
    await expect(late(4 - i)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: titles[i + 1], exact: true })).toBeFocused();
  }
  await expect(page.getByRole('heading', { name: /^Mangler stadig/ })).toHaveCount(0);
  await expect(page.locator(':focus')).toBeInViewport();

  // One that is undone comes back
  await page.getByRole('checkbox', { name: 'To', exact: true }).press('Space');
  await expect(late(1)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'To', exact: true })).not.toBeChecked();
});

test('shows a hidden task again from this month', async ({ phone }) => {
  const page = await phone();
  await signUp(page, newHomeLink(), 'Anna', 'Skovvej 1');
  const row = section(page, /^I /).getByRole('checkbox').first();
  const title = (await row.getAttribute('aria-label'))!;
  await page.getByText(title, { exact: true }).click();
  await click(page, 'Ikke relevant hos os');
  await expect(page.getByLabel(title, { exact: true })).toHaveCount(0);
  await page.getByText('Skjulte opgaver (1)').click();
  await click(page, 'Vis igen');
  await expect(page.getByLabel(title, { exact: true })).toBeVisible();
  await expect(page.getByText('Skjulte opgaver')).toHaveCount(0);
});
