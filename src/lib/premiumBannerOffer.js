// Use only benefits listed in the subscription catalog, and stable feature keys.
export function premiumBannerOffer(pathname) {
  const route = String(pathname || '').toLowerCase();
  if (['/studio-editor', '/record', '/studio'].includes(route)) return { feature: 'studio.ai_mastering', benefit: 'AI-assisted mastering' };
  if (route === '/messages') return { feature: 'message_search_filters', benefit: 'Advanced message search' };
  if (route === '/files') return { feature: 'files.premium_transfer', benefit: 'Premium file transfer tools' };
  return { feature: 'premium.creator_tools', benefit: 'NALI.ai + Studio AI' };
}
export function bannerImpressionKey(userId, offer, billingReviewNeeded) {
  return userId && offer && !billingReviewNeeded ? userId + ':' + offer.feature : null;
}
