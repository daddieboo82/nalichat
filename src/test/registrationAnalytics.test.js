import { describe, it, expect } from 'vitest';
import { consumeRegistrationIntent } from '@/lib/registrationAnalytics';
const now = Date.parse('2026-11-28T20:00:00Z');
function storage(method, time=now-60000) { const map=new Map([['registration_pending_method',method],['registration_pending_at',String(time)]]);return {getItem:k=>map.get(k),removeItem:k=>map.delete(k)}; }
describe('authenticated registration analytics',()=>{
 it.each(['google','email_otp'])('links and consumes %s exactly once',(method)=>{const s=storage(method);const user={id:'account',created_date:new Date(now-30000).toISOString()};expect(consumeRegistrationIntent(user,s,now)).toEqual({source:method==='google'?'google_oauth':'email_otp',userId:'account'});expect(consumeRegistrationIntent(user,s,now)).toBeNull();});
 it('rejects existing accounts and stale attempts',()=>{expect(consumeRegistrationIntent({id:'existing',created_date:'2025-01-01'},storage('google'),now)).toBeNull();expect(consumeRegistrationIntent({id:'new',created_date:new Date(now).toISOString()},storage('email_otp',now-86400001),now)).toBeNull();});
 it('does not consume before an account is confirmed',()=>{const s=storage('google');expect(consumeRegistrationIntent(null,s,now)).toBeNull();expect(s.getItem('registration_pending_method')).toBe('google');});
});
