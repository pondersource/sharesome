const { test: base, expect } = require('@playwright/test');
const { fixtures } = require('./rs-stub/playwright.cjs');

const test = base.extend(fixtures);

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function upload(page, name, mimeType, buffer) {
  await page.locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer });
  await expect(page.locator('.upload-preview .name')).toHaveText(name);
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
}

test('an uploaded file is public, and its address is shown', async ({ page, storage }) => {
  await page.goto('/');
  await upload(page, 'hello.txt', 'text/plain', Buffer.from('Hello'));
  const dialog = page.locator('.vex');
  await expect(dialog).toBeVisible();
  const [path] = storage.paths('/public/shares/');
  expect(path).toMatch(/hello\.txt$/);
  expect(storage.read(path).toString()).toBe('Hello');
  expect(storage.contentType(path)).toBe('text/plain');
  const url = storage.href + path;
  await expect(dialog.getByRole('textbox')).toHaveValue(url);
  expect(await page.evaluate(async url => (await fetch(url)).text(), url)).toBe('Hello');
});

test('the history lists pictures, finds them and removes them', async ({ page, storage }) => {
  await storage.write('/public/shares/250101-1200-notes.txt', 'Notes');
  await page.goto('/');
  await upload(page, 'pixel.png', 'image/png', pixel);
  await expect.poll(() => storage.paths('/public/shares/').filter(path => path.endsWith('pixel.png')).length).toBeGreaterThan(0);
  await page.reload();
  await page.locator('a[href*=history]').first().click();
  const items = page.locator('.history li');
  await expect(items).toHaveCount(2);
  await page.getByPlaceholder('Search').fill('pixel');
  await expect(items).toHaveCount(1);
  await expect(items.locator('.image')).not.toHaveClass(/generic-file/);
  await page.getByPlaceholder('Search').fill('');
  const picture = items.filter({ has: page.locator('.image:not(.generic-file)') });
  await picture.hover();
  await picture.locator('a.delete').click();
  await expect(items).toHaveCount(1);
  await expect.poll(() => storage.paths('/public/shares/')).toEqual(['/public/shares/250101-1200-notes.txt']);
});

// The search keeps its own list, so the removed file stays there until the search changes.
test.fixme('a file removed from the search results goes away', async ({ page, storage }) => {
  await storage.write('/public/shares/250101-1200-notes.txt', 'Notes');
  await page.goto('/');
  await page.locator('a[href*=history]').first().click();
  await page.getByPlaceholder('Search').fill('notes');
  const items = page.locator('.history li');
  await items.hover();
  await items.locator('a.delete').click();
  await expect(items).toHaveCount(0);
});

test.describe('without a connection', () => {
  test.use({ connected: false });

  test('asks to connect, and then offers to upload', async ({ page, storage }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Welcome!' })).toBeVisible();
    await page.locator('.rs-box-initial').click();
    await page.locator('button.rs-choose-rs').click();
    await page.locator('input[name=rs-user-address]').fill('someone@else.test');
    await page.locator('button.rs-connect').click();
    await expect(page.locator('.rs-box-sign-in')).toContainText('not found');
    await page.locator('input[name=rs-user-address]').fill(storage.userAddress);
    await page.locator('button.rs-connect').click();
    await expect(page.locator('.rs-widget')).toHaveClass(/rs-state-connected/);
  });
});
