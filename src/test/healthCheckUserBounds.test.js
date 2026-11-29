// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';

async function readText(path) {
  return readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
}

describe('health-check user scan bounds', () => {
  it('paginates account counts, subscription counts, and admin recipients', async () => {
    const source = await readText('base44/functions/naliHealthCheck/entry.ts');

    expect(source).toContain("listAllRows(base44.asServiceRole.entities.User, {}, '-created_date')");
    expect(source).toContain("listAllRows(base44.asServiceRole.entities.Subscription, {}, '-created_date')");
    expect(source).toContain('async function listAllRows(');
    expect(source).toContain("{ role: 'admin' }");
    expect(source).toContain('for (let skip = 0; ; skip += pageSize)');
    expect(source).not.toContain('User.list()');
    expect(source).not.toContain("users.filter(u => u.role === 'admin')");
  });

  it('keeps scheduled health checks timezone-aware and tightly authorized', async () => {
    const source = await readText('base44/functions/naliHealthCheck/entry.ts');
    const workflow = JSON.parse(await readText('base44/workflows/Nali Weekly Health Check.jsonc'));

    expect(source).toContain("const SCHEDULE_TIME_ZONE = 'America/New_York'");
    expect(source).toContain("base44.auth.me().catch(() => null)");
    expect(source).toContain("'nali-health-scheduler'");
    expect(source).toContain("'scheduled_health_check'");
    expect(source).toMatch(/'scheduled_health_check',\s*1/);
    expect(source).toContain("values.weekday === 'Sun'");
    expect(source).toContain('Number(values.hour) === 4');

    expect(workflow.trigger.config.cron_expression).toBe('0 4 * * 0');
    expect(workflow.trigger.config.timezone).toBe('America/New_York');
  });
});
