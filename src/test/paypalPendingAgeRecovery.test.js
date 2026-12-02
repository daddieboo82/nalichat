import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
it('keeps pending live agreements visible regardless of age', async () => {
 const s = await readFile('base44/functions/checkSubscriptionStatus/entry.ts','utf8');
 const guard = s.slice(s.indexOf('const hasPending ='),s.indexOf('const hasLiveSubscriptionNow'));
 expect(guard).toContain("subscription.status !== 'pending'");
 expect(guard).not.toContain('created_date');
 expect(s).not.toContain('pendingCutoff');
});
it('retires an agreement the current merchant cannot see instead of blocking checkout permanently', async () => {
 const s = await readFile('base44/functions/createPayPalSubscription/entry.ts','utf8');
 expect(s).not.toContain('ABANDONED_PENDING_MS');
 const lookup = s.slice(s.indexOf('if (lookup.status === 404'),s.indexOf('if (!lookup.ok)'));
 // A 404/400 means the agreement was created under a different PayPal
 // merchant. These credentials can never bill, activate or cancel it, so
 // blocking would strand the account with no way to ever subscribe again.
 expect(lookup).toContain('await releaseAbandoned(prior)');
 expect(lookup).toContain('continue');
 expect(lookup).not.toContain('PAYPAL_AGREEMENT_RECONCILIATION_REQUIRED');
 expect(s).toContain("['CANCELLED', 'EXPIRED'].includes(providerStatus)");
});