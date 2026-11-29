import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { consumeHourlyLimit } from '../../shared/rateLimit.ts';
import { readJsonBodyLimited, requestBodyErrorResponse } from '../../shared/requestLimits.ts';
import { reviewCreatorReferralBatch } from '../../shared/creatorReferralReward.ts';

Deno.serve(async req => {
  try {
    if (req.method !== 'POST') return Response.json({error:'Method not allowed'}, {status:405});
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({error:'Unauthorized'}, {status:401});
    if (user.is_banned || user.role === 'admin' || user.onboarding_completed !== true || Date.parse(user.timeout_until || '') > Date.now()) return Response.json({error:'Forbidden'}, {status:403});
    const body = await readJsonBodyLimited(req,8192);
    const offset = body?.offset ?? 0;
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) return Response.json({error:'Invalid offset'}, {status:400});
    const entities = base44.asServiceRole.entities;
    const rate = await consumeHourlyLimit(entities,user.id,'creator_referral_review',10);
    if (!rate.allowed) return Response.json({error:'Rate limit exceeded'}, {status:429});
    const result = await reviewCreatorReferralBatch(entities,user,Date.now(),offset);
    return Response.json({success:true,action:'creator_referral_review',userId:user.id,...result});
  } catch (error) {
    const response = requestBodyErrorResponse(error);
    if (response) return response;
    return Response.json({error:'Referral review unavailable'}, {status:500});
  }
});
