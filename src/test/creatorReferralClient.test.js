// @vitest-environment jsdom
import { beforeEach, it, expect } from 'vitest';
import { captureCreatorReferral, creatorReferralLink, readCreatorReferral, clearCreatorReferral } from '../lib/creatorReferral';
const id='111111111111111111111111';
beforeEach(()=>sessionStorage.clear());
it('creates a canonical link and retains valid referral attribution across navigation',()=>{
 expect(creatorReferralLink(id)).toBe('https://nalichat.org/register?ref='+id);
 captureCreatorReferral('?ref='+id);
 expect(readCreatorReferral()).toBe(id);
 captureCreatorReferral('?ref=invalid');
 expect(readCreatorReferral()).toBe(id);
 clearCreatorReferral(id);
 expect(readCreatorReferral()).toBeNull();
});
it('rejects invalid IDs and expired referral drafts',()=>{
 expect(creatorReferralLink('invalid')).toBe('');
 sessionStorage.setItem('nali:creator-referral',JSON.stringify({ref:id,at:Date.now()-86400001}));
 expect(readCreatorReferral()).toBeNull();
});
