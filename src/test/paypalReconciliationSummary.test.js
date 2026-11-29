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
