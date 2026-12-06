import { randomUUID } from 'node:crypto';
import { test as base, expect, type Page } from '@playwright/test';

/** Playwright's `test`, with a client address of its own for each test (see playwright.config.ts). */
export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => use({ 'x-e2e-client': randomUUID() }),
});

export const PASSWORD = 'e2e-password-1';

export async function register(page: Page): Promise<string> {
  const email = `e2e-${randomUUID()}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'My stories' })).toBeVisible();
  return email;
}

/** Starts a story through the API, as the new story page would, and waits for its opening to finish. */
export async function startStory(page: Page) {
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

/** The account menu in the header, opened. Its items are menu items, not page buttons. */
export async function openAccountMenu(page: Page) {
  const trigger = page.getByRole('banner').getByRole('button', { name: /^Account menu/ });
  await trigger.click();
  await expect(page.getByRole('menu')).toBeVisible();
  return trigger;
}

export async function logOut(page: Page) {
  await openAccountMenu(page);
  await page.getByRole('menuitem', { name: 'Log out' }).click();
}
