import { test, expect } from '@playwright/test';

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`page fits ${width}px with working navigation and FAQ`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    await expect(page.locator('h1')).toBeVisible();
    const sizes = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    expect(sizes.page).toBeLessThanOrEqual(sizes.viewport);
    const cta = page.locator('.hero .button');
    const box = await cta.boundingBox();
    expect(box.y + box.height).toBeLessThan(844);
    await cta.click();
    await expect(page.locator('#name')).toBeInViewport();
    await page.locator('summary').first().click();
    await expect(page.locator('details').first()).toHaveAttribute('open', '');
    await page.locator('.challenge-photo img').evaluateAll(images => images.forEach(image => { image.loading = 'eager'; }));
    await page.locator('.challenge-photo img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await expect(page.locator('.challenge-stake-stat dd')).toHaveText(['S$5', 'S$10', 'S$20']);
    await page.screenshot({ path: `/private/tmp/potup-${width}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}

test('form validates fields and consent, handles failure, and confirms only successful saves', async ({ page }) => {
  await page.goto('/#waitlist');
  const submit = page.getByRole('button', { name: 'Join the waitlist', exact: true });
  await submit.click();
  await expect(page.locator('#name')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Your name').fill('Mei Tan');
  await page.getByLabel('Telegram username').fill('@mei_runs');
  await submit.click();
  await expect(page.locator('#consent-error')).not.toBeEmpty();
  await page.locator('#consent').check();
  await page.getByLabel('Email (optional)').fill('invalid');
  await submit.click();
  await expect(page.locator('#email-error')).toContainText('Enter a valid email address');
  await page.getByLabel('Email (optional)').fill('mei@example.com');
  let count = 0;
  const requestIds = [];
  await page.route('**/api/waitlist', async route => {
    count++;
    requestIds.push(route.request().postDataJSON().requestId);
    expect(route.request().postDataJSON()).toMatchObject({ name: 'Mei Tan', email: 'mei@example.com', telegram: '@mei_runs', consent: true });
    await new Promise(resolve => setTimeout(resolve, 250));
    await route.fulfill({ status: count === 1 ? 502 : 200, json: count === 1 ? { error: 'We could not confirm your signup. Please try again.' } : { ok: true } });
  });
  await submit.click();
  await expect(submit).toBeDisabled();
  await expect(page.locator('.loading-skeleton')).toBeVisible();
  await expect(page.locator('#form-message')).toContainText('could not confirm');
  await expect(page.getByLabel('Your name')).toHaveValue('Mei Tan');
  await submit.click();
  await expect(page.locator('#form-message')).toContainText('You’re on the Potup waitlist');
  await expect(page.getByRole('button', { name: /You’re on the list/ })).toBeDisabled();
  expect(count).toBe(2);
  expect(requestIds[0]).toBe(requestIds[1]);
});

test('mobile menu, privacy dialog and branded 404 are accessible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Open menu' });
  await toggle.click();
  await expect(page.locator('#mobile-menu')).not.toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Privacy', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#legal-content')).toContainText('stored in an internal database');
  await expect(page.locator('#legal-content')).toContainText('email address if you provide it');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const response = await page.goto('/missing');
  expect(response.status()).toBe(404);
  await expect(page.getByRole('link', { name: 'Back to Potup' })).toBeVisible();
});

test('email can be omitted from a successful signup', async ({ page }) => {
  await page.goto('/#waitlist');
  await page.getByLabel('Your name').fill('Mei Tan');
  await page.getByLabel('Telegram username').fill('@mei_runs');
  await page.locator('#consent').check();
  await page.route('**/api/waitlist', async route => {
    expect(route.request().postDataJSON().email).toBe('');
    await route.fulfill({ json: { ok: true } });
  });
  await page.getByRole('button', { name: 'Join the waitlist', exact: true }).click();
  await expect(page.locator('#form-message')).toContainText('You’re on the Potup waitlist');
});

test('platform rate limits display a helpful message even without a JSON response', async ({ page }) => {
  await page.goto('/#waitlist');
  await page.getByLabel('Your name').fill('Mei Tan');
  await page.getByLabel('Telegram username').fill('@mei_runs');
  await page.locator('#consent').check();
  await page.route('**/api/waitlist', route => route.fulfill({
    status: 429, contentType: 'text/plain', body: 'Too Many Requests',
  }));
  const submit = page.getByRole('button', { name: 'Join the waitlist', exact: true });
  await submit.click();
  await expect(page.locator('#form-message')).toContainText('Too many attempts. Please try again in 15 minutes.');
  await expect(submit).toBeEnabled();
});

for (const status of [502, 503, 200]) {
  test(`non-JSON platform response (${status}) preserves the form and allows a retry`, async ({ page }) => {
    await page.goto('/#waitlist');
    await page.getByLabel('Your name').fill('Mei Tan');
    await page.getByLabel('Telegram username').fill('@mei_runs');
    await page.locator('#consent').check();
    const requestIds = [];
    await page.route('**/api/waitlist', route => {
      requestIds.push(route.request().postDataJSON().requestId);
      return route.fulfill(requestIds.length === 1
        ? { status, contentType: 'text/html', body: '<h1>Gateway error</h1>' }
        : { json: { ok: true } });
    });
    const submit = page.getByRole('button', { name: 'Join the waitlist', exact: true });
    await submit.click();
    await expect(page.locator('#form-message')).toHaveText('We couldn’t confirm your signup. Please try again in a moment.');
    await expect(page.getByLabel('Your name')).toHaveValue('Mei Tan');
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.locator('#form-message')).toContainText('You’re on the Potup waitlist');
    expect(requestIds[0]).toBe(requestIds[1]);
  });
}
