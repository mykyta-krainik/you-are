import { expect } from '@playwright/test';
import { openAccountMenu, register, startStory, test } from './support';

test.use({ colorScheme: 'light' });

test('the account menu holds who is signed in, the theme and Log out, and nothing of that stays in the header', async ({ page }) => {
  const email = await register(page);
  const banner = page.getByRole('banner');

  // The header itself has the nav and the avatar only.
  await expect(banner.getByRole('button', { name: 'Log out' })).toHaveCount(0);
  await expect(banner.getByRole('group', { name: 'Theme' })).toHaveCount(0);
  const trigger = banner.getByRole('button', { name: `Account menu, ${email}` });
  await expect(trigger).toHaveText(email[0]!.toUpperCase());

  await openAccountMenu(page);
  const menu = page.getByRole('menu');
  await expect(menu.getByText(email)).toBeVisible();
  await expect(menu.getByRole('menuitemradio')).toHaveText(['Light', 'System', 'Dark']);
  await expect(menu.getByRole('menuitemradio', { name: 'System' })).toBeChecked();
  await expect(menu.getByRole('menuitem', { name: 'Log out' })).toBeVisible();
});

test('the theme chosen in the menu applies at once, is remembered, and is shown when the menu opens again', async ({ page }) => {
  await register(page);
  await openAccountMenu(page);
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await openAccountMenu(page);
  await expect(page.getByRole('menuitemradio', { name: 'Dark' })).toBeChecked();

  await page.getByRole('menuitemradio', { name: 'System' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull();
});

test('the menu works from the keyboard and gives focus back to the avatar', async ({ page }) => {
  await register(page);
  const trigger = page.getByRole('banner').getByRole('button', { name: /^Account menu/ });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menu')).toBeVisible();
  // Opening with the arrow lands on the first theme; down through the other two to Log out, then Enter ends the session.
  await expect(page.getByRole('menuitemradio', { name: 'Light' })).toBeFocused();
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Log out' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/login$/);
});

test('signed out, the theme toggle stays in the header on the login page', async ({ page }) => {
  await page.goto('/login');
  const banner = page.getByRole('banner');
  await expect(banner.getByRole('group', { name: 'Theme' })).toBeVisible();
  await expect(banner.getByRole('button', { name: /^Account menu/ })).toHaveCount(0);
});

test('the link to the current page is marked, and My stories stays marked on a story', async ({ page }) => {
  await register(page);
  await startStory(page);
  const nav = page.getByRole('banner').getByRole('navigation');
  const stories = nav.getByRole('link', { name: 'My stories' });
  const newStory = nav.getByRole('link', { name: 'New story' });

  await page.goto('/stories');
  await expect(stories).toHaveAttribute('aria-current', 'page');
  await expect(newStory).not.toHaveAttribute('aria-current', /.+/);

  await newStory.click();
  await expect(page.getByRole('heading', { name: 'New story' })).toBeVisible();
  await expect(newStory).toHaveAttribute('aria-current', 'page');
  await expect(stories).not.toHaveAttribute('aria-current', /.+/);

  await stories.click();
  await page.getByRole('link', { name: /Marta Kovalenko/ }).click();
  await expect(page.getByRole('heading', { name: 'Marta Kovalenko' })).toBeVisible();
  await expect(stories).toHaveAttribute('aria-current', 'true');
  await expect(newStory).not.toHaveAttribute('aria-current', /.+/);

  // Marked in more than colour: the active link carries a bar the others do not.
  const bar = (link: typeof stories) => link.evaluate((el) => getComputedStyle(el, '::after').height);
  expect(await bar(stories)).toBe('2px');
  expect(await bar(newStory)).not.toBe('2px');
});

test('the header is wider than the reading column', async ({ page }) => {
  await register(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const logo = await page.getByRole('banner').getByRole('link', { name: 'You are' }).boundingBox();
  const avatar = await page.getByRole('banner').getByRole('button', { name: /^Account menu/ }).boundingBox();
  const main = await page.getByRole('main').boundingBox();
  expect(logo!.x).toBeLessThan(main!.x - 100);
  expect(avatar!.x + avatar!.width).toBeGreaterThan(main!.x + main!.width + 100);
});

test('at 390px the header has no sideways scroll, with the avatar on the first row and the nav under it', async ({ page }) => {
  await register(page);
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const logo = await page.getByRole('banner').getByRole('link', { name: 'You are' }).boundingBox();
  const avatar = await page.getByRole('banner').getByRole('button', { name: /^Account menu/ }).boundingBox();
  const nav = await page.getByRole('banner').getByRole('navigation').boundingBox();
  expect(Math.abs(logo!.y - avatar!.y)).toBeLessThan(10);
  expect(nav!.y).toBeGreaterThan(avatar!.y + avatar!.height - 2);
});
