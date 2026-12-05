import { expect, type Page } from '@playwright/test';
import { test } from './support';

const NIGHT = 'rgb(15, 27, 33)';
const PAPER = 'rgb(238, 241, 239)';

test.use({ colorScheme: 'light' });

function rendered(page: Page) {
  return page.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    background: getComputedStyle(document.documentElement).backgroundColor,
  }));
}

/** Clicks the option's icon, the way a pointer user picks it. */
async function choose(page: Page, mode: 'Light' | 'System' | 'Dark') {
  await page.getByRole('banner').locator('label', { has: page.getByRole('radio', { name: mode }) }).click();
  await expect(page.getByRole('radio', { name: mode })).toBeChecked();
}

test('a stored dark theme is on the page before hydration while the OS is light', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'dark');
    document.addEventListener('DOMContentLoaded', () => {
      const atLoad = window as Window & { atDomContentLoaded?: string | null };
      atLoad.atDomContentLoaded = document.documentElement.getAttribute('data-theme');
    });
  });
  // With the app's JavaScript blocked React never hydrates, so the page shows what the first paint shows.
  await page.route('**/_next/static/**/*.js', (route) => route.abort());
  await page.goto('/login');

  expect(await page.evaluate(() => (window as Window & { atDomContentLoaded?: string | null }).atDomContentLoaded)).toBe('dark');
  expect(await rendered(page)).toEqual({ theme: 'dark', background: NIGHT });
  await expect(page.getByRole('radio', { name: 'Dark' })).not.toBeChecked();
});

test('the toggle forces light or dark, remembers it, and system follows the OS', async ({ page }) => {
  await page.goto('/login');
  const banner = page.getByRole('banner');
  await expect(banner.getByRole('group', { name: 'Theme' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
  expect(await rendered(page)).toEqual({ theme: null, background: PAPER });
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await rendered(page)).toEqual({ theme: null, background: NIGHT });
  await page.emulateMedia({ colorScheme: 'light' });

  await choose(page, 'Dark');
  expect(await rendered(page)).toEqual({ theme: 'dark', background: NIGHT });
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');

  await page.reload();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  expect(await rendered(page)).toEqual({ theme: 'dark', background: NIGHT });

  await choose(page, 'Light');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await rendered(page)).toEqual({ theme: 'light', background: PAPER });

  await choose(page, 'System');
  expect(await rendered(page)).toEqual({ theme: null, background: NIGHT });
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull();

  // Native radios: the arrow keys move the choice.
  await page.getByRole('radio', { name: 'System' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  expect(await rendered(page)).toEqual({ theme: 'dark', background: NIGHT });
});
