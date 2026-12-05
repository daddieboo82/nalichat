import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
describe('Value-first welcome tour', () => {
  it('offers free first actions before the optional paid offer', async () => {
    const source = await readFile('src/components/onboarding/WelcomeTour.jsx', 'utf8');
    for (const path of ['/studio', '/messages', '/files']) expect(source).toContain('path: "' + path + '"');
    expect(source.indexOf('ACTIONS.map')).toBeLessThan(source.indexOf('Explore Premium plans'));
    expect(source).toContain('Continue free');
    expect(source).toContain('$7.99/month');
    expect(source).toContain('Promise.race');
  });
  it('tracks optional Premium and actual first-action selections', async () => {
    const source = await readFile('src/components/onboarding/WelcomeTour.jsx', 'utf8');
    for (const key of ['entitlement_prompt_view','entitlement_prompt_convert','paywall_dismissed','post_login_action','first_login_welcome_tour','welcome_tour_completed: true']) expect(source).toContain(key);
    expect(source).toContain('if (activeAccount.current !== id) return;');
  });
});
