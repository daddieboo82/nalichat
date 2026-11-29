import { it, expect, vi } from 'vitest';
import { referralRewardCandidate, queueReferralReward } from '../../base44/shared/creatorReferralReward.ts';
const now=Date.parse('2026-11-29T12:00:00Z');
const inviter={id:'111111111111111111111111',onboarding_completed:true,role:'user'};
const member={id:'222222222222222222222222',onboarding_completed:true,role:'user',created_date:'2026-11-26T00:00:00Z'};
const row={referrer_id:inviter.id,referred_id:member.id,status:'attributed',created_date:'2026-11-26T01:00:00Z'};
const post={id:'333333333333333333333333',creator_id:member.id,created_date:'2026-11-27T00:00:00Z',file_url:'https://fixture.invalid/audio.wav'};
it('requires qualifying attributed publication and a 24-hour waiting period',()=>{
 expect(referralRewardCandidate(row,inviter,member,post,now)).toBe(true);
 for(const p of [{creator_id:inviter.id},{file_url:'blob:local'},{created_date:'2026-11-29T11:00:00Z'},{created_date:'2026-11-25T00:00:00Z'}]) expect(referralRewardCandidate(row,inviter,member,{...post,...p},now)).toBe(false);
 expect(referralRewardCandidate(row,inviter,{...member,is_banned:true},post,now)).toBe(false);
});
it('queues one pending reward and never mutates user XP',async()=>{
 const records=new Map();
 const entities={CreatorReferralReward:{create:vi.fn(async r=>{if(records.has(r.id))throw Error('duplicate');records.set(r.id,r)}),get:vi.fn(async id=>records.get(id))},User:{update:vi.fn()}};
 expect(await queueReferralReward(entities,row,inviter,member,post,now)).toEqual({queued:true});
 expect(await queueReferralReward(entities,row,inviter,member,post,now)).toEqual({queued:false,duplicate:true});
 expect(records.size).toBe(1);
 expect(entities.User.update).not.toHaveBeenCalled();
});

import { reviewCreatorReferralBatch } from '../../base44/shared/creatorReferralReward.ts';
it('reviews only the authenticated inviter and queues no duplicate XP',async()=>{
 const records=new Map();
 const entities={CreatorReferral:{filter:vi.fn(async()=>[row,row,{...row,referrer_id:member.id}])},User:{get:vi.fn(async()=>member),update:vi.fn()},ArtPost:{filter:vi.fn(async()=>[post])},CreatorReferralReward:{create:vi.fn(async r=>{if(records.has(r.id))throw Error('duplicate');records.set(r.id,r)}),get:vi.fn(async id=>records.get(id))}};
 expect(await reviewCreatorReferralBatch(entities,inviter,now)).toEqual({queued:1,pending:1,nextOffset:null});
 expect(await reviewCreatorReferralBatch(entities,inviter,now)).toEqual({queued:0,pending:1,nextOffset:null});
 expect(entities.CreatorReferral.filter).toHaveBeenCalledWith({referrer_id:inviter.id},'id',20,0);
 expect(entities.User.update).not.toHaveBeenCalled();
 await expect(reviewCreatorReferralBatch(entities,{...inviter,is_banned:true},now)).rejects.toThrow();
});
