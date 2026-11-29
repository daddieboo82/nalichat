import { isBase44EntityId } from './workflowEvents.ts';

export function referralEligible(user: any, inviter: any, now = Date.now()) {
  if (!isBase44EntityId(user?.id) || !isBase44EntityId(inviter?.id)) return false;
  if (user.id === inviter.id || user.is_banned || inviter.is_banned) return false;
  if (user.role === 'admin' || inviter.role === 'admin') return false;
  if (user.onboarding_completed === true || inviter.onboarding_completed !== true) return false;
  const created = Date.parse(user.created_date || '');
  return Number.isFinite(created) && created <= now && now - created <= 24 * 60 * 60 * 1000;
}

export async function claimReferral(entities: any, user: any, inviter: any, now = Date.now()) {
  if (!referralEligible(user, inviter, now)) return { accepted: false };
  const id = 'creator_referral_' + user.id;
  try {
    await entities.CreatorReferral.create({ id, referrer_id: inviter.id, referred_id: user.id, status: 'attributed' });
    return { accepted: true };
  } catch (error) {
    const existing = await entities.CreatorReferral.get(id).catch(() => null);
    if (existing?.referred_id === user.id) return { accepted: existing.referrer_id === inviter.id };
    throw error;
  }
}
