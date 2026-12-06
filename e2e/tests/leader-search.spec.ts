import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from './support';

async function openNewStory(page: Page) {
  await page.goto('/register');
  await page.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`);
  await page.getByLabel('Password').fill('e2e-password-1');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'My stories' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'New story' }).click();
  await expect(page.getByRole('heading', { name: 'New story' })).toBeVisible();
}

async function search(page: Page, text: string) {
  await page.getByRole('searchbox', { name: 'Business leader' }).fill(text);
  await page.getByRole('button', { name: 'Search' }).click();
}

/** The thumbnail was fetched and decoded, not just given a URL. `within` skips the hidden search results. */
async function expectPhotoLoaded(within: Locator, pageId: number) {
  const photo = within.locator(`img[src$="/thumb/${pageId}.svg"]`);
  await expect(photo).toHaveCount(1);
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
}

test('several people match: the user picks, with a photo and a description for each', async ({ page }) => {
  await openNewStory(page);
  await search(page, 'Kovalenko');

  const marta = page.getByRole('button', { name: /^Marta Kovalenko/ });
  const ivan = page.getByRole('button', { name: /^Ivan Kovalenko/ });
  await expect(marta).toBeVisible();
  await expect(ivan).toBeVisible();
  await expect(ivan).toContainText('Ukrainian shipping entrepreneur (born 1949)');
  await expect(marta).toContainText('Ukrainian-born business executive (born 1971)');
  // The disambiguation page "Kovalenko" is not a person, so it is not offered.
  await expect(page.getByRole('main').getByRole('button', { name: /^Kovalenko/ })).toHaveCount(0);
  const main = page.getByRole('main');
  await expectPhotoLoaded(main, 1001);
  await expectPhotoLoaded(main, 1003);
  // Nothing was chosen for the user.
  await expect(page.getByRole('button', { name: 'Choose someone else' })).toHaveCount(0);

  await ivan.click();
  const chosen = page.getByRole('group', { name: 'Chosen leader' });
  await expect(chosen).toContainText('Ivan Kovalenko');
  await expect(chosen).toContainText('Ukrainian shipping entrepreneur (born 1949)');
  await expect(page.getByText(/^Exact match for/)).toHaveCount(0);

  // Going back finds the search as it was left.
  await page.getByRole('button', { name: 'Choose someone else' }).click();
  await expect(page.getByRole('searchbox', { name: 'Business leader' })).toHaveValue('Kovalenko');
  await expect(marta).toBeVisible();
  await expect(ivan).toBeVisible();
});

test('one exact title is taken at once, and the other results stay one click away', async ({ page }) => {
  await openNewStory(page);
  await search(page, 'marta kovalenko');

  const chosen = page.getByRole('group', { name: 'Chosen leader' });
  await expect(chosen).toContainText('Marta Kovalenko');
  await expect(chosen).toContainText('Ukrainian-born business executive (born 1971)');
  await expect(page.getByText('Exact match for “marta kovalenko”.')).toBeVisible();
  await expectPhotoLoaded(chosen, 1001);

  await page.getByRole('button', { name: 'Choose someone else' }).click();
  await expect(page.getByRole('searchbox', { name: 'Business leader' })).toHaveValue('marta kovalenko');
  await expect(page.getByRole('button', { name: /^Marta Kovalenko/ })).toBeVisible();
});

test('a person with no lead image gets an initial in the same frame', async ({ page }) => {
  await openNewStory(page);
  await search(page, 'Elena Voss');

  const chosen = page.getByRole('group', { name: 'Chosen leader' });
  await expect(chosen).toContainText('Elena Voss');
  await expect(chosen.locator('img')).toHaveCount(0);
  await expect(chosen.getByText('E', { exact: true })).toBeVisible();
});

test('no match says so and chooses nothing', async ({ page }) => {
  await openNewStory(page);
  await search(page, 'Nobody Atall');
  await expect(page.getByText('No person on Wikipedia matches “Nobody Atall”.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose someone else' })).toHaveCount(0);
});

test('an exact title that is not a person is not taken and not offered', async ({ page }) => {
  await openNewStory(page);
  // "Broom" is the cleaning tool, exactly the query. It is not picked (the old behaviour picked it and the
  // player met the error at the turning-point step), and it is not offered either.
  await search(page, 'Broom');
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: /^Sam Broom/ })).toBeVisible();
  await expect(main.getByRole('button', { name: /^Broom/ })).toHaveCount(0);
  await expect(page.getByText(/^Exact match for/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Choose someone else' })).toHaveCount(0);
});
