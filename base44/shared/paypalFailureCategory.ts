// Unknown or absent provider reasons remain unspecified. Never persist raw text.
export const PAYMENT_FAILURE_CATEGORIES = new Set([
  'funding_declined', 'insufficient_funds', 'expired_instrument',
  'payer_action_required', 'instrument_unavailable', 'unspecified',
]);
export function paypalPaymentFailureCategory(event: any): string | undefined {
  if (event?.event_type !== 'BILLING.SUBSCRIPTION.PAYMENT.FAILED') return undefined;
  const resource = event.resource;
  const candidates = [resource?.failure_reason, resource?.reason_code,
    resource?.status_details?.reason, resource?.billing_info?.last_failed_payment?.reason_code];
  const codes: Record<string, string> = {
    INSTRUMENT_DECLINED: 'funding_declined', PAYER_CANNOT_PAY: 'funding_declined',
    INSUFFICIENT_FUNDS: 'insufficient_funds', CARD_EXPIRED: 'expired_instrument',
    PAYER_ACTION_REQUIRED: 'payer_action_required', PAYMENT_SOURCE_DECLINED: 'funding_declined',
    INVALID_PAYMENT_SOURCE: 'instrument_unavailable',
  };
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const code = candidate.trim().toUpperCase();
    if (Object.prototype.hasOwnProperty.call(codes, code)) return codes[code];
  }
  return 'unspecified';
}
