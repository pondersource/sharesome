import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { before, createFromCatalog, waitForSynced } from './test-utils';

// Run in the shared Atomic host checkout; no simulated store or RPC.
test('Sharesome mounts its original Upload and History views on a real Drive', async ({ page }) => {
  test.setTimeout(240_000);
  await before({ page });
  await createFromCatalog(page, 'App');
  const frame = page.frameLocator('iframe[title="App"]');
  await expect(frame.getByRole('button', { name: 'Add an item' })).toBeVisible({ timeout: 60_000 });
  await waitForSynced(page);
  if (!process.env.APP_BUNDLE) throw new Error('APP_BUNDLE is required');
  const bundle = readFileSync(process.env.APP_BUNDLE, 'utf8');
  await page.evaluate(async (source) => {
    const store = window.store;
    const subject = new URL(location.href).searchParams.get('subject');
    if (!subject) throw new Error('Missing app subject');
    const app = await store.getResource(subject);
    for (const value of Object.values(app.getPropVals())) {
      if (typeof value !== 'string' || !value.includes(':')) continue;
      const child = await store.getResource(value).catch(() => undefined);
      if (!child) continue;
      const property = Object.entries(child.getPropVals()).find(
        ([, v]) => typeof v === 'string' && v.includes('export async function view'),
      )?.[0];
      if (!property) continue;
      await child.set(property, source);
      await child.save();
      return;
    }
    throw new Error('Could not find app entry point');
  }, bundle);
  await waitForSynced(page);
  await page.reload();
  await expect(frame.locator('.native-picker')).toBeVisible({ timeout: 90_000 });
  await expect(frame.locator('#rs-widget-container')).toHaveCount(0);
  await frame.locator('#history a').click();
  await expect(frame.locator('.no-items')).toBeVisible();
  await page.reload();
  await expect(frame.locator('#history a')).toBeVisible({ timeout: 90_000 });
  await frame.locator('#history a').click();
  await expect(frame.locator('.no-items')).toBeVisible();
});
