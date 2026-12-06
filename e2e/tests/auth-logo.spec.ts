import { expect } from '@playwright/test';
import { test } from './support';

for (const [path, heading] of [
  ['/login', 'Log in'],
  ['/register', 'Create an account'],
] as const) {
  test(`${path}: the logo is loaded and sits above the title`, async ({ page }) => {
    await page.goto(path);
    const logo = page.getByRole('main').locator('img');
    await expect(logo).toBeVisible();
    expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

    const logoBox = await logo.boundingBox();
    const titleBox = await page.getByRole('heading', { name: heading }).boundingBox();
    if (!logoBox || !titleBox) throw new Error('logo or title has no box');
    expect(logoBox.y + logoBox.height).toBeLessThanOrEqual(titleBox.y);
  });
}
