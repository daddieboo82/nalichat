import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
it('passes title-only owner scoped intent and requires explicit audio selection',async()=>{
 const projects=await readFile('src/pages/ProjectsSummary.jsx','utf8');
 const explore=await readFile('src/pages/Explore.jsx','utf8');
 const dialog=await readFile('src/components/explore/UploadArtDialog.jsx','utf8');
 const action=projects.slice(projects.indexOf('navigate(\'/explore?upload=true\''),projects.indexOf('Share Your Progress'));
 expect(action).toContain('ownerId: user.id');
 expect(action).not.toMatch(/audioUrl|file_url|studio_state|publishFile/);
 expect(explore).toContain('intent.ownerId === currentUser.id');
 expect(dialog).toContain('(!audioFile && !sourceFile?.file_url)');
 expect(dialog).toContain('explicitly publish selected media');
});
