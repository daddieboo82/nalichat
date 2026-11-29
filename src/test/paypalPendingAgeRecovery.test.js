import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
it('keeps pending live agreements visible regardless of age', async () => {
 const s = await readFile('base44/functions/checkSubscriptionStatus/entry.ts','utf8');
 const guard = s.slice(s.indexOf('const hasPending ='),s.indexOf('const hasLiveSubscriptionNow'));
 expect(guard).toContain("subscription.status !== 'pending'");
 expect(guard).not.toContain('created_date');
 expect(s).not.toContain('pendingCutoff');
});
it('never replaces an old or unverified agreement solely because of age or a provider lookup error', async () => {
 const s = await readFile('base44/functions/createPayPalSubscription/entry.ts','utf8');
 expect(s).not.toContain('ABANDONED_PENDING_MS');
 const lookup = s.slice(s.indexOf('if (lookup.status === 404'),s.indexOf('if (!lookup.ok)'));
 expect(lookup).toContain('PAYPAL_AGREEMENT_RECONCILIATION_REQUIRED');
 expect(lookup).not.toContain('releaseAbandoned');
 expect(s.match(/await releaseAbandoned\(prior\)/g)).toHaveLength(1);
 expect(s).toContain("['CANCELLED', 'EXPIRED'].includes(providerStatus)");
});
