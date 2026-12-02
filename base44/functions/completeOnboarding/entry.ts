import { readJsonBodyLimited, requestBodyErrorResponse } from '../../shared/requestLimits.ts';
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { consumeHourlyLimit } from '../../shared/rateLimit.ts';

function validBirthdate(value: unknown) {
  const raw = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const parsed = new Date(raw + 'T00:00:00Z');
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString().slice(0, 10) !== raw) return null;
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  if (parsed.getTime() > todayUtc) return null;
  return raw;
}

export async function handleCompleteOnboarding(req: Request, createClient = createClientFromRequest) {
  let stage = 'authentication';
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }
    const base44 = createClient(req);
    const user = await base44.auth.me();
    if (!user?.id) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.is_banned) return Response.json({ error: 'banned' }, { status: 403 });
    if (user.timeout_until && new Date(user.timeout_until).getTime() > Date.now()) {
      return Response.json({ error: 'timed_out', timeout_until: user.timeout_until }, { status: 403 });
    }

    // The initial save may succeed even if its response or subsequent auth
    // refresh times out. Treat an already-completed profile as a successful
    // retry without spending another rate-limit slot or overwriting edits.
    if (user.onboarding_completed === true) {
      return Response.json({
        success: true,
        action: 'complete_onboarding',
        userId: user.id,
        onboardingCompleted: true,
      });
    }

    stage = 'rate_limit';
    const writeRate = await consumeHourlyLimit(
      base44.asServiceRole.entities,
      user.id,
      'onboarding_complete',
      20,
    );
    if (!writeRate.allowed) {
      return Response.json({ error: 'Rate limit exceeded. Please try again later.' }, { status: 429 });
    }

    stage = 'validation';
    const body = await readJsonBodyLimited(req, 16 * 1024);
    const displayName = String(body?.display_name || '').trim().slice(0, 120);

    if (!displayName) {
      return Response.json({ error: 'A display name is required' }, { status: 400 });
    }

    // Birthdate is optional (not required for app functionality). Validate only if provided.
    const rawBirthdate = String(body?.birthdate || '').trim();
    const birthdate = rawBirthdate ? validBirthdate(rawBirthdate) : '';
    if (rawBirthdate && !birthdate) {
      return Response.json({ error: 'Invalid birthdate' }, { status: 400 });
    }

    const patch = {
      display_name: displayName,
      bio: String(body?.bio || '').trim().slice(0, 2000),
      location: String(body?.location || '').trim().slice(0, 200),
      onboarding_completed: true,
    };
    if (birthdate) {
      patch.birthdate = birthdate;
    }

    stage = 'profile_save';
    const saved = await base44.asServiceRole.entities.User.update(user.id, patch);
    if (saved?.id !== user.id || saved?.onboarding_completed !== true) {
      const persisted = await base44.asServiceRole.entities.User.get(user.id);
      if (persisted?.id !== user.id || persisted?.onboarding_completed !== true) {
        throw new Error('Onboarding write not confirmed');
      }
    }
    return Response.json({
      success: true,
      action: 'complete_onboarding',
      userId: user.id,
      onboardingCompleted: true,
    });
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    const status = Number((error as any)?.response?.status ?? (error as any)?.status ?? 0);
    console.error('completeOnboarding error:', { stage, status: Number.isInteger(status) && status >= 100 && status <= 599 ? status : null });
    return Response.json({ error: 'Could not complete onboarding' }, { status: 500 });
  }
}

Deno.serve((req) => handleCompleteOnboarding(req));