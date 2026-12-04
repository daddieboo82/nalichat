import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';

describe('PayPal webhook delivery diagnostics', () => {
  it('recognizes wildcard PayPal webhook subscriptions', async () => {
    const setup = await readFile('base44/functions/setupPayPalWebhook/entry.ts', 'utf8');
    expect(setup).toContain("!subscribed.has('*') && !subscribed.has(name)");
  });

  it('alerts the admin when the verified local ledger is empty without claiming a provider failure', async () => {
    const panel = await readFile('src/components/admin/NaliMaintenancePanel.jsx', 'utf8');
    expect(panel).toContain('paypalAudit.webhookLedgerCount === 0');
    expect(panel).toContain('This does not prove delivery failed.');
    expect(panel).toContain('check PayPal delivery history');
  });
});


describe('PayPal subscription lookup recovery', () => {
  // Extract the isolated read-only helper so the webhook server and live
  // credentials are never initialized by these tests.
  async function helper(fetchImpl) {
    const source = await readFile('base44/functions/paypalWebhook/entry.ts', 'utf8');
    const start = source.indexOf('async function lookupSubscriptionWithRetry(');
    const end = source.indexOf('// The subscription plan IDs', start);
    const code = source.slice(start, end)
      .replace('url: string, token: string', 'url, token')
      .replace(': Promise<Response>', '');
    return new Function('fetch', 'setTimeout', code + '\nreturn lookupSubscriptionWithRetry;')(
      fetchImpl, (resolve) => resolve(),
    );
  }
  it('recovers a temporary server failure with read-only GET requests', async () => {
    const calls = [];
    const lookup = await helper(async (url, init) => {
      calls.push(init.method);
      return new Response(null, { status: calls.length === 1 ? 503 : 200 });
    });
    expect((await lookup('https://example.invalid/subscription', 'test')).status).toBe(200);
    expect(calls).toEqual(['GET', 'GET']);
  });
  it('does not retry authentication, missing agreement or throttling responses', async () => {
    for (const status of [401, 403, 404, 429]) {
      let calls = 0;
      const lookup = await helper(async () => { calls++; return new Response(null, { status }); });
      expect((await lookup('https://example.invalid/subscription', 'test')).status).toBe(status);
      expect(calls).toBe(1);
    }
  });
  it('bounds network retries at three attempts', async () => {
    let calls = 0;
    const lookup = await helper(async () => { calls++; throw new Error('network'); });
    await expect(lookup('https://example.invalid/subscription', 'test')).rejects.toThrow('PayPal subscription lookup network failure');
    expect(calls).toBe(3);
  });
  it('records the numeric HTTP status without storing the provider response', async () => {
    const source = await readFile('base44/functions/paypalWebhook/entry.ts', 'utf8');
    expect(source).toContain('Unable to verify PayPal subscription identity (HTTP ${lookup.status})');
  });
});
