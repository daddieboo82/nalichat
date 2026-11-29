import { describe, it, expect } from 'vitest';
import { summarizeStudioActivation } from '@/lib/studioActivationSummary';
describe('recording diagnostics', () => {
 it('counts safe reasons and matches only ordered account events', () => {
 const event = (event_name, user_id, created_date, reason) => ({event_name,user_id,created_date,metadata:{reason}});
 const result = summarizeStudioActivation([event('registration_completed','a','2026-01-01T00:00:00Z'),event('first_studio_recording','a','2026-01-01T00:04:00Z'),event('first_studio_recording','a','2026-01-01T00:10:00Z'),event('first_studio_recording','b','2026-01-01T00:00:00Z'),event('registration_completed','b','2026-01-01T00:01:00Z'),event('studio_mic_requested','a'),event('studio_mic_failed','a',null,'permission_denied'),event('studio_capture_failed','a',null,'unexpected private text')]);
 expect(result.matchedAccounts).toBe(1);expect(result.medianMinutes).toBe(4);expect(result.counts.studio_mic_requested).toBe(1);expect(result.failures).toEqual({permission_denied:1,other:1});
 });
 it('does not invent a duration when accounts cannot be linked',()=>expect(summarizeStudioActivation([]).medianMinutes).toBeNull());
 it('separates save attempts, confirmed saves, failures and stale snapshots',()=>{
 const result = summarizeStudioActivation([
 {event_name:'studio_audio_save_attempted'}, {event_name:'studio_audio_session_saved'},
 {event_name:'studio_audio_save_failed',metadata:{reason:'audio_upload'}},
 {event_name:'studio_audio_save_failed',metadata:{reason:'private message'}},
 {event_name:'studio_audio_save_incomplete',metadata:{reason:'newer_edits'}}]);
 expect(result.counts.studio_audio_save_attempted).toBe(1);
 expect(result.counts.studio_audio_session_saved).toBe(1);
 expect(result.counts.studio_audio_save_failed).toBe(2);
 expect(result.counts.studio_audio_save_incomplete).toBe(1);
 expect(result.saveFailures).toEqual({audio_upload:1,other:1,newer_edits:1});
 });

});
