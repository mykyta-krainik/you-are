import { expect, type Page } from '@playwright/test';
import { logOut, PASSWORD, register, startStory, test } from './support';

/**
 * Tags the header element and starts counting moments when the page has no logo. A remounted
 * header is a new element without the tag.
 */
async function watchHeader(page: Page) {
  await page.getByRole('banner').evaluate((header) => {
    const watched = window as Window & { logoGaps?: number };
    (header as HTMLElement & { marker?: number }).marker = 1;
    watched.logoGaps = 0;
    new MutationObserver(() => {
      if (!document.querySelector('header img')) watched.logoGaps! += 1;
    }).observe(document.body, { childList: true, subtree: true });
  });
}

async function expectSameHeader(page: Page) {
  await expect(page.getByRole('banner')).toHaveCount(1);
  expect(await page.getByRole('banner').evaluate((header) => (header as HTMLElement & { marker?: number }).marker)).toBe(1);
  expect(await page.evaluate(() => (window as Window & { logoGaps?: number }).logoGaps)).toBe(0);
  await expect(page.getByRole('banner').getByRole('link', { name: 'You are' })).toBeVisible();
}

test('the header stays mounted from My stories to New story to a story', async ({ page }) => {
  await register(page);
  await startStory(page);
  await page.reload();
  const card = page.getByRole('link', { name: /Marta Kovalenko/ });
  await expect(card).toBeVisible();
  await watchHeader(page);
  let sessionRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/auth/me') sessionRequests += 1;
  });

  const nav = page.getByRole('banner').getByRole('navigation');
  await nav.getByRole('link', { name: 'New story' }).click();
  await expect(page.getByRole('heading', { name: 'New story' })).toBeVisible();
  await expectSameHeader(page);

  await nav.getByRole('link', { name: 'My stories' }).click();
  await expect(page.getByRole('heading', { name: 'My stories' })).toBeVisible();
  await expectSameHeader(page);

  await card.click();
  await expect(page).toHaveURL(/\/stories\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Marta Kovalenko' })).toBeVisible();
  await expectSameHeader(page);
  // The pages read the session the header already has instead of asking again.
  expect(sessionRequests).toBe(0);
});

test('logging out and back in updates the same header without a reload', async ({ page }) => {
  const email = await register(page);
  const banner = page.getByRole('banner');
  await expect(banner.getByRole('button', { name: `Account menu, ${email}` })).toBeVisible();
  await watchHeader(page);

  await logOut(page);
  await expect(page).toHaveURL(/\/login$/);
  await expect(banner.getByRole('navigation')).toHaveCount(0);
  await expect(banner.getByRole('button', { name: /^Account menu/ })).toHaveCount(0);
  await expectSameHeader(page);

  await page.getByRole('main').getByRole('link', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
  await expect(banner.getByRole('navigation')).toHaveCount(0);
  await expectSameHeader(page);

  await page.getByRole('main').getByRole('link', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'My stories' })).toBeVisible();
  await expect(banner.getByRole('navigation').getByRole('link', { name: 'New story' })).toBeVisible();
  await expect(banner.getByRole('button', { name: `Account menu, ${email}` })).toBeVisible();
  await expectSameHeader(page);
});

test('a hard reload paints the signed-in header and page before any script runs', async ({ page, context }) => {
  await register(page);
  await startStory(page);

  // With the app's JavaScript blocked nothing hydrates, so the page shows what the server sent.
  const fresh = await context.newPage();
  await fresh.route('**/_next/static/**/*.js', (route) => route.abort());
  await fresh.goto('/stories');
  const banner = fresh.getByRole('banner');
  await expect(banner.getByRole('navigation').getByRole('link', { name: 'My stories' })).toHaveAttribute('aria-current', 'page');
  await expect(banner.getByRole('navigation').getByRole('link', { name: 'New story' })).toBeVisible();
  await expect(banner.getByText('Loading')).toHaveCount(0);
  await expect(fresh.getByRole('heading', { name: 'My stories' })).toBeVisible();

  // Signed out, the same reload shows the signed-out header at once: no nav, the theme toggle.
  const out = await context.browser()!.newContext({ baseURL: page.url().split('/').slice(0, 3).join('/') });
  const anonymous = await out.newPage();
  await anonymous.route('**/_next/static/**/*.js', (route) => route.abort());
  await anonymous.goto('/stories');
  await expect(anonymous.getByRole('banner').getByRole('group', { name: 'Theme' })).toBeVisible();
  await expect(anonymous.getByRole('banner').getByRole('navigation')).toHaveCount(0);
  await out.close();
});
