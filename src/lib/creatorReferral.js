const KEY = 'nali:creator-referral';
const ID = /^[a-f0-9]{24}$/i;
const TTL = 24 * 60 * 60 * 1000;

export function creatorReferralLink(id) {
  return ID.test(String(id || '')) ? 'https://nalichat.org/register?ref=' + encodeURIComponent(id) : '';
}

export function captureCreatorReferral(search = window.location.search) {
  const ref = new URLSearchParams(search).get('ref');
  if (!ID.test(ref || '')) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ref, at: Date.now() }));
  } catch {}
}

export function readCreatorReferral() {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (value && ID.test(value.ref || '') && Number.isFinite(value.at) && Date.now() >= value.at && Date.now() - value.at <= TTL) return value.ref;
    sessionStorage.removeItem(KEY);
  } catch {}
  return null;
}

export function clearCreatorReferral(ref) {
  try { if (readCreatorReferral() === ref) sessionStorage.removeItem(KEY); } catch {}
}
