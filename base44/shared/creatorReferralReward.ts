import { isBase44EntityId } from './workflowEvents.ts';
export const REFERRAL_XP = 100;
export function referralRewardCandidate(row: any, inviter: any, member: any, post: any, now = Date.now()) {
  if (!isBase44EntityId(inviter?.id) || !isBase44EntityId(member?.id) || inviter.id === member.id) return false;
  if (row?.referrer_id !== inviter.id || row.referred_id !== member.id || row.status !== 'attributed') return false;
  if ([inviter,member].some(u => u.is_banned || u.role === 'admin' || u.onboarding_completed !== true || Date.parse(u.timeout_until || '') > now)) return false;
  const attributed = Date.parse(row.created_date || '');
  const created = Date.parse(member.created_date || '');
  const published = Date.parse(post?.created_date || '');
  if (![attributed,created,published].every(Number.isFinite) || attributed < created || attributed-created > 86400000 || published < attributed || now-published < 86400000) return false;
  if (post?.creator_id !== member.id || !isBase44EntityId(post?.id)) return false;
  try {
    const url = new URL(post.file_url);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}
// Queue only. No XP balance mutation until independently verified eligibility
// and an atomic credit mechanism are available.
export async function queueReferralReward(entities: any, row: any, inviter: any, member: any, post: any, now = Date.now()) {
  if (!referralRewardCandidate(row, inviter, member, post, now)) return {queued:false};
  const id = 'creator_referral_reward_' + member.id;
  try {
    await entities.CreatorReferralReward.create({id,referrer_id:inviter.id,referred_id:member.id,xp:REFERRAL_XP,status:'pending_review'});
    return {queued:true};
  } catch (error) {
    const existing = await entities.CreatorReferralReward.get(id).catch(()=>null);
    if (existing?.referred_id === member.id && existing?.referrer_id === inviter.id && existing?.xp === REFERRAL_XP && existing?.status === 'pending_review') return {queued:false,duplicate:true};
    throw error;
  }
}

// Only the authenticated inviter's own attributed referrals are considered.
// Bounded batch per request; existing records are skipped without mutation.
export async function reviewCreatorReferralBatch(entities: any, inviter: any, now = Date.now(), offset = 0) {
  if (!isBase44EntityId(inviter?.id) || inviter.is_banned || inviter.role === 'admin' || inviter.onboarding_completed !== true || Date.parse(inviter.timeout_until || '') > now) throw new Error('Ineligible inviter');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) throw new Error('Invalid offset');
  const limit = 20;
  const rows = await entities.CreatorReferral.filter({referrer_id:inviter.id},'id',limit,offset);
  if (!Array.isArray(rows)) throw new Error('Invalid referrals');
  let queued = 0, pending = 0;
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.referrer_id !== inviter.id || !isBase44EntityId(row.referred_id) || row.referred_id === inviter.id || seen.has(row.referred_id)) continue;
    seen.add(row.referred_id);
    const member = await entities.User.get(row.referred_id);
    if (member?.id !== row.referred_id || member.onboarding_completed !== true || member.is_banned) continue;
    const posts = await entities.ArtPost.filter({creator_id:member.id},'-created_date',100);
    if (!Array.isArray(posts)) throw new Error('Invalid posts');
    const post = posts.find((p:any)=>referralRewardCandidate(row,inviter,member,p,now));
    if (!post) continue;
    const result = await queueReferralReward(entities,row,inviter,member,post,now);
    if (result.queued) queued++;
    if (result.queued || result.duplicate) pending++;
  }
  return {queued,pending,nextOffset:rows.length === limit ? offset+limit : null};
}
