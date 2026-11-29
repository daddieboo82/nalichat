// @vitest-environment jsdom
import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import PublicStudioPreview from '@/components/home/PublicStudioPreview';
const track=vi.hoisted(()=>vi.fn());
vi.mock('@/lib/productAnalytics',()=>({trackProductEvent:track}));
let contexts, resume;
const param=()=>({value:0,setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn(),setTargetAtTime:vi.fn()});
class Context {constructor(){this.currentTime=0;this.destination={};this.gains=[];this.oscs=[];contexts.push(this);} resume(){return resume();} close=vi.fn(async()=>{});createGain(){const node={gain:param(),connect:vi.fn()};this.gains.push(node);return node;}createOscillator(){const node={frequency:param(),connect:vi.fn(),start:vi.fn(),stop:vi.fn()};this.oscs.push(node);return node;}}
beforeEach(()=>{contexts=[];resume=()=>Promise.resolve();vi.stubGlobal('AudioContext',Context);track.mockClear();vi.useFakeTimers();});afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();});
describe('public studio preview',()=>{
 it('plays only on explicit request, changes volume and closes on stop',async()=>{render(<PublicStudioPreview/>);expect(contexts).toHaveLength(0);await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Play sample'})));expect(contexts[0].oscs).toHaveLength(16);expect(track).toHaveBeenCalledTimes(1);fireEvent.change(screen.getByRole('slider'),{target:{value:0}});expect(contexts[0].gains[0].gain.setTargetAtTime).toHaveBeenCalledWith(0,0,.02);fireEvent.click(screen.getByRole('button',{name:'Stop sample'}));expect(contexts[0].close).toHaveBeenCalledTimes(1);expect(screen.getByRole('button',{name:'Play sample'})).toBeTruthy();});
 it('allows cancelling pending audio startup without scheduling notes',async()=>{let resolve;resume=()=>new Promise(r=>resolve=r);render(<PublicStudioPreview/>);fireEvent.click(screen.getByRole('button',{name:'Play sample'}));fireEvent.click(screen.getByRole('button',{name:'Stop sample'}));await act(async()=>resolve());expect(contexts[0].oscs).toHaveLength(0);expect(track).not.toHaveBeenCalled();expect(contexts[0].close).toHaveBeenCalledTimes(1);});
 it('closes automatically and cleans up on navigation',async()=>{const view=render(<PublicStudioPreview/>);await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Play sample'})));act(()=>vi.advanceTimersByTime(4100));expect(contexts[0].close).toHaveBeenCalledTimes(1);await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Play sample'})));view.unmount();expect(contexts[1].close).toHaveBeenCalledTimes(1);});
 it('handles rejected audio startup',async()=>{resume=()=>Promise.reject(Error('blocked'));render(<PublicStudioPreview/>);await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Play sample'})));expect(screen.getByRole('alert')).toBeTruthy();expect(contexts[0].close).toHaveBeenCalledTimes(1);});
});
