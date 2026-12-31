import type { Page } from '@playwright/test';
import { click, expect, invite, newHomeLink, signUp, test } from './app';

/** Part of the page under a heading, like "Klaret". */
const section = (page: Page, heading: string | RegExp) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: heading }) });

/** Adds a task for every month, so the tests work all year. */
async function addTask(page: Page, title: string): Promise<void> {
  await click(page, 'Tilføj egen opgave');
  await page.getByLabel('Opgave', { exact: true }).fill(title);
  await expect(page.getByRole('button', { name: 'Gem' })).toBeDisabled();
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
