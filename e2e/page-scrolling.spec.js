import { expect, test } from '@playwright/test';

const email = process.env.E2E_USER_EMAIL;
const password = process.env.E2E_USER_PASSWORD;

async function checkScroll(page, route) {
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Loading app...', { exact: true })).toBeHidden({ timeout: 30000 });
  await expect.poll(() => new URL(page.url()).pathname).toBe(route);
  const root = page.locator('[data-page-scroll-root]').last();
  await expect(root).toBeVisible({ timeout: 30000 });
  // Add a local-only probe so even an empty account exercises overflow.
  // No server data or user content is modified.
  await root.evaluate(node => {
    const probe = document.createElement('div');
    probe.dataset.scrollProbe = 'true';
    probe.style.cssText = 'height: 1200px; min-height: 1200px; flex-shrink: 0; pointer-events:none';
    node.append(probe);
  });
  await expect.poll(() => root.evaluate(node => {
    node.scrollTop = node.scrollHeight;
    const probe = node.querySelector('[data-scroll-probe]');
    const rect = probe.getBoundingClientRect();
    const bounds = node.getBoundingClientRect();
    const nav = document.querySelector('nav[aria-label="Mobile primary navigation"]');
    const navTop = nav && nav.getClientRects().length ? nav.getBoundingClientRect().top : innerHeight;
    return node.scrollTop > 0 && rect.bottom <= bounds.bottom + 2 && bounds.bottom <= navTop + 2;
  })).toBe(true);
  await root.evaluate(node => { node.querySelector('[data-scroll-probe]')?.remove(); node.scrollTop = 0; });
}

for (const route of ['/', '/explore', '/pricing', '/challenges']) {
  test('public scroll boundary ' + route, async ({ page }) => {
    await checkScroll(page, route);
    const viewport = page.viewportSize();
    if (viewport && viewport.width < viewport.height) {
      await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await checkScroll(page, route);
    }
  });
}

test.describe('authenticated scroll boundaries', () => {
  test.skip(!email || !password, 'Requires approved E2E account credentials.');
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: /^log in$/i }).click();
    await expect(page.locator('[data-testid="auth-state"][data-state="authenticated"]')).toBeAttached({timeout: 30000});
  });
  for (const route of ['/files','/settings','/playlists','/leaderboard','/analytics','/cover-art','/music-video-generator','/meetings','/battles','/record','/profile','/squad','/live-tv']) {
    test('protected scroll boundary ' + route, async ({ page }) => {
      await checkScroll(page, route);
      const viewport = page.viewportSize();
      if (viewport && viewport.width < viewport.height) {
        await page.setViewportSize({ width: viewport.height, height: viewport.width });
        await checkScroll(page, route);
      }
    });
  }
});
