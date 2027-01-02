import { execSync } from 'node:child_process';
import { Browser, BrowserContext, expect, Page, test as base } from '@playwright/test';

/**
 * The tests use the app the way a person does: only visible text and roles, no knowledge of
 * components or services, so refactoring the code should not require changes here.
 */
interface Phone {
  page: Page;
  context: BrowserContext;
}

async function newPhone(browser: Browser, baseURL: string, problems: string[]): Promise<Phone> {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.text().includes('Content Security Policy')) problems.push(m.text());
  });
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http') && url.origin !== baseURL) problems.push(r.url());
  });
  page.on('dialog', (d) => d.accept());

  // Chromium's own stand-in for a fingerprint reader
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true,
      isUserVerified: true, automaticPresenceSimulation: true,
    },
  });
  return { page, context };
}

/** `phone()` gives a new browser with its own cookies and passkeys. */
export const test = base.extend<{ phone: () => Promise<Page> }>({
  phone: async ({ browser, baseURL }, use) => {
    const problems: string[] = [];
    const phones: Phone[] = [];
    await use(async () => {
      const phone = await newPhone(browser, baseURL!, problems);
      phones.push(phone);
      return phone.page;
    });
    for (const { context } of phones) await context.close();
    expect(problems, 'uncaught errors, blocked content and requests to other sites').toEqual([]);
  },
});

/** Path of a link to start a new home, made with the command for the server. */
export function newHomeLink(): string {
  const command = process.env['INVITE'] ?? 'npm run --silent invite -w server';
  const output = execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return output.match(/\/invitation#\S+/)![0];
}

export const click = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

/** Signs up with a link and returns the recovery codes. */
export async function signUp(page: Page, link: string, name: string, home?: string): Promise<string[]> {
  await page.goto(link);
  await page.getByLabel('Dit navn').fill(name);
  if (home) await page.getByLabel('Hjemmets navn').fill(home);
  await click(page, home ? 'Opret hjemmet' : 'Vær med');
  await expect(page.getByRole('heading', { name: 'Gem dine koder' })).toBeVisible();
  const codes = await page.getByRole('listitem').allInnerTexts();
  await click(page, 'Jeg har gemt dem');
  return codes;
}

export async function invite(page: Page): Promise<string> {
  await click(page, 'Hjemmet');
  await click(page, 'Invitér');
  const link = await page.getByLabel('Invitationslink').inputValue();
  return link.slice(new URL(link).origin.length);
}

export { expect };
