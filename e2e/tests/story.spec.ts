import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { test } from './support';

const STORY_URL = /\/stories\/[0-9a-f-]{36}$/;
const TURN_LABEL = /^(Opening|Round \d+)$/;

async function registerFreshUser(page: Page) {
  await page.goto('/register');
  await page.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`);
  await page.getByLabel('Password').fill('e2e-password-1');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'My stories' })).toBeVisible();
}

/** A decision as the feed shows it, after its "Your decision:" label for screen readers; the next scene may quote it too. */
function shownDecision(page: Page, decision: string) {
  return page.getByText(`Your decision: ${decision}`);
}

/** Picks Ukrainian from the keyboard and English back with the pointer, so both ways are covered. */
async function chooseEnglish(page: Page) {
  const language = page.getByRole('combobox', { name: 'Story language' });
  await expect(language).toHaveText('English');
  await language.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(language).toHaveText('Ukrainian');
  await expect(language).toBeFocused();

  await language.click();
  await page.getByRole('option', { name: 'English' }).click();
  await expect(language).toHaveText('English');
}

async function chooseLeader(page: Page, name: string) {
  await page.getByRole('main').getByRole('link', { name: 'New story' }).click();
  await chooseEnglish(page);
  await page.getByRole('searchbox', { name: 'Business leader' }).fill(name);
  await page.getByRole('button', { name: 'Search' }).click();
  // The one article titled exactly like the search is taken without a click.
  await expect(page.getByText(`Exact match for “${name}”.`)).toBeVisible();
}

test('register, start a story, make 2 decisions, reload and resume', async ({ page }) => {
  await registerFreshUser(page);
  await expect(page.getByText(/^No stories yet/)).toBeVisible();

  await chooseLeader(page, 'Marta Kovalenko');
  const turningPoints = page.getByRole('radiogroup', { name: 'Pick a turning point' }).getByRole('radio');
  await expect(turningPoints.first()).toBeVisible({ timeout: 60_000 });
  expect(await turningPoints.count()).toBeGreaterThanOrEqual(2);
  expect(await turningPoints.count()).toBeLessThanOrEqual(3);
  await turningPoints.first().check();
  // The arrow keys move the choice, as with native radios.
  await page.keyboard.press('ArrowDown');
  await expect(turningPoints.nth(1)).toBeChecked();
  await expect(turningPoints.first()).not.toBeChecked();
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: /^Realistic/ }).check();
  await page.getByRole('button', { name: 'Start the story' }).click();

  await expect(page).toHaveURL(STORY_URL);
  const storyUrl = page.url();
  // The opening streams in: its turn is shown as busy with no decision box, then the box appears.
  const decisionBox = page.getByRole('textbox', { name: /what do you do\?$/ });
  const opening = page.getByRole('listitem').filter({ has: page.getByText('Opening', { exact: true }) });
  await expect(opening).toHaveAttribute('aria-busy', 'true');
  await expect(decisionBox).toHaveCount(0);
  await expect(decisionBox).toBeEnabled({ timeout: 60_000 });
  await expect(opening).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.getByText(TURN_LABEL)).toHaveText(['Opening']);

  await expect(page.getByText('Fictional simulation')).toBeVisible();
  await expect(page.getByText(/^Realistic mode/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'the Wikipedia article on Marta Kovalenko' })).toHaveAttribute(
    'href',
    /wikipedia\.org\/\?curid=\d+/,
  );
  await expect(page.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by-sa/4.0/',
  );

  const decisions = [
    'Buy the used grain wagons, but keep two months of cash in reserve.',
    'Hold an all-hands meeting at the depots and explain the plan.',
  ];
  for (const [index, decision] of decisions.entries()) {
    await expect(decisionBox).toHaveAccessibleName(new RegExp(`^Decision ${index + 1} of \\d+`));
    await decisionBox.fill(decision);
    await page.getByRole('button', { name: 'Decide' }).click();
    await expect(page.getByRole('button', { name: 'Writing…' })).toBeVisible();
    await expect(shownDecision(page, decision)).toBeVisible();
    await expect(decisionBox).toHaveAccessibleName(new RegExp(`^Decision ${index + 2} of \\d+`), { timeout: 60_000 });
    await expect(decisionBox).toBeEnabled();
  }
  const threeTurns = ['Opening', 'Round 1', 'Round 2'];
  await expect(page.getByText(TURN_LABEL)).toHaveText(threeTurns);

  await page.reload();
  await expect(page.getByText(TURN_LABEL)).toHaveText(threeTurns);
  for (const decision of decisions) await expect(shownDecision(page, decision)).toBeVisible();
  await expect(decisionBox).toHaveAccessibleName(/^Decision 3 of \d+/);
  await expect(decisionBox).toBeEnabled();
  expect(page.url()).toBe(storyUrl);

  await page.getByRole('navigation').getByRole('link', { name: 'My stories' }).click();
  const card = page.getByRole('link', { name: /Marta Kovalenko.*In progress.*2 decisions.*Resume/ });
  await expect(card).toHaveCount(1);
  await card.click();
  await expect(page).toHaveURL(storyUrl);
  await expect(page.getByText(TURN_LABEL)).toHaveText(threeTurns);
  await expect(decisionBox).toBeEnabled();
});

test('a poet is refused as not a business leader, with no way to start', async ({ page }) => {
  await registerFreshUser(page);
  await chooseLeader(page, 'Elena Voss');

  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toHaveText('This person does not look like a business leader. Try someone else.', {
    timeout: 60_000,
  });
  await expect(alert.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start the story' })).toHaveCount(0);
});
