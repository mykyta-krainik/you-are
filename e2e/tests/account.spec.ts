import { expect } from '@playwright/test';
import { register, startStory, test } from './support';

test("after logout, the next account never sees the last account's story, even on Back", async ({ page }) => {
  await register(page);
  await startStory(page);
  await page.goto('/stories');
  const banner = page.getByRole('banner');

  // Account A opens its story, so the tab holds it in memory, then leaves it and logs out.
  await page.getByRole('link', { name: /Marta Kovalenko/ }).click();
  await expect(page.getByRole('heading', { name: 'Marta Kovalenko' })).toBeVisible();
  const storyUrl = page.url();
  await banner.getByRole('link', { name: 'My stories' }).click();
  await expect(page.getByRole('heading', { name: 'My stories' })).toBeVisible();
  await banner.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  // Account B registers in the same tab.
  await page.getByRole('main').getByRole('link', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
  await page.getByLabel('Email').fill(`e2e-b-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('e2e-password-2');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText(/^No stories yet/)).toBeVisible();

  await page.evaluate(() => {
    const watched = window as Window & { sawStoryOfA?: boolean };
    watched.sawStoryOfA = false;
    new MutationObserver(() => {
      if ([...document.querySelectorAll('h1')].some((h1) => h1.textContent === 'Marta Kovalenko')) watched.sawStoryOfA = true;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
  await page.goBack();
  await expect(page).toHaveURL(storyUrl);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('This story does not exist or belongs to another account.');
  expect(await page.evaluate(() => (window as Window & { sawStoryOfA?: boolean }).sawStoryOfA)).toBe(false);
});
