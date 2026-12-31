import { click, expect, invite, newHomeLink, signUp, test } from './app';

test('starts a home, signs out and in again', async ({ phone }) => {
  const page = await phone();
  const codes = await signUp(page, newHomeLink(), 'Anna', 'Skovvej 1');
  expect(codes).toHaveLength(8);
  await expect(page.getByRole('heading', { name: 'Skovvej 1' })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');

  await page.reload();
  await click(page, 'Anna');
  await expect(page.getByText('Du har 8 ubrugte koder.')).toBeVisible();
  await click(page, 'Log ud');
  await click(page, 'Log ind');
  await expect(page.getByRole('heading', { name: 'Skovvej 1' })).toBeVisible();
});

test('shares a home, and removes a person from it', async ({ phone }) => {
  const [anna, bo] = [await phone(), await phone()];
  await signUp(anna, newHomeLink(), 'Anna', 'Fælles 2');
  const link = await invite(anna);

  await bo.goto(link);
  await expect(bo.getByRole('heading', { name: 'Bliv en del af Fælles 2' })).toBeVisible();
  await expect(bo.getByText('Anna har inviteret dig.')).toBeVisible();
  await signUp(bo, link, 'Bo');
  await click(bo, 'Hjemmet');
  await expect(bo.getByRole('listitem').filter({ hasText: 'Anna' })).toContainText('Ejer');
  await expect(bo.getByRole('button', { name: 'Fjern' })).toHaveCount(0);

  const other = await phone();
  await other.goto(link);
  await expect(other.getByRole('alert').filter({ hasText: 'brugt eller udløbet' })).toBeVisible();

  await anna.reload();
  await click(anna, 'Hjemmet');
  await click(anna, 'Fjern');
  await expect(anna.getByRole('listitem').filter({ hasText: 'Bo' })).toHaveCount(0);
  await bo.reload();
  await expect(bo.getByRole('heading', { name: 'Intet hjem endnu' })).toBeVisible();
});

test('gets back in with a recovery code and a new passkey', async ({ phone }) => {
  const [old, page] = [await phone(), await phone()];
  const [code] = await signUp(old, newHomeLink(), 'Eva', 'Byen 3');

  await page.goto('/');
  await click(page, 'Mistet din adgangsnøgle?');
  await page.getByLabel('Gendannelseskode').fill(code!.toLowerCase());
  await click(page, 'Brug koden');
  await expect(page.getByText('Har du mistet din adgangsnøgle?')).toBeVisible();
  await click(page, 'Tilføj adgangsnøgle');
  await page.getByRole('button', { name: 'Fjern' }).first().click(); // The old one
  await expect(page.getByRole('button', { name: 'Fjern' })).toHaveCount(0);

  await old.reload();
  await expect(old.getByRole('button', { name: 'Log ind' })).toBeVisible();
  await click(page, 'Log ud');
  await click(page, 'Log ind');
  await expect(page.getByRole('heading', { name: 'Byen 3' })).toBeVisible();
});

test('joins a second home, renames it and hands it over', async ({ phone }) => {
  const [anna, bo] = [await phone(), await phone()];
  await signUp(anna, newHomeLink(), 'Anna', 'Huset');
  await signUp(bo, newHomeLink(), 'Bo', 'Lejligheden');
  await click(bo, 'Bo');
  await click(bo, 'Log ud');
  await bo.goto(await invite(anna));
  await click(bo, 'Jeg har allerede en konto');
  await click(bo, 'Fortsæt som Bo');
  await expect(bo.getByRole('heading', { name: 'Huset' })).toBeVisible();

  await click(bo, 'Hjemmet');
  await bo.getByText('Ret hjemmet', { exact: true }).click();
  await bo.getByLabel('Hjemmets navn').fill('Sommerhuset');
  await click(bo, 'Gem');
  await expect(bo.getByRole('heading', { name: 'Sommerhuset' })).toBeVisible();

  await anna.reload();
  await click(anna, 'Hjemmet');
  await click(anna, 'Gør til ejer');
  await expect(anna.getByRole('listitem').filter({ hasText: 'Bo' })).toContainText('Ejer');
  await anna.getByText('Ret hjemmet', { exact: true }).click();
  await click(anna, 'Forlad hjemmet');
  await expect(anna.getByRole('heading', { name: 'Intet hjem endnu' })).toBeVisible();

  await bo.getByRole('group', { name: 'Vælg hjem' }).getByRole('button', { name: 'Lejligheden' }).click();
  await expect(bo.getByRole('heading', { name: 'Lejligheden' })).toBeVisible();
});

test('remembers the language, and says so when the server cannot be reached', async ({ phone }) => {
  const page = await phone();
  await page.goto('/');
  await page.getByRole('button', { name: /^Sprog: dansk/ }).click();
  await page.route('**/api/me', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('alert')).toContainText("Can't reach the server.");
  await page.unroute('**/api/me');
  await click(page, 'Try again');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
