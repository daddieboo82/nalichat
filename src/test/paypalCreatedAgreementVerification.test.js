import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
describe('new PayPal agreement read-after-write verification', () => {
  it('persists before provider verification and verifies before redirect', async () => {
    const s=await readFile('base44/functions/createPayPalSubscription/entry.ts','utf8');
    const verify=s.indexOf("checkoutStage = 'verify_created_subscription'");
    expect(verify).toBeGreaterThan(s.indexOf('await base44.asServiceRole.entities.Subscription.create('));
    expect(verify).toBeLessThan(s.indexOf("action: 'create_paypal_subscription'"));
    const check=s.slice(verify);
    expect(check).toContain('verifiedRemote?.id === data.id');
    expect(check).toContain('verifiedRemote?.plan_id === planId');
    expect(check).toContain("verifiedRemote?.custom_id === user.id + ':' + sku");
    expect(check).toContain("verifiedRemote?.status !== 'APPROVAL_PENDING'");
    expect(check).toContain("code: 'PAYPAL_CHECKOUT_UNCERTAIN'");
    expect(check).toContain('attempt < 3');
    expect(check).toContain('AbortSignal.timeout(5000)');
    expect(check).not.toContain("method: 'POST'");
    expect(check).toContain("checkoutStage === 'verify_created_subscription'");
  });
});
