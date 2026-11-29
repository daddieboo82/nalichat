import { describe,it,expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { paypalPaymentFailureCategory } from '../../base44/shared/paypalFailureCategory.ts';
describe('bounded PayPal payment failure diagnostics',()=>{
  const event = resource => ({event_type:'BILLING.SUBSCRIPTION.PAYMENT.FAILED',resource});
  it('maps recognized codes but never stores raw text',()=>{
    expect(paypalPaymentFailureCategory(event({reason_code:'INSUFFICIENT_FUNDS'}))).toBe('insufficient_funds');
    expect(paypalPaymentFailureCategory(event({status_details:{reason:'INSTRUMENT_DECLINED'}}))).toBe('funding_declined');
    expect(paypalPaymentFailureCategory(event({failure_reason:'private payment details'}))).toBe('unspecified');
    expect(paypalPaymentFailureCategory(event({reason_code:'__proto__'}))).toBe('unspecified');
    expect(paypalPaymentFailureCategory(event({}))).toBe('unspecified');
    expect(paypalPaymentFailureCategory({event_type:'PAYMENT.SALE.COMPLETED'})).toBeUndefined();
  });
  it('captures categories only after signature verification',async()=>{
    const s=await readFile('base44/functions/paypalWebhook/entry.ts','utf8');
    expect(s.indexOf('paypalPaymentFailureCategory(event)')).toBeGreaterThan(s.indexOf('if (!verified)'));
    expect(s).toContain('...failureDiagnostic');
    const audit=await readFile('base44/functions/getPendingPayPalAudit/entry.ts','utf8');
    expect(audit).toContain('PAYMENT_FAILURE_CATEGORIES.has(row.payment_failure_category)');
  });
});
