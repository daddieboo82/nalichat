import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { readJsonBodyLimited, requestBodyErrorResponse } from '../../shared/requestLimits.ts';
import { consumeHourlyLimit } from '../../shared/rateLimit.ts';
import { isBase44EntityId } from '../../shared/workflowEvents.ts';
import { claimReferral } from '../../shared/creatorReferral.ts';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.is_banned || Date.parse(user.timeout_until || '') > Date.now()) return Response.json({error: 'Forbidden'}, {status: 403});
    const body = await readJsonBodyLimited(req, 8192);
    if (!isBase44EntityId(body?.referrerId)) return Response.json({error: 'Invalid referral'}, {status: 400});
    const entities = base44.asServiceRole.entities;
    const rate = await consumeHourlyLimit(entities, user.id, 'creator_referral_claim', 10);
    if (!rate.allowed) return Response.json({error: 'Rate limit exceeded'}, {status: 429});
    const inviter = await entities.User.get(body.referrerId).catch(() => null);
    const result = await claimReferral(entities, user, inviter);
    return Response.json({success: true, action: 'claim_creator_referral', userId: user.id, ...result});
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    return Response.json({error: 'Referral could not be recorded'}, {status: 500});
  }
});
