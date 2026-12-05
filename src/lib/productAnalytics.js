import { base44 } from "@/api/base44Client";

const LEGACY_SESSION_KEY = "nali_product_session";
const sessionKeyFor = (userId) => `nali_product_session:${userId || "anonymous"}`;
let sessionStorageKey = sessionKeyFor(null);
const FLUSH_INTERVAL_MS = 15_000;
const EARLY_CHECKPOINT_MS = 5_000;
const RETURN_VISIT_KEY = "nali_product_last_visit_date";
const ACQUISITION_KEY = "nali_product_acquisition";
let initialized = false;
let analyticsUserId = null;
let session = null;
let flushTimer = null;
let lastRoute = null;
let foregroundSince = null;
let lastIosCheckpointEngagedMs = 0;

function now() { return Date.now(); }
// Synthetic browser audits should not count as real visitors or conversions.
// This is a conservative signal; do not attempt broader bot fingerprinting.
function isAutomatedBrowser() {
  return typeof navigator !== "undefined" && navigator.webdriver === true;
}
function supportsCredentialedAnalyticsTransport() {
  if (typeof navigator === "undefined") return false;
  // Base44's analytics batch endpoint currently responds with a wildcard
  // origin while using credentials. WebKit rejects that combination, so keep
  // product analytics non-blocking on iPhone/iPad until the endpoint supplies
  // an explicit origin. Funnel events below continue to use app entities.
  return !/iPad|iPhone|iPod/.test(navigator.userAgent || "") &&
    !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function getDeviceType() {
  const { userAgent = "", platform, maxTouchPoints, userAgentData } = navigator;
  if (/iPad|Tablet|PlayBook/i.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1) ||
    (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent))) return "Tablet";
  if (userAgentData?.mobile || /Mobile|iPhone|iPod/i.test(userAgent)) return "Mobile";
  if (/Windows|Macintosh|X11|CrOS/i.test(userAgent)) return "Desktop";
  return "Unknown";
}
function safeGet() {
  try {
    const saved = sessionStorage.getItem(sessionStorageKey);
    if (saved) return JSON.parse(saved);
    if (sessionStorageKey === sessionKeyFor(null)) {
      const legacy = sessionStorage.getItem(LEGACY_SESSION_KEY);
      if (legacy) {
        sessionStorage.setItem(sessionStorageKey, legacy);
        sessionStorage.removeItem(LEGACY_SESSION_KEY);
        return JSON.parse(legacy);
      }
    }
  } catch {}
  return null;
}
function safeSet(value) { try { sessionStorage.setItem(sessionStorageKey, JSON.stringify(value)); } catch {} }
function newSession() {
  const startedAt = now();
  return { id: crypto.randomUUID?.() || `${startedAt}-${Math.random().toString(36).slice(2)}`, startedAt, lastActiveAt: startedAt, engagedMs: 0, landingPath: window.location.pathname };
}
function ensureSession() {
  session = safeGet() || newSession();
  safeSet(session);
  return session;
}
function getAcquisition() {
  if (typeof window === "undefined") return {};
  try {
    const saved = localStorage.getItem(ACQUISITION_KEY);
    if (saved) return JSON.parse(saved);
    const params = new URLSearchParams(window.location.search);
    const referrer = document.referrer || "";
    let referrerHost = "";
    try { referrerHost = referrer ? new URL(referrer).hostname.replace(/^www\./, "") : ""; } catch {}
    const searchHosts = /(^|\.)(google\.[a-z.]+|bing\.com|search\.yahoo\.com|duckduckgo\.com)$/i;
    const inferredMedium = !referrerHost ? "direct" : searchHosts.test(referrerHost) ? "organic" : "referral";
    const acquisition = {
      campaign_source: params.get("utm_source") || referrerHost || "direct",
      campaign_medium: params.get("utm_medium") || inferredMedium,
      campaign_name: params.get("utm_campaign") || "",
      campaign_content: params.get("utm_content") || "",
      campaign_term: params.get("utm_term") || "",
      landing_path: window.location.pathname,
      referrer: referrer,
      first_touch_at: new Date().toISOString(),
    };
    localStorage.setItem(ACQUISITION_KEY, JSON.stringify(acquisition));
    return acquisition;
  } catch { return {}; }
}
// Base44's native Analytics dashboard uses appLogs for in-app activity;
// custom analytics.track events alone do not populate its route activity.
function logDashboardActivity(route) {
  if (typeof window === "undefined" || typeof base44?.appLogs?.logUserInApp !== "function") return;
  const pageName = String(route || window.location.pathname || "/").split("?")[0].slice(0, 120);
  try {
    const result = base44.appLogs.logUserInApp(pageName);
    if (result?.catch) result.catch(() => {});
  } catch {}
}
function track(name, properties = {}) {
  if (isAutomatedBrowser()) return;
  if (
    name === "product_page_view" ||
    (name === "product_session_engagement" && !["heartbeat", "early_checkpoint"].includes(properties.reason))
  ) {
    logDashboardActivity(properties.route);
  }
  const currentSession = ensureSession();
  const acquisition = getAcquisition();
  const isSessionEvent = name === "product_session_started" || name === "product_session_engagement";
  const enrichedProperties = {
    ...acquisition,
    user_id: properties.user_id || analyticsUserId || "",
    ...properties,
    ...((isSessionEvent || name === "homepage_view" || name === "signup_click") && {
      device_type: getDeviceType(),
    }),
    ...(isSessionEvent && {
      landing_path: currentSession.landingPath || acquisition.landing_path,
    }),
    campaign_source: properties.campaign_source || acquisition.campaign_source || "",
    campaign_medium: properties.campaign_medium || acquisition.campaign_medium || "",
    campaign_name: properties.campaign_name || acquisition.campaign_name || "",
  };
  if (supportsCredentialedAnalyticsTransport() && properties.reason !== "early_checkpoint") {
    try {
      const result = base44.analytics?.track?.({ eventName: name, properties: { ...enrichedProperties, product_session_id: currentSession.id } });
      if (result?.catch) result.catch(() => {});
    } catch {}
  }
  const funnelEvents = new Set([
    "homepage_view", "homepage_demo_click", "signup_click", "registration_view", "registration_form_interaction", "registration_started",
    "registration_completed", "registration_failed", "login_started", "login_completed", "login_failed", "product_session_started", "product_session_engagement",
    "registration_otp_sent", "registration_otp_verified", "otp_resend_success", "onboarding_view", "onboarding_form_interaction", "onboarding_submit", "onboarding_save_failed", "onboarding_profile_saved", "onboarding_session_refresh_failed", "onboarding_validation_blocked", "onboarding_complete", "post_login_action", "messenger_discovery_view",
    "contact_added", "messenger_discovery_message_click", "first_message", "studio_open", "studio_mic_requested", "studio_mic_started", "studio_mic_failed", "studio_capture_failed", "studio_audio_session_saved", "studio_audio_save_attempted", "studio_audio_save_failed", "studio_audio_save_incomplete", "first_upload", "first_studio_recording", "activation_complete", "return_visit", "creator_challenge_open", "creator_challenge_publish",
    "upgrade_banner_impression", "upgrade_click", "billing_review_click", "paywall_view", "paywall_tier_select", "paywall_primary_cta", "paywall_dismissed", "entitlement_prompt_view", "entitlement_prompt_convert", "checkout_started", "checkout_canceled", "purchase_completed", "purchase_failed", "subscription_confirmation_unresolved", "checkout_error_diagnostic", "paypal_approval_resume_click", "paypal_approval_link_verified", "paypal_approval_resume_failed", "paypal_recovery_status_checked", "paypal_recovery_status_failed", "paypal_recovery_access_verified", "paypal_recovery_access_unresolved"
  ]);
  const shouldPersistEvent = funnelEvents.has(name) &&
    (name !== "product_session_engagement" || properties.reason !== "heartbeat" || properties.ios_checkpoint === true);
  if (shouldPersistEvent) {
    try {
      const record = {
        event_name: name,
        source: enrichedProperties.source || "product",
        session_id: currentSession.id,
        user_id: enrichedProperties.user_id || analyticsUserId || "",
        route: enrichedProperties.route || window.location.pathname,
        campaign_source: enrichedProperties.campaign_source || "",
        campaign_medium: enrichedProperties.campaign_medium || "",
        campaign_name: enrichedProperties.campaign_name || "",
        metadata: enrichedProperties,
      };
      const saved = base44.entities.ActivationFunnel.create(record);
      if (saved?.catch) saved.catch(() => {});
    } catch {}
  }
}
function accrueForegroundUntil(t = now()) {
  const s = ensureSession();
  if (foregroundSince != null) {
    s.engagedMs += Math.max(0, t - foregroundSince);
  }
  foregroundSince = document.visibilityState === "visible" ? t : null;
  s.lastActiveAt = t;
  safeSet(s);
}
function markActive() {
  const t = now();
  if (document.visibilityState === "visible") {
    if (foregroundSince == null) foregroundSince = t;
    const s = ensureSession();
    s.lastActiveAt = t;
    safeSet(s);
    return;
  }
  const s = ensureSession();
  s.lastActiveAt = t;
  safeSet(s);
}
function flush(reason = "heartbeat") {
  accrueForegroundUntil();
  const s = ensureSession();
  if (reason === "early_checkpoint") {
    s.earlyCheckpointSaved = true;
    safeSet(s);
  }
  // Safari can discard a pending pagehide request. Persist occasional progress
  // through our existing first-party funnel entity on iOS/iPadOS instead of
  // retrying the credentialed analytics endpoint that WebKit rejects.
  // At most one extra record per 30 seconds of visible engagement.
  const iosCheckpoint = reason === "heartbeat" && !supportsCredentialedAnalyticsTransport() &&
    document.visibilityState === "visible" &&
    s.engagedMs - lastIosCheckpointEngagedMs >= 30_000;
  if (iosCheckpoint) lastIosCheckpointEngagedMs = s.engagedMs;
  track("product_session_engagement", {
    reason,
    ios_checkpoint: iosCheckpoint,
    engaged_seconds: Math.round((s.engagedMs / 1000) * 10) / 10,
    elapsed_seconds: Math.round(((now() - s.startedAt) / 1000) * 10) / 10,
    route: window.location.pathname,
    visibility: document.visibilityState,
  });
}
export function trackProductEvent(name, properties = {}) { track(name, properties); }

export function trackFirstStudioRecording(userId) {
  if (!userId) return;
  const key = `nali_first_studio_recording:${userId}`;
  try {
    if (localStorage.getItem(key) === "1") return;
    localStorage.setItem(key, "1");
  } catch {}
  track("first_studio_recording", { user_id: userId, source: "studio" });
  markActivationComplete(userId, "first_studio_recording");
}

export function markActivationComplete(userId, source, properties = {}) {
  if (!userId) return false;
  const key = `nali_activation_complete:${userId}`;
  try {
    if (localStorage.getItem(key) === "1") return false;
    localStorage.setItem(key, "1");
  } catch {}
  track("activation_complete", {
    user_id: userId,
    source: source || "product",
    activation_source: source || "product",
    ...properties,
  });
  return true;
}

export function initProductAnalytics(userId = null) {
  if (initialized || typeof window === "undefined" || isAutomatedBrowser()) return () => {};
  sessionStorageKey = sessionKeyFor(userId);
  analyticsUserId = userId || null;
  session = null;
  lastRoute = null;
  foregroundSince = document.visibilityState === "visible" ? now() : null;
  initialized = true;
  const s = ensureSession();
  lastIosCheckpointEngagedMs = s.engagedMs;
  track("product_session_started", { route: window.location.pathname, returning_tab_session: s.startedAt !== s.lastActiveAt });
  try {
    const today = new Date().toISOString().slice(0, 10);
    const lastVisitDate = localStorage.getItem(RETURN_VISIT_KEY);
    if (lastVisitDate && lastVisitDate !== today) {
      track("return_visit", { previous_visit_date: lastVisitDate, route: window.location.pathname });
    }
    localStorage.setItem(RETURN_VISIT_KEY, today);
  } catch {}
  const routeCheck = () => {
    const route = window.location.pathname + window.location.search;
    if (route !== lastRoute) {
      lastRoute = route;
      track("product_page_view", { route: window.location.pathname, search: window.location.search });
    }
  };
  routeCheck();
  const originalPush = history.pushState;
  const originalReplace = history.replaceState;
  history.pushState = function(...args) { const r = originalPush.apply(this, args); routeCheck(); return r; };
  history.replaceState = function(...args) { const r = originalReplace.apply(this, args); routeCheck(); return r; };
  const onPop = () => routeCheck();
  const onActivity = () => markActive();
  let earlyCheckpointTimer;
  const scheduleEarlyCheckpoint = () => {
    const current = ensureSession();
    if (current.earlyCheckpointSaved || document.visibilityState !== "visible") return;
    const remaining = Math.max(0, EARLY_CHECKPOINT_MS - current.engagedMs);
    earlyCheckpointTimer = window.setTimeout(() => {
      if (document.visibilityState === "visible") flush("early_checkpoint");
    }, remaining);
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      window.clearTimeout(earlyCheckpointTimer);
      // visibilitychange fires after the state flips, so close the foreground
      // interval explicitly instead of relying on the current visibility state.
      const t = now();
      const s = ensureSession();
      if (foregroundSince != null) s.engagedMs += Math.max(0, t - foregroundSince);
      foregroundSince = null;
      s.lastActiveAt = t;
      safeSet(s);
      track("product_session_engagement", {
        reason: "hidden",
        engaged_seconds: Math.round((s.engagedMs / 1000) * 10) / 10,
        elapsed_seconds: Math.round(((t - s.startedAt) / 1000) * 10) / 10,
        route: window.location.pathname,
        visibility: document.visibilityState,
      });
    } else {
      foregroundSince = now();
      markActive();
      window.clearTimeout(earlyCheckpointTimer);
      scheduleEarlyCheckpoint();
    }
  };
  const onPageHide = () => flush("pagehide");
  window.addEventListener("popstate", onPop);
  window.addEventListener("pointerdown", onActivity, { passive: true });
  window.addEventListener("keydown", onActivity, { passive: true });
  window.addEventListener("scroll", onActivity, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onPageHide);
  scheduleEarlyCheckpoint();
  flushTimer = window.setInterval(() => flush("heartbeat"), FLUSH_INTERVAL_MS);
  return () => {
    // Skip flushing for very short sessions (< 3s) — these are almost always
    // anonymous-to-authenticated transitions or hard redirects, not real
    // visits. Flushing them pollutes the average visit duration metric.
    const s = ensureSession();
    if (s.engagedMs > 1000 || (now() - s.startedAt) > 3000) {
      flush("cleanup");
    }
    window.clearTimeout(earlyCheckpointTimer);
    clearInterval(flushTimer);
    window.removeEventListener("popstate", onPop);
    window.removeEventListener("pointerdown", onActivity);
    window.removeEventListener("keydown", onActivity);
    window.removeEventListener("scroll", onActivity);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", onPageHide);
    history.pushState = originalPush;
    history.replaceState = originalReplace;
    foregroundSince = null;
    initialized = false;
  };
}