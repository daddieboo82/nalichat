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

import { summarizeCreatorReferrals } from '../../base44/shared/creatorReferral.ts';
it('returns private aggregate counts and deduplicates attributed accounts',async()=>{
 const third='333333333333333333333333';
 const rows=[{referrer_id:inviter.id,referred_id:user.id,created_date:'2026-11-28T00:00:00Z'},
 {referrer_id:inviter.id,referred_id:third,created_date:'2026-11-28T00:00:00Z'}];
 const entities={CreatorReferral:{filter:vi.fn(async()=>[...rows,rows[0],{...rows[0],referrer_id:third}])},
 User:{get:vi.fn(async id=>({id,onboarding_completed:id===user.id,role:'user'}))},
 ArtPost:{filter:vi.fn(async()=>[{creator_id:user.id,file_url:'https://fixture.invalid/audio.wav',created_date:'2026-11-29T00:00:00Z'}])}};
 expect(await summarizeCreatorReferrals(entities,inviter.id)).toEqual({attributed:2,onboarded:1,activated:1});
 expect(entities.ArtPost.filter).toHaveBeenCalledTimes(1);
});

import { hasReferralSession } from '../../base44/shared/creatorReferral.ts';
it('recognizes saved audio, excludes empty, foreign, local and pre-referral sessions',()=>{
 const since=Date.parse('2026-11-28T00:00:00Z');
 const project={owner_id:user.id,studio_state:{saved_at:'2026-11-29T00:00:00Z',tracks:[{audioUrl:'https://fixture.invalid/audio.wav',duration:5}]}};
 expect(hasReferralSession(project,user.id,since)).toBe(true);
 expect(hasReferralSession({...project,owner_id:inviter.id},user.id,since)).toBe(false);
 for(const tracks of [[],[{audioUrl:'blob:local',duration:5}],[{audioUrl:'https://fixture.invalid/audio.wav',duration:0}]]) {
   expect(hasReferralSession({...project,studio_state:{...project.studio_state,tracks}},user.id,since)).toBe(false);
 }
 expect(hasReferralSession({...project,studio_state:{...project.studio_state,saved_at:'2026-11-27T00:00:00Z'}},user.id,since)).toBe(false);
});
it('counts private saved sessions without returning project data',async()=>{
 const row={referrer_id:inviter.id,referred_id:user.id,created_date:'2026-11-28T00:00:00Z'};
 const entities={CreatorReferral:{filter:vi.fn(async()=>[row,row])},User:{get:vi.fn(async()=>({...user,onboarding_completed:true}))},ArtPost:{filter:vi.fn(async()=>[])},Project:{filter:vi.fn(async()=>[{owner_id:user.id,studio_state:{saved_at:'2026-11-29T00:00:00Z',tracks:[{audioUrl:'https://fixture.invalid/audio.wav',duration:3}]}}])}};
 expect(await summarizeCreatorReferrals(entities,inviter.id)).toEqual({attributed:1,onboarded:1,activated:1});
 expect(entities.Project.filter).toHaveBeenCalledTimes(1);
});
