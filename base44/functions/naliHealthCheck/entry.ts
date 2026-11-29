import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { consumeHourlyLimit } from '../../shared/rateLimit.ts';
import { readJsonBodyLimited, requestBodyErrorResponse } from '../../shared/requestLimits.ts';

const SCHEDULE_TIME_ZONE = 'America/New_York';
const SCHEDULE_WINDOW_MINUTE = 20;
const SCHEDULE_KEY_SHA256 = 'f94d780f232eda8b165c78468a5eea82633fa4bc5fd5c948f8c4b97b577f2369';

async function validScheduleKey(value: unknown) {
  if (typeof value !== 'string' || value.length < 32 || value.length > 256) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  const actual = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  if (actual.length !== SCHEDULE_KEY_SHA256.length) return false;
  let mismatch = 0;
  for (let i = 0; i < actual.length; i += 1) {
    mismatch |= actual.charCodeAt(i) ^ SCHEDULE_KEY_SHA256.charCodeAt(i);
  }
  return mismatch === 0;
}

async function listAllRows(
  entity: any,
  query: Record<string, unknown>,
  sort: string,
  pageSize = 200,
) {
  const rows: any[] = [];
  for (let skip = 0; ; skip += pageSize) {
    const page = await entity.filter(query, sort, pageSize, skip);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
function isScheduledHealthCheckWindow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SCHEDULE_TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.weekday === 'Sun'
    && Number(values.hour) === 4
    && Number(values.minute) <= SCHEDULE_WINDOW_MINUTE;
}

// Weekly app health & enhancement scan run by Nali.
// Scans app data for issues (broken/incomplete records, stale content) and
// surfaces improvement opportunities, then notifies all admins via in-app
// notification + email. Triggered by a scheduled automation (Sundays 4am ET).
Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const body = await readJsonBodyLimited(req, 8 * 1024);

    // Manual runs require an authenticated admin. Scheduled workflow runs do
    // not carry a user identity, so only permit those during the configured
    // Sunday 4am Eastern window and give the scheduler a single hourly claim.
    const caller = await base44.auth.me().catch(() => null);
    if (caller) {
      if (caller.role !== 'admin') {
        return Response.json({ error: 'Forbidden: admin role required' }, { status: 403 });
      }
      if (caller.is_banned) {
        return Response.json({ error: 'Forbidden: banned account' }, { status: 403 });
      }
      if (caller.timeout_until && Date.parse(caller.timeout_until) > Date.now()) {
        return Response.json({ error: 'Forbidden: timed out account' }, { status: 403 });
      }

      const adminRate = await consumeHourlyLimit(
        base44.asServiceRole.entities,
        caller.id,
        'admin_health_check',
        4,
      );
      if (!adminRate.allowed) {
        return Response.json({ error: 'Admin operation rate limit exceeded. Please try again later.' }, { status: 429 });
      }
    } else {
      if (!(await validScheduleKey(body?.workflow_key))) {
        return Response.json({ error: 'Forbidden: invalid scheduler credential' }, { status: 403 });
      }
      if (!isScheduledHealthCheckWindow()) {
        return Response.json({ error: 'Forbidden: scheduled health-check window required' }, { status: 403 });
      }
      const scheduledRate = await consumeHourlyLimit(
        base44.asServiceRole.entities,
        'nali-health-scheduler',
        'scheduled_health_check',
        1,
      );
      if (!scheduledRate.allowed) {
        return Response.json({ error: 'Scheduled health check already claimed for this hour.' }, { status: 429 });
      }
    }

    // --- Paginate accounts and billing; sample recent content ---
    const [artPosts, projects, tracks, sharedFiles, subscriptions, users, admins] = await Promise.all([
      base44.asServiceRole.entities.ArtPost.list('-created_date', 200),
      base44.asServiceRole.entities.Project.list('-created_date', 200),
      base44.asServiceRole.entities.Track.list('-created_date', 200),
      base44.asServiceRole.entities.SharedFile.list('-created_date', 200),
      listAllRows(base44.asServiceRole.entities.Subscription, {}, '-created_date'),
      listAllRows(base44.asServiceRole.entities.User, {}, '-created_date'),
      listAllRows(
        base44.asServiceRole.entities.User,
        { role: 'admin' },
        '-created_date',
      ),
    ]);

    const snapshotTruncated = {
      artPosts: artPosts.length >= 200,
      projects: projects.length >= 200,
      tracks: tracks.length >= 200,
      sharedFiles: sharedFiles.length >= 200,
      subscriptions: false,
      users: false,
    };
    const partialSnapshot = Object.values(snapshotTruncated).some(Boolean);

    // --- Detect concrete data issues ---
    const issues = [];

    const brokenPosts = artPosts.filter(p => !p.file_url && !p.image_url);
    if (brokenPosts.length) issues.push(`${brokenPosts.length} ArtPost(s) have no audio or image attached.`);

    const orphanTracks = tracks.filter(t => !t.file_url);
    if (orphanTracks.length) issues.push(`${orphanTracks.length} Track(s) are missing an audio file_url.`);

    const untitledProjects = projects.filter(p => !p.title || !p.title.trim());
    if (untitledProjects.length) issues.push(`${untitledProjects.length} Project(s) have no title.`);

    const filesNoUrl = sharedFiles.filter(f => !f.file_url);
    if (filesNoUrl.length) issues.push(`${filesNoUrl.length} SharedFile(s) are missing a file_url.`);

    // Subscriptions whose trial has already ended but still have a trial status
    const now = Date.now();
    const staleTrials = subscriptions.filter(s =>
      (s.status === 'trial' || s.status === 'trialing')
        && s.trial_end_date
        && new Date(s.trial_end_date).getTime() < now
    );
    if (staleTrials.length) issues.push(`${staleTrials.length} Subscription(s) still have a trial status but the trial end date has passed.`);

    const members = users.filter(u => u.role !== 'admin');
    const usersNoOnboarding = members.filter(u => u.onboarding_completed !== true);
    const completed = members.length - usersNoOnboarding.length;
    const reminded = usersNoOnboarding.filter(u => !!u.reengagement_sent_at).length;
    const active = subscriptions.filter(s => s.status === 'active');
    const activePayPal = active.filter(s => s.provider === 'paypal');
    const pendingPayPal = subscriptions.filter(s => s.provider === 'paypal' && s.status === 'pending');
    const statusCounts = subscriptions.reduce((counts, s) => {
      const status = String(s.status || 'unknown');
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, Object.create(null));
    if (usersNoOnboarding.length) issues.push(`${usersNoOnboarding.length} user(s) have not completed onboarding.`);

    // --- Build a factual report without generated numerical claims ---
    const dataSummary = `
App data snapshot (paginated accounts and subscriptions; recent content records):
- Registered accounts: ${users.length} (paginated)
- Non-admin accounts: ${members.length}
- Onboarding completed: ${completed} (${members.length ? (100 * completed / members.length).toFixed(1) : '0.0'}%)
- Onboarding incomplete: ${usersNoOnboarding.length}
- Incomplete accounts with reminder timestamp: ${reminded}; without timestamp: ${usersNoOnboarding.length - reminded}
- Reminder timestamps do not establish email delivery.
- ArtPosts: ${artPosts.length}
- Projects: ${projects.length}
- Tracks: ${tracks.length}
- SharedFiles: ${sharedFiles.length}
- Subscription records (all statuses, paginated): ${subscriptions.length}
- Status breakdown: ${JSON.stringify(statusCounts)}
- Active subscription records (all providers): ${active.length}
- Active PayPal subscription records: ${activePayPal.length}
- Distinct accounts with active PayPal records: ${new Set(activePayPal.map(s => s.user_id).filter(Boolean)).size}
- Pending PayPal subscription records: ${pendingPayPal.length}
- Database status is not independent PayPal payment verification.
- Standalone Track records may omit recordings embedded in saved Studio sessions.

Detected data issues in this snapshot:
${issues.length ? issues.map(i => `- ${i}`).join('\n') : '- None detected in the sampled rows'}

Snapshot coverage:
- Content collections use a lightweight recent-record sample, not a full-database audit. Account and subscription counts use pagination.
- One or more collections reached the 200-row sample cap: ${partialSnapshot ? 'yes' : 'no'}
- Truncation flags: ${JSON.stringify(snapshotTruncated)}
`.trim();

    // Keep all reported facts deterministic; never let generated prose overwrite counts.
    const recommendations = [
      usersNoOnboarding.length ? 'Review required onboarding steps and reminder eligibility; keep the welcome tour optional.' : 'Monitor onboarding completion and first-session activation.',
      'Review pending PayPal approvals and verify payments with the provider before reporting revenue.',
      'Offer creators an optional progress-sharing action after saving a project.',
      'Measure durable Studio recordings as well as standalone Track records before judging recording adoption.',
    ];
    const headline = issues.length ? 'Weekly app health check: issues detected' : 'Weekly app health check complete';
    const report = dataSummary + '\n\nRecommended actions:\n' + recommendations.map(item => '- ' + item).join('\n');
    const needsAttention = issues.length > 0 || pendingPayPal.length > 0;

    // --- Notify explicitly queried admin recipients ---
    await Promise.all(
      admins.map(admin =>
        base44.asServiceRole.entities.Notification.create({
          recipient_id: admin.id,
          type: 'comment',
          actor_id: 'nali-system',
          actor_name: 'Nali',
          actor_avatar: null,
          message: `Weekly health check: ${headline}`,
          link: '/',
          read: false,
        })
      )
    );

    // Email each admin the full report
    await Promise.all(
      admins.filter(a => a.email).map(admin =>
        base44.asServiceRole.integrations.Core.SendEmail({
          from_name: 'Nali',
          to: admin.email,
          subject: `🎧 NaliBase Weekly Health Check — ${headline}`,
          body: report,
        })
      )
    );

    console.log(`Nali health check done. Issues: ${issues.length}, admins notified: ${admins.length}`);
    return Response.json({
      ok: true,
      headline,
      needsAttention,
      issuesCount: issues.length,
      adminsNotified: admins.length,
      partialSnapshot,
      snapshotTruncated,
    });
  } catch (error) {
    const bodyError = requestBodyErrorResponse(error);
    if (bodyError) return bodyError;
    console.error('naliHealthCheck error:', error);
    return Response.json({ error: 'Health check failed' }, { status: 500 });
  }
});