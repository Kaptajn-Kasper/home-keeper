import { click, expect, newHomeLink, signUp, test } from './app';

test('saves a home to a file, and starts a new one from it', async ({ phone }) => {
  const [anna, eva] = [await phone(), await phone()];
  await signUp(anna, newHomeLink(), 'Anna', 'Skovvej 1');
  await click(anna, 'Året');
  const gutters = (page: typeof anna) =>
    page.locator('section').filter({ hasText: /^\s*april/ }).getByLabel('Rens tagrenderne');
  await gutters(anna).click();
  await expect(gutters(anna)).toBeChecked();
  await click(anna, 'Hjemmet');
  const downloading = anna.waitForEvent('download');
  await anna.getByRole('link', { name: 'Hent fil' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^home-keeper-.*\.json$/);

  await eva.goto(newHomeLink());
  await eva.getByLabel('Dit navn').fill('Eva');
  const fold = eva.getByText('Har du en fil fra et tidligere hjem?');
  const file = eva.getByLabel('Har du en fil fra et tidligere hjem?');
  await expect(file).toBeHidden();
  await fold.click();
  await expect(file).toBeVisible();
  await file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(eva.getByRole('alert').filter({ hasText: 'ikke hentet fra Home Keeper' })).toBeVisible();

  await file.setInputFiles(await download.path());
  await fold.click(); // Folded again, the file is still chosen and mentioned
  await expect(file).toBeHidden();
  await expect(eva.getByText('Filen er klar: 0 egne opgaver og 1 klarede')).toBeVisible();
  await expect(eva.getByLabel('Hjemmets navn')).toHaveValue('Skovvej 1');
  await click(eva, 'Opret hjemmet');
  await click(eva, 'Jeg har gemt dem');
  await expect(eva.getByRole('heading', { name: 'Skovvej 1' })).toBeVisible();
  await click(eva, 'Året');
  await expect(gutters(eva)).toBeChecked();
});
