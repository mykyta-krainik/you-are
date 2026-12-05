import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'e2e-password-1';

async function register(page: Page): Promise<string> {
  const email = `e2e-header-${randomUUID()}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'My stories' })).toBeVisible();
  return email;
}

/** Starts a story through the API, as the new story page would, and waits for its opening to finish. */
async function startStory(page: Page) {
  const origin = new URL(page.url()).origin;
  const api = page.request;
  const search = await api.get('/api/leaders/search?q=Marta%20Kovalenko&lang=en');
  const [leader] = (await search.json()).candidates;
  const points = await api.post(`/api/leaders/${leader.wikiLang}/${leader.pageId}/turning-points`, {
    headers: { origin },
    data: { lang: 'en' },
  });
  const [turningPoint] = (await points.json()).turningPoints;
  const story = await api.post('/api/stories', {
    headers: { origin },
    data: { lang: 'en', wikiLang: leader.wikiLang, pageId: leader.pageId, turningPointId: turningPoint.id, mode: 'realistic' },
  });
  expect(await story.text()).toContain('event: done');
}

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
      if (!document.querySelector('header .wordmark img')) watched.logoGaps! += 1;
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
});

test('logging out and back in updates the same header without a reload', async ({ page }) => {
  const email = await register(page);
  const banner = page.getByRole('banner');
  await expect(banner.getByText(email)).toBeVisible();
  await watchHeader(page);

  await banner.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(banner.getByRole('navigation')).toHaveCount(0);
  await expect(banner.getByRole('button', { name: 'Log out' })).toHaveCount(0);
  await expect(banner.getByText(email)).toHaveCount(0);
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
  await expect(banner.getByText(email)).toBeVisible();
  await expectSameHeader(page);
});
