import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { consumeHourlyLimit } from '../../shared/rateLimit.ts';
import { summarizeCreatorReferrals } from '../../shared/creatorReferral.ts';

Deno.serve(async req => {
  try {
    if (req.method !== 'POST') return Response.json({error:'Method not allowed'}, {status:405});
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({error:'Unauthorized'}, {status:401});
    if (user.is_banned || Date.parse(user.timeout_until || '') > Date.now()) return Response.json({error:'Forbidden'}, {status:403});
    const entities = base44.asServiceRole.entities;
    const rate = await consumeHourlyLimit(entities, user.id, 'creator_referral_stats', 20);
    if (!rate.allowed) return Response.json({error:'Rate limit exceeded'}, {status:429});
    const counts = await summarizeCreatorReferrals(entities, user.id);
    return Response.json({success:true, action:'creator_referral_stats', userId:user.id, counts});
  } catch {
    return Response.json({error:'Referral statistics unavailable'}, {status:500});
  }
});
