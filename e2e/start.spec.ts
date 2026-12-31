import { expect, test as base } from '@playwright/test';

/**
 * Uses the app the way a person does: only visible text and roles, no knowledge of
 * components or services, so refactoring the code should not require changes here.
 */
const test = base.extend<{ app: void }>({
  app: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => {
        if (m.text().includes('Content Security Policy')) problems.push(m.text());
      });
      // Everything is self-hosted, the font included
      page.on('request', (r) => {
        const url = new URL(r.url());
        if (url.protocol.startsWith('http') && url.origin !== new URL(baseURL!).origin) problems.push(r.url());
      });
      await use();
      expect(problems, 'uncaught errors, blocked content and requests to other sites').toEqual([]);
    },
    { auto: true },
  ],
});

test('starts, and remembers the language', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Boligkalenderen er på vej.')).toBeVisible();
  await page.getByRole('button', { name: /^Sprog: dansk/ }).click();
  await page.reload();
  await expect(page.getByText('Home Keeper is on its way.')).toBeVisible();
});

test('says so when the server cannot be reached', async ({ page }) => {
  await page.route('**/api/health', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Der er ikke forbindelse til serveren.');
  await page.unroute('**/api/health');
  await page.getByRole('button', { name: 'Prøv igen' }).click();
  await expect(page.getByText('Boligkalenderen er på vej.')).toBeVisible();
});
