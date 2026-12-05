import { createClientFromRequest } from 'npm:@base44/sdk@0.8.48';
import { secrets } from 'base44:runtime';
import { merchantDiagnostics } from '../../shared/paypalMerchantDiagnostics.ts';
import { summarizeReconciliation } from '../../shared/paypalReconciliationSummary.ts';
import { validWorkflowKey } from '../../shared/workflowAuth.ts';
import { paypalPeriodEndForStatus, resolvePayPalSubscriptionStatus } from '../../shared/paypalSubscription.ts';

const WORKFLOW_KEY_SHA256 = '323252dba547287b9145ee4298f77c69f5f454b1e1457a59822d31fadbb608f1';

function apiBase() {
  return (secrets.get('PAYPAL_ENVIRONMENT') || 'live').toLowerCase() === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';
}

async function accessToken() {
  const id = secrets.get('PAYPAL_CLIENT_ID');
  const secret = secrets.get('PAYPAL_CLIENT_SECRET');
  if (!id || !secret) throw new Error('PayPal credentials are not configured');
  const response = await fetch(apiBase() + '/v1/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + btoa(id + ':' + secret),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error('PayPal authentication failed');
  return String(data.access_token);
}

function localStatus(remoteStatus: unknown) {
  const status = String(remoteStatus || '').toUpperCase();
  if (status === 'ACTIVE') return 'active';
  if (status === 'CANCELLED' || status === 'EXPIRED') return 'canceled';
  if (status === 'SUSPENDED') return 'unpaid';
  return null;
}

Deno.serve(async (req) => {
  let summaryEntity: any = null;
  let source = 'scheduled';
  const started = Date.now();
  const saveSummary = async (outcome: string, counts: Record<string, unknown> = {}) => {
    if (!summaryEntity) return false;
    try { await summaryEntity.create({ outcome, source, finished_at: new Date().toISOString(), ...counts }); return true; }
    catch { console.warn('PayPal reconciliation summary write failed'); return false; }
  };
  try {
    if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const user = await base44.auth.me().catch(() => null);
    const workflowAuthorized = await validWorkflowKey(body?.workflow_key, WORKFLOW_KEY_SHA256);
    if (!workflowAuthorized && user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    source = workflowAuthorized ? 'scheduled' : 'admin';
    summaryEntity = base44.asServiceRole.entities.PayPalReconciliationSummary;
    const token = await accessToken();
    const pending = await base44.asServiceRole.entities.Subscription.filter(
      { provider: 'paypal', status: 'pending' },
      '-created_date',
      500,
    );

    const results = [];
    for (const subscription of pending) {
      const subscriptionId = String(subscription.subscription_id || '');
      try {
      if (!subscriptionId) { results.push({ result: 'missing_agreement_id' }); continue; }
      const response = await fetch(
        apiBase() + '/v1/billing/subscriptions/' + encodeURIComponent(subscriptionId),
        { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } },
      );
      if (!response.ok) {
        results.push({ subscriptionId, result: 'paypal_lookup_failed', httpStatus: response.status });
        continue;
      }
      const remote = await response.json();
      // Verify the exact customer and plan before activating an APPROVED
      // agreement or applying any status to a NaliChat entitlement.
      const expectedEnvironment = (secrets.get('PAYPAL_ENVIRONMENT') || 'live').toLowerCase();
      const expectedCustomer = subscription.user_id && subscription.sku
        ? subscription.user_id + ':' + subscription.sku : '';
      if (
        remote?.id !== subscriptionId ||
        !expectedCustomer ||
        remote?.custom_id !== expectedCustomer ||
        !subscription.paypal_plan_id ||
        remote?.plan_id !== subscription.paypal_plan_id ||
        subscription.paypal_environment !== expectedEnvironment
      ) {
        console.error('PayPal reconciliation binding mismatch', { subscriptionRecordId: subscription.id });
        results.push({ subscriptionId, result: 'identity_review_required' });
        continue;
      }
      const remoteStatus = await resolvePayPalSubscriptionStatus(apiBase(), token, subscriptionId, remote);
      const status = localStatus(remoteStatus);
      if (!status) {
        results.push({ subscriptionId, result: 'unchanged', paypalStatus: remoteStatus || remote?.status || null, paymentObserved: Boolean(remote?.billing_info?.last_payment?.time) });
        continue;
      }

      const update: Record<string, unknown> = { status };
      const periodEnd = paypalPeriodEndForStatus(status, remote?.billing_info?.next_billing_time);
      if (periodEnd !== undefined) update.current_period_end = periodEnd;
      if (status === 'canceled') update.cancel_at_period_end = false;
      await base44.asServiceRole.entities.Subscription.update(subscription.id, update);
      results.push({ subscriptionId, result: 'updated', status, paypalStatus: remote?.status || null, paymentObserved: Boolean(remote?.billing_info?.last_payment?.time) });
      } catch (error) {
        // A transient PayPal failure or a single record-update error must not
        // abort reconciliation for the remaining pending agreements.
        console.error('PayPal agreement reconciliation failed', {
          subscriptionRecordId: subscription.id,
          error,
        });
        results.push({ subscriptionId, result: 'agreement_check_failed' });
      }
    }

    const summary = summarizeReconciliation(pending.length, results);
    // Probe at most once per UTC hour, only when pending lookups are all 404.
    // Diagnostic errors must not change the reconciliation outcome.
    if (summary.checked > 0 && summary.not_found === summary.checked && new Date().getUTCMinutes() < 15) {
      try {
        const active = await base44.asServiceRole.entities.Subscription.filter(
          { provider: 'paypal', status: 'active' }, '-created_date', 10,
        );
        const environment = (secrets.get('PAYPAL_ENVIRONMENT') || 'live').toLowerCase();
        const reference = active.find((row: any) => row.paypal_environment === environment && row.subscription_id && row.paypal_plan_id && row.user_id && row.sku);
        const diagnostics = await merchantDiagnostics(
          path => fetch(apiBase() + path, { method: 'GET', headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: AbortSignal.timeout(5000) }),
          {
            plans: [
              { id: secrets.get('PAYPAL_PREMIUM_MONTHLY_PLAN_ID') || '', amount: 7.99, interval: 'MONTH' },
              { id: secrets.get('PAYPAL_PREMIUM_YEARLY_PLAN_ID') || '', amount: 59.99, interval: 'YEAR' },
              { id: secrets.get('PAYPAL_PREMIUM_PLUS_MONTHLY_PLAN_ID') || '', amount: 14.99, interval: 'MONTH' },
              { id: secrets.get('PAYPAL_PREMIUM_PLUS_YEARLY_PLAN_ID') || '', amount: 99.99, interval: 'YEAR' },
            ],
            webhookId: secrets.get('PAYPAL_WEBHOOK_ID') || '',
            webhookUrl: secrets.get('PAYPAL_WEBHOOK_URL') || 'https://nalichat.base44.app/functions/paypalWebhook',
            reference,
          },
        );
        Object.assign(summary, diagnostics);
      } catch { console.warn('PayPal merchant diagnostic unavailable'); }
    }
    const summaryRecorded = await saveSummary('completed', summary);
    console.info('PayPal reconciliation aggregate', { ...summary, summaryRecorded, durationMs: Date.now() - started });
    return Response.json({
      success: true,
      summaryRecorded,
      action: 'reconcile_pending_paypal',
      checked: pending.length,
      updated: results.filter((x) => x.result === 'updated').length,
      results,
    });
  } catch (error) {
    await saveSummary('failed');
    console.error('reconcilePendingPayPal error', error);
    return Response.json({ error: 'PayPal reconciliation failed' }, { status: 500 });
  }
});
