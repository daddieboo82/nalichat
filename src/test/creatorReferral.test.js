import { describe, it, expect, vi } from 'vitest';
import { referralEligible, claimReferral } from '../../base44/shared/creatorReferral.ts';
const now = Date.parse('2026-11-29T12:00:00Z');
const user = {id:'111111111111111111111111',created_date:new Date(now-1000).toISOString(),role:'user',onboarding_completed:false};
const inviter = {id:'222222222222222222222222',role:'user',onboarding_completed:true};
describe('creator referral attribution',()=>{
 it('limits claims to recent incomplete accounts and eligible inviters',()=>{
 expect(referralEligible(user,inviter,now)).toBe(true);
 for(const patch of [{id:inviter.id},{onboarding_completed:true},{is_banned:true},{role:'admin'},{created_date:new Date(now-86400001).toISOString()}]) expect(referralEligible({...user,...patch},inviter,now)).toBe(false);
 expect(referralEligible(user,{...inviter,onboarding_completed:false},now)).toBe(false);
 });
 it('accepts the first claim, permits idempotent retries, and refuses reassignment',async()=>{
 const rows=new Map();
 const entity={create:vi.fn(async row=>{if(rows.has(row.id))throw Error('duplicate');rows.set(row.id,row);return row}),get:vi.fn(async id=>rows.get(id))};
 const entities={CreatorReferral:entity};
 expect(await claimReferral(entities,user,inviter,now)).toEqual({accepted:true});
 expect(await claimReferral(entities,user,inviter,now)).toEqual({accepted:true});
 expect(await claimReferral(entities,user,{...inviter,id:'333333333333333333333333'},now)).toEqual({accepted:false});
 expect(rows.size).toBe(1);
 });
});
