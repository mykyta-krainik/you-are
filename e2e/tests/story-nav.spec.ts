import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { test } from './support';

/** A new account with its own limits (five model calls a minute), so each test can build its own long story. */
async function newUser(page: Page) {
  await page.goto('/login');
  const origin = new URL(page.url()).origin;
  const reply = await page.request.post('/api/auth/register', {
    headers: { origin, 'x-e2e-client': randomUUID() },
    data: { email: `e2e-${randomUUID()}@example.com`, password: 'e2e-password-1' },
  });
  expect(reply.status()).toBe(200);
  return origin;
}

async function createStory(page: Page, origin: string) {
  const search = await page.request.get('/api/leaders/search?q=Marta%20Kovalenko&lang=en');
  const [leader] = (await search.json()).candidates;
  const points = await page.request.post(`/api/leaders/${leader.wikiLang}/${leader.pageId}/turning-points`, {
    headers: { origin },
    data: { lang: 'en' },
  });
  const [turningPoint] = (await points.json()).turningPoints;
  const story = await page.request.post('/api/stories', {
    headers: { origin },
    data: { lang: 'en', wikiLang: leader.wikiLang, pageId: leader.pageId, turningPointId: turningPoint.id, mode: 'realistic' },
  });
  const text = await story.text();
  expect(text).toContain('event: done');
  return /"storyId":"([0-9a-f-]{36})"/.exec(text)![1]!;
}

async function decideApi(page: Page, origin: string, storyId: string, round: number, decision: string) {
  const reply = await page.request.post(`/api/stories/${storyId}/decisions`, { headers: { origin }, data: { round, decision } });
  expect(await reply.text()).toContain('event: done');
}

/** A story with the opening and `decisions` answered rounds, open in the page. */
async function openStory(page: Page, decisions: number) {
  await page.setViewportSize({ width: 1280, height: 700 });
  const origin = await newUser(page);
  const id = await createStory(page, origin);
  for (let round = 0; round < decisions; round += 1) await decideApi(page, origin, id, round, `Decision number ${round + 1}`);
  await page.goto(`/stories/${id}`);
  await expect(decisionBox(page)).toBeEnabled({ timeout: 60_000 });
}

/** A turn's label in the feed, not the same words in the round menu. */
const turnLabel = (page: Page, text: string) => page.getByRole('list').getByText(text, { exact: true });
/** A turn's list item, found by its label. */
const turnItem = (page: Page, text: string) =>
  page.getByRole('listitem').filter({ has: page.getByText(text, { exact: true }) });
const decisionBox = (page: Page) => page.getByRole('textbox', { name: /what do you do\?$/ });
const roundsButton = (page: Page) => page.getByRole('button', { name: 'Rounds' });
const distanceFromBottom = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - window.scrollY - window.innerHeight);
const scrollTop = (page: Page) => page.evaluate(() => window.scrollY);
/** The page has stopped moving: a smooth scroll to a turn is over. */
const settled = (page: Page) =>
  expect
    .poll(async () => {
      const before = await scrollTop(page);
      await page.waitForTimeout(300);
      return before === (await scrollTop(page));
    })
    .toBe(true);

/** Sends a slow decision, so the next scene takes a few seconds to stream in. */
async function sendSlow(page: Page, text = 'Take the slow road [mock:slow]') {
  await decisionBox(page).fill(text);
  await page.getByRole('button', { name: 'Decide' }).click();
}

test('the decision form stays on screen while the story is read', async ({ page }) => {
  await openStory(page, 2);
  const box = decisionBox(page);
  for (const top of [0, 500, 1200]) {
    await page.evaluate((y) => window.scrollTo(0, y), top);
    await expect(box).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Decide' })).toBeInViewport({ ratio: 1 });
  }
  expect(await distanceFromBottom(page)).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await scrollTop(page)).toBe(0);
  await expect(box).toBeInViewport({ ratio: 1 });
});

test('sending a decision scrolls to the bottom and keeps the new text above the form', async ({ page }) => {
  await openStory(page, 2);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sendSlow(page);

  const newScene = turnLabel(page, 'Round 3');
  await expect(newScene).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => distanceFromBottom(page), { timeout: 10_000 }).toBeLessThanOrEqual(2);
  // The stream is still going: the page keeps up with it, and its newest line is above the form.
  await expect(turnItem(page, 'Round 3')).toHaveAttribute('aria-busy', 'true');
  const form = await page.getByRole('button', { name: 'Decide' }).boundingBox();
  const scene = await turnItem(page, 'Round 3').boundingBox();
  expect(scene!.y + scene!.height).toBeLessThanOrEqual(form!.y + 1);
  await expect.poll(() => distanceFromBottom(page), { timeout: 10_000 }).toBeLessThanOrEqual(2);
  await expect(turnItem(page, 'Round 3')).not.toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });
  await expect.poll(() => distanceFromBottom(page)).toBeLessThanOrEqual(2);
});

test('scrolling up while the text streams stops the page following it', async ({ page }) => {
  await openStory(page, 2);
  await sendSlow(page);
  const scene = turnItem(page, 'Round 3');
  await expect(scene).toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });
  await expect.poll(() => distanceFromBottom(page), { timeout: 10_000 }).toBeLessThanOrEqual(2);

  await page.mouse.move(640, 300);
  await page.mouse.wheel(0, -700);
  await expect.poll(() => distanceFromBottom(page)).toBeGreaterThan(300);
  const parked = await scrollTop(page);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  // More text arrives, the page grows, and the reader's place does not move.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight), { timeout: 20_000 }).toBeGreaterThan(height);
  expect(await scrollTop(page)).toBe(parked);
  await expect(scene).not.toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });
  expect(await scrollTop(page)).toBe(parked);
});

test('the round menu lists every round and scrolls the chosen one into view', async ({ page }) => {
  await openStory(page, 2);
  await roundsButton(page).click();
  const items = page.getByRole('menu').getByRole('menuitem');
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toHaveText(/^Opening\s*Decision number 1$/);
  await expect(items.nth(1)).toHaveText(/^Round 1\s*Decision number 2$/);
  await expect(items.nth(2)).toHaveText(/^Round 2\s*Current$/);

  await items.nth(1).click();
  await expect(page.getByRole('menu')).toBeHidden();
  const label = turnLabel(page, 'Round 1');
  await expect(label).toBeInViewport({ ratio: 1 });
  // It lands below the sticky scorecard, not under it.
  await expect.poll(async () => {
    const [scorecardBox, labelBox] = [await page.getByLabel('Scorecard').boundingBox(), await label.boundingBox()];
    return labelBox!.y >= scorecardBox!.y + scorecardBox!.height - 1;
  }).toBe(true);
  await expect(decisionBox(page)).toBeInViewport({ ratio: 1 });
});

test('choosing a round during a stream parks the reader there', async ({ page }) => {
  await openStory(page, 2);
  await sendSlow(page);
  const scene = turnItem(page, 'Round 3');
  await expect(scene).toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });
  await expect.poll(() => distanceFromBottom(page), { timeout: 10_000 }).toBeLessThanOrEqual(2);

  await roundsButton(page).click();
  await page.getByRole('menuitem', { name: /^Round 1/ }).click();
  await expect(turnLabel(page, 'Round 1')).toBeInViewport({ ratio: 1 });
  await settled(page);
  const parked = await scrollTop(page);
  await expect(scene).not.toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });
  expect(await scrollTop(page)).toBe(parked);
  await expect(turnLabel(page, 'Round 1')).toBeInViewport({ ratio: 1 });
});

test('the round menu works from the keyboard', async ({ page }) => {
  await openStory(page, 2);
  const trigger = roundsButton(page);

  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menu')).toBeVisible();
  const items = page.getByRole('menuitem');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(turnLabel(page, 'Round 1')).toBeInViewport({ ratio: 1 });
  await expect(trigger).toBeFocused();
});

test('there is no round menu while only the opening exists', async ({ page }) => {
  await openStory(page, 0);
  await expect(decisionBox(page)).toBeVisible();
  await expect(roundsButton(page)).toHaveCount(0);
  await expect(page.getByText('Rounds')).toHaveCount(0);
});
