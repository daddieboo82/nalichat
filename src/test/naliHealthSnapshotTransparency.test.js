import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';

describe('Nali health snapshot transparency', () => {
  it('reports sample truncation and paginates admin recipients', async () => {
    const s = await readFile('base44/functions/naliHealthCheck/entry.ts', 'utf8');
    expect(s).toContain('npm:@base44/sdk@0.8.44');
    expect(s).toContain('async function listAllRows(');
    expect(s).toContain("{ role: 'admin' }");
    expect(s).toContain('const snapshotTruncated = {');
    expect(s).toContain('const partialSnapshot = Object.values(snapshotTruncated).some(Boolean)');
    expect(s).toContain('lightweight recent-record sample, not a full-database audit');
    expect(s).toContain('partialSnapshot,');
    expect(s).toContain('snapshotTruncated,');
  });
});

describe('deterministic weekly metrics', () => {
  it('separates totals from active PayPal records and does not generate factual counts with AI', async () => {
    const s = await readFile('base44/functions/naliHealthCheck/entry.ts', 'utf8');
    expect(s).toContain('Subscription records (all statuses, paginated)');
    expect(s).toContain("subscriptions.filter(s => s.status === 'active')");
    expect(s).toContain("active.filter(s => s.provider === 'paypal')");
    expect(s).toContain('Database status is not independent PayPal payment verification');
    expect(s).toContain("users.filter(u => u.role !== 'admin')");
    expect(s).toContain('Reminder timestamps do not establish email delivery');
    expect(s).not.toContain('InvokeLLM(');
  });
});
