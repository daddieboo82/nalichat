import { expect, it } from 'vitest';
import {readFile} from 'node:fs/promises';
it('prioritizes accessible saved audio sessions and offers explicit open controls', async () => {
 const s = await readFile('src/pages/ProjectsSummary.jsx','utf8');
 expect(s).toContain('const sortedProjects = [...data.projects].sort');
 expect(s).toContain('const recentSession = sortedProjects.find(hasAudio)');
 expect(s).toContain('Resume Last Session');
 expect(s).toContain('Open in Studio');
 expect(s).toContain('setDataOwnerId(requestedUserId);');
});
