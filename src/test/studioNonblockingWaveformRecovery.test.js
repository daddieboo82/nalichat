import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { applyStudioWaveformRefresh, isWaveformOnlyRefresh } from '../lib/studioTrackPersistence';
describe('nonblocking saved waveform recovery',()=>{
 it('recognizes metadata-only recovery and rejects changed editing parameters or sources',()=>{
 const initial={id:1,audioUrl:'https://fixture.invalid/a.wav',waveform:[],clipStart:2,startTime:4,duration:3,volume:75};
 const result=applyStudioWaveformRefresh(initial,{waveform:[.2,.5],fullDuration:10});
 expect(isWaveformOnlyRefresh(initial,result)).toBe(true);
 for(const patch of [{volume:20},{clipStart:0},{duration:2},{audioUrl:'https://fixture.invalid/b.wav'}]) expect(isWaveformOnlyRefresh(initial,{...result,...patch})).toBe(false);
 expect(initial.waveform).toEqual([]);
 });
 it('queues recovery for both loaders and refuses stale or busy transport updates',async()=>{
 const s=await readFile('src/pages/Studio.jsx','utf8');
 const a=s.indexOf('const queueWaveformRecovery =');const b=s.indexOf('masterFxLoadedRef.current = false;',a);const guard=s.slice(a,b);
 expect(guard).toContain('current !== initialTracks');
 expect(guard).toContain('historyEpochRef.current !== epoch');
 expect(guard).toContain('waveformTransportBusyRef.current');
 expect(guard).toContain('studioSaveInFlightRef.current');
 expect(guard).toContain('recordingFinalizeInFlightRef.current');
 expect((s.match(/queueWaveformRecovery\(hydrated, historyEpochRef.current\)/g)||[]).length).toBe(2);
 expect(s).not.toContain('await recoverSavedWaveforms(hydrateStudioTracks');
 });
});
