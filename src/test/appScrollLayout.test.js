// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
it('bounds route scrolling inside the main content padding', () => {
  const layout = readFileSync('src/components/layout/AppLayout.jsx', 'utf8');
  expect(layout).toMatch(/<main[^]*?<div className="relative flex-1 min-h-0 min-w-0 overflow-hidden">\s*<AnimatePresence/);
});
it('allows nested horizontal gestures and clears cancelled refresh gestures', () => {
  const route = readFileSync('src/components/layout/PageTransition.jsx', 'utf8');
  expect(route).toContain('overflow-y-auto');
  expect(route).not.toContain('touch-pan-y');
  expect(route).not.toContain('touchAction: "pan-y"');
  expect(readFileSync('src/components/layout/PullToRefresh.jsx', 'utf8')).toContain('onTouchCancel=');
});
