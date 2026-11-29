import { describe,it,expect } from 'vitest';
import { readFile } from 'node:fs/promises';
describe('customer recovery instructions',()=>{
  it('distinguishes inaccessible agreements without interpreting them as closed',async()=>{
    const s=await readFile('base44/functions/getMyPendingPayPalStatus/entry.ts','utf8');
    expect(s).toContain("if (response.status === 404) reason = 'agreement_not_found'");
    expect(s).toContain("let status = 'review_required'");
    expect(s).toContain("results.push({ status, reason })");
    expect(s).not.toContain('Subscription.update');
  });
  it('keeps account-scoped failures visible and instructs customers not to retry payment',async()=>{
    const s=await readFile('src/components/settings/SubscriptionSettings.jsx','utf8');
    expect(s).toContain('pendingFailure?.userId === user?.id');
    expect(s).toContain('result.reason === "agreement_not_found"');
    expect(s).toContain('does not prove it was canceled or unpaid');
  });
});
