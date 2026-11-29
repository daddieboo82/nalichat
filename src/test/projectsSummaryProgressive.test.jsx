// @vitest-environment jsdom
import React from 'react';
import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProjectsSummary from '@/pages/ProjectsSummary';
const mocks=vi.hoisted(()=>({project:vi.fn(),milestone:vi.fn(),file:vi.fn()}));
vi.mock('@/api/base44Client',()=>({base44:{entities:{Project:{list:mocks.project},Milestone:{list:mocks.milestone},SharedFile:{list:mocks.file}}}}));
vi.mock('@/lib/AuthContext',()=>({useAuth:()=>({user:{id:'owner'},isLoadingAuth:false})}));
afterEach(cleanup);
it('opens project navigation before details settle and retains it if a detail fails',async()=>{
 let resolveMilestones,rejectFiles;
 mocks.project.mockResolvedValue([{id:'p1',owner_id:'owner',title:'My song',studio_state:{tracks:[{audioUrl:'https://fixture.invalid/a.wav'}]}}]);
 mocks.milestone.mockReturnValue(new Promise(r=>{resolveMilestones=r}));
 mocks.file.mockReturnValue(new Promise((_,r)=>{rejectFiles=r}));
 render(<MemoryRouter><ProjectsSummary/></MemoryRouter>);
 expect(await screen.findByRole('button',{name:'Resume Last Session'})).toBeTruthy();
 expect(screen.getByText('Loading milestones…')).toBeTruthy();
 expect(screen.getByText('Loading shared files…')).toBeTruthy();
 await act(async()=>{resolveMilestones([{id:'m1',project_id:'p1',title:'Mix vocals'},{id:'foreign',project_id:'other',title:'Foreign milestone'}]);rejectFiles(new Error('fixture failure'));});
 expect(await screen.findByText('Mix vocals')).toBeTruthy();
 expect(screen.queryByText('Foreign milestone')).toBeNull();
 expect(screen.getByText('Shared files unavailable. Refresh to retry.')).toBeTruthy();
 expect(screen.getByRole('button',{name:'Resume Last Session'})).toBeTruthy();
 expect(screen.queryByText('Projects unavailable')).toBeNull();
});

it('offers sharing only for the owner of a saved audio session',async()=>{
 mocks.project.mockResolvedValue([
 {id:'p1',owner_id:'owner',title:'Owned song',studio_state:{tracks:[{audioUrl:'https://fixture.invalid/a.wav'}]}},
 {id:'p2',owner_id:'other',collaborator_ids:['owner'],title:'Shared song',studio_state:{tracks:[{audioUrl:'https://fixture.invalid/b.wav'}]}},
 {id:'p3',owner_id:'owner',title:'Empty project',studio_state:{tracks:[]}}
 ]);
 mocks.milestone.mockResolvedValue([]);mocks.file.mockResolvedValue([]);
 render(<MemoryRouter><ProjectsSummary/></MemoryRouter>);
 expect(await screen.findAllByRole('button',{name:'Share Your Progress'})).toHaveLength(1);
});
