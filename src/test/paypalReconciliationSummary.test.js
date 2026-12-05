import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { summarizeReconciliation } from '../../base44/shared/paypalReconciliationSummary.ts';
describe('aggregate reconciliation summary', () => {
  it('counts outcomes without storing agreement or customer identifiers', () => {
    const result = summarizeReconciliation(5, [
      { result:'updated',status:'active',subscriptionId:'private',paymentObserved:true },
      { result:'unchanged',paypalStatus:'APPROVAL_PENDING' },
      { result:'paypal_lookup_failed',httpStatus:404 },
      { result:'identity_review_required' },
      { result:'missing_agreement_id' },
    ]);
    expect(result).toMatchObject({checked:5,updated:1,activated:1,awaiting_approval:1,lookup_failed:1,not_found:1,identity_review:1,missing_id:1,payment_observed:1});
    expect(JSON.stringify(result)).not.toContain('private');
  });
  it('restricts the history to admins and keeps both function sources identical', async () => {
    const schema=JSON.parse(await readFile('base44/entities/PayPalReconciliationSummary.jsonc','utf8'));
    expect(schema.rls.read.user_condition.role).toBe('admin');
    const a=await readFile('base44/functions/reconcilePendingPayPal/entry.ts','utf8');
    expect(a).toBe(await readFile('base44/functions/reconcilePendingPayPal/main.ts','utf8'));
    expect(a).toContain("await saveSummary('completed', summary)");
    expect(a).toContain("await saveSummary('failed')");
    expect(a.indexOf('summaryEntity = base44.asServiceRole.entities.PayPalReconciliationSummary')).toBeGreaterThan(a.indexOf("user?.role !== 'admin'"));
  });
});

import { merchantDiagnostics } from '../../base44/shared/paypalMerchantDiagnostics.ts';
it('records bounded read-only merchant outcomes without leaking provider identifiers', async () => {
  const paths = [];
  const r = await merchantDiagnostics(async path => {
    paths.push(path);
    return new Response(null, { status: 404 });
  }, { plans: [{ id: 'private-plan', amount: 7.99, interval: 'MONTH' }], webhookId: 'private-hook', webhookUrl: 'https://example.com', reference: { subscription_id: 'private-agreement' } });
  expect(paths).toHaveLength(3);
  expect(r).toEqual({ merchant_auth: 'verified', merchant_plan_states: 'http_404', merchant_webhook_state: 'http_404', merchant_reference_state: 'http_404' });
  expect(JSON.stringify(r)).not.toContain('private');
});
