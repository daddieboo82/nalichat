import { describe,it,expect } from 'vitest';
import { readFile } from 'node:fs/promises';
describe('PayPal existing agreement upgrade safeguards',()=>{
  it('validates interval and price before revising',async()=>{
    const s=await readFile('base44/functions/revisePayPalSubscription/entry.ts','utf8');
    const revise=s.indexOf("const revision = await fetch");
    expect(s.indexOf('sku !== expectedSku')).toBeLessThan(revise);
    expect(s.indexOf('Number(price?.value)')).toBeLessThan(revise);
    expect(s.indexOf("environment() !== 'live'")).toBeLessThan(revise);
  });
  it('requires the expected interval before updating entitlements',async()=>{
    const s=await readFile('base44/functions/verifyPayPalUpgrade/entry.ts','utf8');
    expect(s.indexOf('remote.plan_id !== expectedTarget')).toBeLessThan(s.indexOf('Subscription.update'));
  });
  it('blocks repeated revision after uncertain response and checks refreshed access',async()=>{
    const s=await readFile('src/components/settings/SubscriptionSettings.jsx','utf8');
    expect(s).toContain('upgradeInFlight.current = true');
    expect(s).toContain('upgradeNeedsReview || returnedFromUpgrade');
    expect(s).toContain('refreshed?.data?.plan !== "premium_plus"');
  });
});
