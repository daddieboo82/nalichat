// @vitest-environment node
import { describe, expect, it, vi, beforeAll, afterAll } from 'vitest';
vi.mock('npm:@base44/sdk@0.8.44', () => ({ createClientFromRequest: vi.fn() }));
let handler;
beforeAll(async () => {
  vi.stubGlobal('Deno', { serve: vi.fn() });
  ({handleCompleteOnboarding: handler} = await import('../../base44/functions/completeOnboarding/entry.ts'));
});
afterAll(() => vi.unstubAllGlobals());
function setup(user = {id:'user-a'}) {
  const update = vi.fn(async (id, patch) => ({id,...patch}));
  const get = vi.fn(async () => ({id:'user-a',onboarding_completed:true}));
  const create = vi.fn(async () => ({}));
  const api = {auth:{me:vi.fn(async () => user)},asServiceRole:{entities:{User:{update,get},UsageRateLimit:{create}}}};
  const call = (body = {display_name:'Artist'}, method = 'POST') => handler(new Request('https://example.test/onboarding',{method,...(method==='POST'?{body:JSON.stringify(body)}:{})}),()=>api);
  return {call,update,get,create,api};
}
describe('onboarding handler runtime', () => {
  it('rejects non-POST before creating an authenticated client', async () => {
    const client = vi.fn();
    const response = await handler(new Request('https://example.test/onboarding'), client);
    expect(response.status).toBe(405);
    expect(client).not.toHaveBeenCalled();
  });
  it('rejects unauthenticated requests', async () => {
    const s=setup(null); expect((await s.call()).status).toBe(401); expect(s.update).not.toHaveBeenCalled();
  });
  it('rejects banned users', async () => {
    const s=setup({id:'user-a',is_banned:true}); expect((await s.call()).status).toBe(403); expect(s.update).not.toHaveBeenCalled();
  });
  it('does not overwrite completed profiles', async () => {
    const s=setup({id:'user-a',onboarding_completed:true}); expect((await s.call()).status).toBe(200); expect(s.update).not.toHaveBeenCalled();
  });
  it('writes only the authenticated profile and verifies the saved result', async () => {
    const s=setup(); const res=await s.call({display_name:' Artist ',user_id:'other',role:'admin'});
    expect(res.status).toBe(200); expect(await res.json()).toMatchObject({userId:'user-a',onboardingCompleted:true});
    expect(s.update).toHaveBeenCalledWith('user-a',{display_name:'Artist',bio:'',location:'',onboarding_completed:true});
  });
  it('rejects unconfirmed writes', async () => {
    const s=setup(); s.update.mockResolvedValue({}); s.get.mockResolvedValue({id:'user-a',onboarding_completed:false}); expect((await s.call()).status).toBe(500);
  });
  it('recovers when update returns no record but storage confirms completion', async () => {
    const s=setup(); s.update.mockResolvedValue(undefined); expect((await s.call()).status).toBe(200); expect(s.get).toHaveBeenCalledWith('user-a');
  });
  it('sanitizes database write failures', async () => {
    const s=setup(); s.update.mockRejectedValue(new Error('private detail')); const res=await s.call(); expect(res.status).toBe(500); expect(await res.json()).toEqual({error:'Could not complete onboarding'});
  });
  it('rejects invalid display names before a profile write', async () => {
    const s=setup(); expect((await s.call({display_name:' '})).status).toBe(400); expect(s.update).not.toHaveBeenCalled();
  });
});
