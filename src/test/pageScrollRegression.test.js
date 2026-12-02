// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
const source = path => readFileSync('src/' + path, 'utf8');
it('gives mobile refresh wrappers their own default scroll surface', () => {
  expect(source('components/layout/PullToRefresh.jsx')).toContain('min-h-0 flex-1 overflow-y-auto');
  expect(source('components/layout/PullToRefresh.jsx')).toContain('Math.abs(e.touches[0].clientX - startX.current)');
});
it('bounds shared sheets and confirmation dialogs to the viewport', () => {
  for (const path of ['components/ui/sheet.jsx', 'components/ui/alert-dialog.jsx']) {
    expect(source(path)).toContain('100dvh');
    expect(source(path)).toContain('overflow-y-auto');
  }
});
it('allows desktop playlist controls to scroll in short windows', () => {
  expect(source('pages/PlaylistDetail.jsx')).toContain('lg:w-80 lg:min-h-0 lg:overflow-y-auto');
});
