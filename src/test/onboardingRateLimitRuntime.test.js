// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { consumeHourlyLimit } from '../../base44/shared/rateLimit.ts';

function store() {
  const rows = new Map();
  const api = {
    create: vi.fn(async row => {
      if (rows.has(row.id)) throw new Error('duplicate');
      rows.set(row.id, {...row});
    }),
    updateMany: vi.fn(async (query, patch) => {
      const row = rows.get(query.id);
      if (!row || row.count >= query.count.$lt) return {updated: 0};
      row.count += patch.$inc.count;
      return {updated: 1};
    }),
    get: vi.fn(async id => rows.get(id)),
  };
  return {UsageRateLimit: api};
}
describe('onboarding hourly rate limiter runtime', () => {
  it('allows the first attempt and caps subsequent attempts', async () => {
    const entities = store();
    expect(await consumeHourlyLimit(entities, 'test-a', 'onboarding_complete', 2)).toMatchObject({allowed:true,count:1});
    expect(await consumeHourlyLimit(entities, 'test-a', 'onboarding_complete', 2)).toMatchObject({allowed:true,count:2});
    expect(await consumeHourlyLimit(entities, 'test-a', 'onboarding_complete', 2)).toMatchObject({allowed:false,count:2});
  });
  it('keeps different accounts isolated', async () => {
    const entities = store();
    await consumeHourlyLimit(entities, 'test-a', 'onboarding_complete', 1);
    expect(await consumeHourlyLimit(entities, 'test-b', 'onboarding_complete', 1)).toMatchObject({allowed:true,count:1});
  });
  it('does not overshoot the cap with simultaneous requests', async () => {
    const entities = store();
    const results = await Promise.all(Array.from({length:30}, () => consumeHourlyLimit(entities,'test-a','onboarding_complete',20)));
    expect(results.filter(r => r.allowed)).toHaveLength(20);
  });
  it('fails closed if both database write operations fail', async () => {
    const entities = store();
    entities.UsageRateLimit.create.mockRejectedValue(new Error('unavailable'));
    entities.UsageRateLimit.updateMany.mockRejectedValue(new Error('unavailable'));
    await expect(consumeHourlyLimit(entities,'test-a','onboarding_complete',20)).rejects.toThrow('unavailable');
  });
});
