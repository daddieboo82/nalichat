import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
describe('mobile Studio notification clearance', () => {
  it('scopes the bottom notification offset to the mounted mobile workspace', async () => {
    const css = await readFile('src/styles/studioMobileOrientation.css', 'utf8');
    expect(css).toContain('body:has(.studio-mobile-workspace) [data-sonner-toaster][data-y-position="bottom"]');
    expect(css).toContain('bottom: calc(86px + env(safe-area-inset-bottom, 0px)) !important');
  });
});
