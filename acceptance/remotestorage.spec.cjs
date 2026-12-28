// The only test here with the real rs.js and a real storage server.
const { test, expect } = require('@playwright/test');
const { connect, signUp } = require('./rs-stub/real.cjs');

test('a file reaches the storage and is in the history on a fresh browser', async ({ browser, baseURL, request }) => {
  const account = await signUp(request, 'http://localhost:8115');
  const open = async () => {
    const page = await (await browser.newContext({ baseURL })).newPage();
    await page.goto('/');
    await page.locator('.rs-box-initial').click();
    await connect(page, account);
    await expect(page.locator('input[type=file]').first()).toBeAttached();
    return page;
  };

  const page = await open();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'hello.txt', mimeType: 'text/plain', buffer: Buffer.from('Hello') });
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.locator('.vex')).toBeVisible();

  const fresh = await open();
  await fresh.locator('a[href*=history]').first().click();
  await expect(fresh.locator('.history li')).toHaveCount(1);
  const url = await fresh.locator('.history a.go-to-url').getAttribute('href');
  expect(await (await request.get(url)).text()).toBe('Hello');
  await page.context().close();
  await fresh.context().close();
});
