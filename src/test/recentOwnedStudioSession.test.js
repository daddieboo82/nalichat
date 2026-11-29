import { it, expect, vi } from 'vitest';
import { recentOwnedStudioSession } from '@/lib/recentOwnedStudioSession';
const track={audioUrl:'https://fixture.invalid/take.wav'};
const project=(id,owner,date,tracks=[track])=>({id,owner_id:owner,title:id,studio_state:{saved_at:date,tracks}});
it('returns only the latest owned saved audio session, ignoring foreign, blank and transient projects',async()=>{
 const entity={filter:vi.fn().mockResolvedValue([project('foreign','b','2026-11-28'),project('blank','a','2026-11-28',[]),project('blob','a','2026-11-28',[{audioUrl:'blob:abc'}]),project('old','a','2026-11-20'),project('recent','a','2026-11-27',[{playlists:[track]}])])};
 expect(await recentOwnedStudioSession(entity,'a')).toEqual({id:'recent',title:'recent'});
 expect(entity.filter).toHaveBeenCalledWith({owner_id:'a'},'-updated_date',25);
});
it('does not query anonymously or show foreign sessions',async()=>{const entity={filter:vi.fn().mockResolvedValue([project('foreign','b','2026-11-28')])};expect(await recentOwnedStudioSession(entity,null)).toBeNull();expect(entity.filter).not.toHaveBeenCalled();expect(await recentOwnedStudioSession(entity,'a')).toBeNull();});
