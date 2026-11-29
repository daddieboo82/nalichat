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

// A saved audio session is an engagement signal, not proof of payment or
// independently verified media ownership. Never return private project data.
export function hasReferralSession(project: any, ownerId: string, since: number) {
  if (project?.owner_id !== ownerId || !Number.isFinite(since)) return false;
  const saved = Date.parse(project.studio_state?.saved_at || '');
  if (!Number.isFinite(saved) || saved < since || saved > Date.now()) return false;
  const hasAudio = (track: any) => {
    try {
      const url = new URL(track?.audioUrl || track?.file_url || '');
      return url.protocol === 'https:' && !url.username && !url.password &&
        Number(track.duration) > 0;
    } catch { return false; }
  };
  return Array.isArray(project.studio_state?.tracks) &&
    project.studio_state.tracks.some((track: any) => hasAudio(track) ||
      (Array.isArray(track?.playlists) && track.playlists.some(hasAudio)));
}

async function hasQualifyingSession(entities: any, ownerId: string, since: number) {
  const pageSize = 100;
  for (let skip = 0; ; skip += pageSize) {
    const projects = await entities.Project.filter({owner_id: ownerId}, 'id', pageSize, skip);
    if (!Array.isArray(projects)) throw new Error('Invalid project response');
    if (projects.some(project => hasReferralSession(project, ownerId, since))) return true;
    if (projects.length < pageSize) return false;
  }
}

export async function summarizeCreatorReferrals(entities: any, ownerId: string) {
  const counts = { attributed: 0, onboarded: 0, activated: 0 };
  const seen = new Set<string>();
  const pageSize = 100;
  for (let skip = 0; ; skip += pageSize) {
    const rows = await entities.CreatorReferral.filter({referrer_id: ownerId}, 'id', pageSize, skip);
    if (!Array.isArray(rows)) throw new Error('Invalid referral response');
    for (const row of rows) {
      if (row.referrer_id !== ownerId || !isBase44EntityId(row.referred_id) ||
          row.referred_id === ownerId || seen.has(row.referred_id)) continue;
      seen.add(row.referred_id);
      const member = await entities.User.get(row.referred_id);
      if (!member || member.id !== row.referred_id || member.is_banned || member.role === 'admin') continue;
      counts.attributed++;
      if (member.onboarding_completed !== true) continue;
      counts.onboarded++;
      // Count persisted creative activity, not client analytics. Neither signal grants a reward.
      const posts = await entities.ArtPost.filter({creator_id: member.id}, '-created_date', 100);
      if (!Array.isArray(posts)) throw new Error('Invalid post response');
      const since = Date.parse(row.created_date);
      const published = posts.some((post: any) => post.creator_id === member.id && typeof post.file_url === 'string' && post.file_url.startsWith('https://') && Date.parse(post.created_date) >= since);
      if (published || await hasQualifyingSession(entities, member.id, since)) counts.activated++;
    }
    if (rows.length < pageSize) return counts;
  }
}
