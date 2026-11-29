// @vitest-environment node
import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
for (const name of ['getCreatorReferralStats','claimCreatorReferral','requestCreatorReferralReview']) {
  it(name+' fails closed before accessing service role data when auth rejects',async()=>{
    const source=await readFile('base44/functions/'+name+'/entry.ts','utf8');
    const auth=source.indexOf('await base44.auth.me().catch(() => null)');
    const reject=source.indexOf("if (!user?.id) return Response.json({");
    const service=source.indexOf('base44.asServiceRole.entities');
    expect(auth).toBeGreaterThan(0);
    expect(reject).toBeGreaterThan(auth);
    expect(service).toBeGreaterThan(reject);
    expect(source.slice(reject,service)).toMatch(/status:\s*401/);
  });
}
