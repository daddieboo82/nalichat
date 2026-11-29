// Aggregate only: never persist agreement IDs, customer IDs or provider payloads.
export function summarizeReconciliation(checked: number, results: any[]) {
  const count = (predicate: (row: any) => boolean) => results.filter(predicate).length;
  return {
    checked,
    updated: count(r => r.result === 'updated'),
    activated: count(r => r.result === 'updated' && r.status === 'active'),
    awaiting_approval: count(r => r.result === 'unchanged' && r.paypalStatus === 'APPROVAL_PENDING'),
    lookup_failed: count(r => r.result === 'paypal_lookup_failed'),
    not_found: count(r => r.result === 'paypal_lookup_failed' && r.httpStatus === 404),
    identity_review: count(r => r.result === 'identity_review_required'),
    check_failed: count(r => r.result === 'agreement_check_failed'),
    missing_id: count(r => r.result === 'missing_agreement_id'),
    other_unchanged: count(r => r.result === 'unchanged' && r.paypalStatus !== 'APPROVAL_PENDING'),
    payment_observed: count(r => r.paymentObserved === true),
  };
}
