export function summarizeStudioActivation(events) {
  const counts = { studio_mic_requested: 0, studio_mic_started: 0, studio_mic_failed: 0, studio_capture_failed: 0, studio_audio_save_attempted: 0, studio_audio_session_saved: 0, studio_audio_save_failed: 0, studio_audio_save_incomplete: 0 };
  const failures = {};
  const saveFailures = {};
  const saveReasons = new Set(["track_validation", "audio_upload", "project_create", "project_write", "save_confirmation", "newer_edits"]);
  const times = new Map();
  const allowedReasons = new Set(["permission_denied", "no_microphone", "unsupported", "device_unavailable", "recorder_initialization", "empty_capture", "finalization_failed"]);
  for (const event of events) {
    const name = event.event_name;
    if (Object.hasOwn(counts, name)) counts[name]++;
    if (name === "studio_mic_failed" || name === "studio_capture_failed") {
      const reason = allowedReasons.has(event.metadata?.reason) ? event.metadata.reason : "other";
      failures[reason] = (failures[reason] || 0) + 1;
    }
    if (name === "studio_audio_save_failed" || name === "studio_audio_save_incomplete") {
      const reason = saveReasons.has(event.metadata?.reason) ? event.metadata.reason : "other";
      saveFailures[reason] = (saveFailures[reason] || 0) + 1;
    }
    if (!event.user_id || !["registration_completed", "first_studio_recording"].includes(name)) continue;
    const time = Date.parse(event.created_date || event.created_at);
    if (!Number.isFinite(time)) continue;
    const pair = times.get(event.user_id) || {};
    pair[name] = Math.min(pair[name] ?? Infinity, time);
    times.set(event.user_id, pair);
  }
  const durations = [...times.values()].filter(p => Number.isFinite(p.registration_completed) && Number.isFinite(p.first_studio_recording) && p.first_studio_recording >= p.registration_completed).map(p => (p.first_studio_recording - p.registration_completed) / 60000).sort((a,b) => a-b);
  const mid = Math.floor(durations.length / 2);
  const medianMinutes = durations.length ? (durations[mid] + durations[Math.floor((durations.length - 1) / 2)]) / 2 : null;
  return { counts, failures, saveFailures, matchedAccounts: durations.length, medianMinutes };
}
