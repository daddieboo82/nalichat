import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { premiumBannerOffer, bannerImpressionKey } from '../lib/premiumBannerOffer.js';
describe('contextual premium banner', () => {
  it('uses known catalog benefits on actual app routes', () => {
    expect(premiumBannerOffer('/messages').benefit).toBe('Advanced message search');
    expect(premiumBannerOffer('/studio-editor').feature).toBe('studio.ai_mastering');
    expect(premiumBannerOffer('/files').benefit).toBe('Premium file transfer tools');
    expect(premiumBannerOffer('/').benefit).toBe('NALI.ai + Studio AI');
  });
  it('never counts a billing recovery prompt as an upgrade impression', () => {
    const offer = premiumBannerOffer('/messages');
    expect(bannerImpressionKey('user', offer, true)).toBeNull();
    expect(bannerImpressionKey(null, offer, false)).toBeNull();
    expect(bannerImpressionKey('user', offer, false)).not.toBe(bannerImpressionKey('other', offer, false));
  });
  it('persists impressions and carries feature attribution into checkout', async () => {
    const layout = await readFile('src/components/layout/AppLayout.jsx', 'utf8');
    expect(layout).toContain('seenOffers.current.has(impressionKey)');
    expect(layout).toContain('encodeURIComponent(offer.feature)');
    expect(layout).toContain('billingReviewNeeded ? "/settings"');
    const analytics = await readFile('src/lib/productAnalytics.js', 'utf8');
    expect(analytics).toContain('"upgrade_banner_impression", "upgrade_click"');
  });
});
