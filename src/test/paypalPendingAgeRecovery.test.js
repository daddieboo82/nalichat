import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
it('keeps pending live agreements visible regardless of age', async () => {
 const s = await readFile('base44/functions/checkSubscriptionStatus/entry.ts','utf8');
 const guard = s.slice(s.indexOf('const hasPending ='),s.indexOf('const hasLiveSubscriptionNow'));
 expect(guard).toContain("subscription.status !== 'pending'");
 expect(guard).not.toContain('created_date');
 expect(s).not.toContain('pendingCutoff');
});
it('preserves inaccessible agreements and blocks replacement checkout', async () => {
 const s = await readFile('base44/functions/createPayPalSubscription/entry.ts','utf8');
 expect(s).not.toContain('ABANDONED_PENDING_MS');
 const lookup = s.slice(s.indexOf('if (lookup.status === 404'),s.indexOf('if (!lookup.ok)'));
 expect(lookup).toContain('PAYPAL_AGREEMENT_RECONCILIATION_REQUIRED');
 expect(lookup).toContain('return Response.json');
 expect(lookup).not.toContain('releaseAbandoned');
 expect(lookup).not.toContain('continue;');
 expect(s).toContain("['CANCELLED', 'EXPIRED'].includes(providerStatus)");
});
it('blocks approval resume when any previous agreement is inaccessible or suspended', async () => {
 const s = await readFile('base44/functions/resumePendingPayPal/entry.ts','utf8');
 const lookup = s.slice(s.indexOf('if (response.status === 404'),s.indexOf("return Response.json({ error: 'Unable to verify"));
 expect(lookup).toContain('PAYPAL_AGREEMENT_RECONCILIATION_REQUIRED');
 expect(lookup).not.toContain('continue;');
 expect(s).not.toContain("remote.status === 'SUSPENDED'");
 expect(s).toContain("remote.status !== 'APPROVAL_PENDING'");
});
