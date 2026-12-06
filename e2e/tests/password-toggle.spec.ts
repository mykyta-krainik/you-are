import { expect } from '@playwright/test';
import { test } from './support';

for (const [path, heading] of [
  ['/login', 'Log in'],
  ['/register', 'Create an account'],
] as const) {
  test(`${path}: the password can be revealed, then hidden again`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    const password = page.getByLabel('Password');
    await password.fill('e2e-password-1');
    await expect(password).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(password).toHaveAttribute('type', 'text');
    await expect(password).toHaveValue('e2e-password-1');

    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(password).toHaveAttribute('type', 'password');
    await expect(password).toHaveValue('e2e-password-1');
  });
}

test('the reveal button does not submit the form', async ({ page }) => {
  const logins: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/auth/login')) logins.push(request.url());
  });
  await page.goto('/login');
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Password').fill('e2e-password-1');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password')).toHaveAttribute('type', 'text');
  await page.waitForTimeout(500);
  expect(logins).toEqual([]);
});
