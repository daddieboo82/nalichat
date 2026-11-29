// Home only suggests owned, saved audio projects. Shared sessions remain in My Sessions.
export async function recentOwnedStudioSession(entity, ownerId) {
  if (!ownerId || !entity?.filter) return null;
  const projects = await entity.filter({ owner_id: ownerId }, '-updated_date', 25);
  if (!Array.isArray(projects)) return null;
  const time = p => Date.parse(p.studio_state?.saved_at || p.updated_date || p.created_date || '') || 0;
  const hasAudio = t => typeof (t?.audioUrl || t?.file_url) === 'string' && /^https:\/\//i.test(t.audioUrl || t.file_url);
  const recent = projects.filter(p => p?.owner_id === ownerId && typeof p.id === 'string' && p.id && Array.isArray(p.studio_state?.tracks) && p.studio_state.tracks.some(t => hasAudio(t) || (Array.isArray(t?.playlists) && t.playlists.some(hasAudio)))).sort((a,b) => time(b)-time(a))[0];
  return recent ? { id: recent.id, title: recent.title || 'Untitled Project' } : null;
}
