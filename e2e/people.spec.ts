import { click, expect, invite, newHomeLink, signUp, test } from './app';

test('starts a home, signs out and in again', async ({ phone }) => {
  const page = await phone();
  const codes = await signUp(page, newHomeLink(), 'Anna', 'Skovvej 1');
  expect(codes).toHaveLength(8);
  await expect(page.getByRole('heading', { name: 'Skovvej 1' })).toBeFocused();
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
  await expect(bo.getByText('En færdig kalender over boligens vedligehold')).toBeVisible();
  await expect(bo.getByText('tidligere hjem')).toHaveCount(0); // Only for a new home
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

test('cancels an invitation', async ({ phone }) => {
  const [anna, bo] = [await phone(), await phone()];
  await signUp(anna, newHomeLink(), 'Anna', 'Fælles 2');
  const link = await invite(anna);
  const open = anna.getByRole('listitem').filter({ hasText: 'Lavet af Anna, udløber' });
  await expect(open).toHaveCount(1);
  await open.getByRole('button', { name: 'Annullér' }).click();
  await expect(open).toHaveCount(0);
  await expect(anna.getByLabel('Invitationslink')).toHaveCount(0);
  await expect(anna.getByRole('button', { name: 'Invitér' })).toBeVisible();

  await bo.goto(link);
  await expect(bo.getByRole('alert').filter({ hasText: 'brugt eller udløbet' })).toBeVisible();
});

test('gets back in with a recovery code and a new passkey', async ({ phone }) => {
  const [old, page] = [await phone(), await phone()];
  const [code] = await signUp(old, newHomeLink(), 'Eva', 'Byen 3');

  await page.goto('/');
  await click(page, 'Ny enhed eller mistet adgangsnøgle? Brug en kode');
  await page.getByLabel('Gendannelseskode').fill(code!.toLowerCase());
  await click(page, 'Brug koden');
  await expect(page.getByText('Tilføj en adgangsnøgle på denne enhed')).toBeVisible();
  await click(page, 'Tilføj adgangsnøgle');
  await page.getByRole('button', { name: 'Fjern' }).first().click(); // The old one
  await expect(page.getByRole('button', { name: 'Fjern' })).toHaveCount(0);

  await old.reload();
  await expect(old.getByRole('button', { name: 'Log ind' })).toBeVisible();
  await click(page, 'Log ud');
  await click(page, 'Log ind');
  await expect(page.getByRole('heading', { name: 'Byen 3' })).toBeVisible();
});

test('suggests a code when there is no passkey on the device', async ({ phone }) => {
  const [old, page] = [await phone(), await phone()];
  const [code] = await signUp(old, newHomeLink(), 'Eva', 'Byen 3');

  await page.goto('/');
  await expect(page.getByText('En færdig kalender over boligens vedligehold')).toBeVisible();
  await click(page, 'Log ind'); // The new device has no passkey to offer
  await expect(page.getByRole('alert').filter({ hasText: 'Er det en ny enhed?' })).toBeVisible();
  await click(page, 'Brug en kode');
  await expect(page.getByLabel('Gendannelseskode')).toBeFocused();
  await page.getByLabel('Gendannelseskode').fill('forkert');
  await click(page, 'Brug koden');
  await expect(page.getByRole('alert').filter({ hasText: 'Koden er forkert' })).toBeVisible();
  await page.getByLabel('Gendannelseskode').fill(code!);
  await click(page, 'Brug koden');

  // The old passkey is kept, so both devices can sign in
  await click(page, 'Tilføj adgangsnøgle');
  await expect(page.getByRole('button', { name: 'Fjern' })).toHaveCount(2);
  await expect(page.getByText('Tilføj en adgangsnøgle på denne enhed')).toHaveCount(0);
  await click(page, 'Log ud');
  await click(page, 'Log ind');
  await expect(page.getByRole('heading', { name: 'Byen 3' })).toBeVisible();
  await old.reload();
  await expect(old.getByRole('heading', { name: 'Byen 3' })).toBeVisible();
});

test('suggests a code to someone with an account who is invited on a new device', async ({ phone }) => {
  const [old, page] = [await phone(), await phone()];
  const [code] = await signUp(old, newHomeLink(), 'Eva', 'Byen 3');

  await page.goto(newHomeLink());
  await click(page, 'Jeg har allerede en konto');
  await click(page, 'Brug en kode');
  await page.getByLabel('Gendannelseskode').fill(code!);
  await click(page, 'Brug koden');
  await expect(page.getByRole('button', { name: 'Fortsæt som Eva' })).toBeVisible();
  await page.getByLabel('Hjemmets navn').fill('Sommerhuset');
  await click(page, 'Fortsæt som Eva');

  // First a passkey, so a code isn't needed next time
  await click(page, 'Tilføj adgangsnøgle');
  await expect(page.getByText('Tilføj en adgangsnøgle på denne enhed')).toHaveCount(0);
  await click(page, 'Tilbage');
  await expect(page.getByRole('heading', { name: 'Sommerhuset' })).toBeVisible();
});

test('signs out on other devices', async ({ phone }) => {
  const [lost, page] = [await phone(), await phone()];
  const [code] = await signUp(lost, newHomeLink(), 'Eva', 'Byen 3');
  await page.goto('/');
  await click(page, 'Ny enhed eller mistet adgangsnøgle? Brug en kode');
  await page.getByLabel('Gendannelseskode').fill(code!);
  await click(page, 'Brug koden');

  await click(page, 'Log ud på andre enheder');
  await expect(page.getByRole('button', { name: 'Dine andre enheder er logget ud' })).toBeVisible();
  await lost.reload();
  await expect(lost.getByRole('button', { name: 'Log ind' })).toBeVisible();
});

test('shows the home chosen last, also when an earlier one answers late', async ({ phone }) => {
  const [anna, bo] = [await phone(), await phone()];
  await signUp(anna, newHomeLink(), 'Anna', 'Huset');
  await signUp(bo, newHomeLink(), 'Bo', 'Lejligheden');
  await bo.goto(await invite(anna));
  await click(bo, 'Fortsæt som Bo');
  await expect(bo.getByRole('heading', { name: 'Huset' })).toBeVisible();

  for (const [tab, path, shown] of [
    ['Nu', '/tasks', bo.getByRole('button', { name: 'Tilføj egen opgave' })],
    ['Hjemmet', '', bo.getByRole('listitem').filter({ hasText: 'Bo' })],
  ] as const) {
    // The first answer, about Huset, waits until told otherwise
    let answer = () => {};
    const told = new Promise<void>((resolve) => (answer = resolve));
    const url = new RegExp(`/api/homes/[^/]+${path}$`);
    await click(bo, 'Huset');
    await bo.route(url, async (route) => { await told; await route.continue(); }, { times: 1 });
    await bo.reload();
    await click(bo, tab);
    await expect(bo.getByRole('status')).toHaveText('Henter …');
    await click(bo, 'Lejligheden');
    await expect(shown).toBeVisible();

    const late = bo.waitForResponse(url);
    answer();
    await (await late).finished();
    await expect(shown).toBeVisible();
    await expect(bo.getByText('Anna')).toHaveCount(0);
  }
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
  await expect(page).toHaveTitle('Boligkalender');
  await page.getByRole('button', { name: /^Sprog: dansk/ }).click();
  await expect(page).toHaveTitle('Home Keeper');
  await page.route('**/api/me', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('alert')).toContainText("Can't reach the server.");
  await page.unroute('**/api/me');
  await click(page, 'Try again');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
