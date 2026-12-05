// Read-only, bounded merchant probes. Never retain IDs, URLs, credentials or payloads.
export async function merchantDiagnostics(
  get: (path: string) => Promise<Response>,
  config: { plans: Array<{ id: string; amount: number; interval: string }>; webhookId: string; webhookUrl: string; reference: any },
) {
  async function probe(path: string, validate: (data: any) => boolean): Promise<string> {
    try {
      const res = await get(path);
      if (!res.ok) return 'http_' + res.status;
      return validate(await res.json()) ? 'verified' : 'mismatch';
    } catch { return 'request_failed'; }
  }
  const planStates = await Promise.all(config.plans.map(p => p.id
    ? probe('/v1/billing/plans/' + encodeURIComponent(p.id), data => {
      const cycle = data?.billing_cycles?.find((c: any) => c.tenure_type === 'REGULAR');
      return data?.id === p.id && data?.status === 'ACTIVE' &&
        cycle?.pricing_scheme?.fixed_price?.currency_code === 'USD' &&
        Number(cycle?.pricing_scheme?.fixed_price?.value) === p.amount &&
        cycle?.frequency?.interval_unit === p.interval && cycle?.frequency?.interval_count === 1;
    }) : Promise.resolve('missing')));
  const webhook = config.webhookId ? await probe('/v1/notifications/webhooks/' + encodeURIComponent(config.webhookId),
    data => data?.id === config.webhookId && data?.url === config.webhookUrl) : 'missing';
  const r = config.reference;
  const reference = r?.subscription_id ? await probe('/v1/billing/subscriptions/' + encodeURIComponent(r.subscription_id),
    data => data?.id === r.subscription_id && data?.plan_id === r.paypal_plan_id &&
      data?.custom_id === r.user_id + ':' + r.sku && data?.status === 'ACTIVE') : 'unavailable';
  return { merchant_auth: 'verified', merchant_plan_states: planStates.join(','), merchant_webhook_state: webhook, merchant_reference_state: reference };
}
