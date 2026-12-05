import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";

const STAGES = [
  ["upgrade_banner_impression", "Contextual upgrade banner shown"],
  ["upgrade_click", "Upgrade links clicked"],
  ["entitlement_prompt_view", "Welcome offer viewed"],
  ["entitlement_prompt_convert", "Premium plans explored"],
  ["paywall_dismissed", "Continued free"],
  ["paywall_view", "Pricing viewed"],
  ["checkout_started", "PayPal checkout started"],
  ["paypal_approval_resume_click", "Existing approval resume attempted"],
  ["paypal_approval_link_verified", "Existing approval link verified"],
  ["paypal_approval_resume_failed", "Approval recovery failed"],
  ["paypal_recovery_status_checked", "Pending agreement status checked"],
  ["paypal_recovery_status_failed", "Pending agreement check failed"],
  ["paypal_recovery_access_verified", "Subscription access verified after review"],
  ["paypal_recovery_access_unresolved", "Access recovery not confirmed"],
  ["purchase_completed", "Purchase confirmed in app"],
  ["purchase_failed", "Checkout error recorded"],
  ["checkout_error_diagnostic", "Classified checkout failures"],
];

// A single customer may retry checkout many times. Do not present retries
// as separate people, and do not label anonymous sessions as known customers.
export function eventIdentity(event) {
  const userId = event.user_id || event.metadata?.user_id;
  if (typeof userId === "string" && userId.trim()) return "user:" + userId.trim();
  const sessionId = event.session_id || event.metadata?.product_session_id;
  if (typeof sessionId === "string" && sessionId.trim()) return "session:" + sessionId.trim();
  return "event:" + String(event.id || event.created_date || Math.random());
}

export function summarizePremiumEvents(events, name) {
  const matching = events.filter(event => event.event_name === name);
  const identities = new Set(matching.map(eventIdentity));
  const knownCustomers = new Set(matching.map(event => event.user_id || event.metadata?.user_id).filter(Boolean));
  return { attempts: matching.length, identities: identities.size, knownCustomers: knownCustomers.size };
}

// Count only identified accounts with a prior recorded banner exposure for the
// same feature. Unattributed and pre-exposure events never enter the numerator.
export function summarizeBannerConversions(events) {
  const features = {
    "studio.ai_mastering": "Studio AI mastering",
    "message_search_filters": "Advanced message search",
    "files.premium_transfer": "Premium file transfers",
    "premium.creator_tools": "Creator tools",
  };
  const groups = new Map();
  for (const event of [...events].sort((a, b) => Date.parse(a.created_date) - Date.parse(b.created_date))) {
    if (event.source !== "app_upgrade_banner") continue;
    const feature = event.metadata?.upgrade_feature;
    if (!Object.hasOwn(features, feature)) continue;
    const id = event.user_id || event.metadata?.user_id;
    const time = Date.parse(event.created_date || "");
    if (typeof id !== "string" || !id.trim() || !Number.isFinite(time)) continue;
    const row = groups.get(feature) || { exposed: new Map(), clicked: new Map(), checkout: new Map(), purchased: new Set() };
    const prior = (map) => map.has(id) && map.get(id) <= time;
    if (event.event_name === "upgrade_banner_impression" && !row.exposed.has(id)) row.exposed.set(id, time);
    if (event.event_name === "upgrade_click" && prior(row.exposed) && !row.clicked.has(id)) row.clicked.set(id, time);
    if (event.event_name === "checkout_started" && prior(row.clicked) && !row.checkout.has(id)) row.checkout.set(id, time);
    if (event.event_name === "purchase_completed" && prior(row.checkout)) row.purchased.add(id);
    groups.set(feature, row);
  }
  return Object.entries(features).map(([feature, label]) => {
    const row = groups.get(feature);
    const exposed = row?.exposed.size || 0;
    const clicked = row?.clicked.size || 0;
    return { feature, label, exposed, clicked, checkouts: row?.checkout.size || 0, purchases: row?.purchased.size || 0,
      clickRate: exposed ? Math.round(100 * clicked / exposed) : null };
  });
}

export function checkoutErrorBreakdown(events) {
  const allowed = new Set([
    "PAYPAL_PLAN_CONFIGURATION_REQUIRED",
    "PAYPAL_AGREEMENT_RECONCILIATION_REQUIRED",
    "PAYPAL_CHECKOUT_UNCERTAIN",
    "CHECKOUT_DEPENDENCY_ERROR",
    "EXISTING_BILLING_REVIEW",
    "AUTH_REQUIRED",
    "RATE_LIMIT",
    "SERVICE_UNAVAILABLE",
    "UNCLASSIFIED_CHECKOUT_ERROR",
  ]);
  const counts = {};
  for (const event of events) {
    if (event.event_name !== "checkout_error_diagnostic") continue;
    const value = event.metadata?.reason;
    const reason = allowed.has(value) ? value : "UNCLASSIFIED_CHECKOUT_ERROR";
    counts[reason] = (counts[reason] || 0) + 1;
  }
  return counts;
}

export function recoveredCheckoutCustomers(events) {
  const purchases = new Map();
  for (const event of events) {
    if (event.event_name !== "purchase_completed") continue;
    const userId = event.user_id || event.metadata?.user_id;
    if (userId) purchases.set(userId, Math.max(purchases.get(userId) || 0, Date.parse(event.created_date || "") || 0));
  }
  const recovered = new Set();
  for (const event of events) {
    if (event.event_name !== "purchase_failed") continue;
    const userId = event.user_id || event.metadata?.user_id;
    const when = Date.parse(event.created_date || "") || 0;
    if (userId && purchases.has(userId) && purchases.get(userId) > when) recovered.add(userId);
  }
  return recovered.size;
}

export default function PremiumConversionScorecard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  const refresh = async () => {
    if (loading || user?.role !== "admin") return;
    setLoading(true);
    setError("");
    try {
      const cutoff = new Date(Date.now() - 7 * 86400000).getTime();
      const events = [];
      const pageSize = 500;
      let capped = false;
      for (let skip = 0; skip < 2000; skip += pageSize) {
        const batch = await base44.entities.ActivationFunnel.list("-created_date", pageSize, skip);
        if (!Array.isArray(batch)) throw new Error("Funnel records unavailable");
        for (const event of batch) {
          const timestamp = Date.parse(event.created_date || "");
          if (Number.isFinite(timestamp) && timestamp >= cutoff) events.push(event);
        }
        if (batch.length < pageSize || (batch.length && Date.parse(batch[batch.length - 1].created_date || "") < cutoff)) break;
        if (skip + pageSize >= 2000) capped = true;
      }
      const rows = STAGES.map(([key, label]) => ({ key, label, ...summarizePremiumEvents(events, key) }));
      const recovered = recoveredCheckoutCustomers(events);
      setReport({ rows, recovered, banners: summarizeBannerConversions(events), errorReasons: checkoutErrorBreakdown(events), capped, readAt: new Date().toLocaleString() });
    } catch {
      setError("Could not load funnel data. No subscription or billing records were changed.");
    } finally {
      setLoading(false);
    }
  };

  if (user?.role !== "admin") return null;
  return (
    <section className="mb-5 rounded-xl border border-border bg-secondary/10 p-4" aria-label="Premium conversion scorecard">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Premium conversion — last 7 days</h3>
        <Button type="button" variant="outline" disabled={loading} onClick={refresh}>
          {loading ? "Loading funnel..." : "Refresh conversion scorecard"}
        </Button>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">Attempts and distinct users/sessions are shown separately, so repeated checkout errors from one customer are not counted as multiple customers. Purchase events are app-reported, not PayPal settlement confirmation.</p>
      {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
      {report && (
        <div role="status">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {report.rows.map(row => (
              <div className="rounded-lg border border-border bg-card p-3" key={row.key}>
                <p className="text-xs text-muted-foreground">{row.label}</p>
                <p className="text-xl font-bold tabular-nums">{row.attempts} <span className="text-xs font-normal text-muted-foreground">events</span></p>
                <p className="mt-1 text-xs text-muted-foreground">{row.identities} distinct users/sessions · {row.knownCustomers} identified users</p>
              </div>
            ))}
          </div>
          <h4 className="mt-5 text-sm font-semibold">Contextual banner performance</h4>
          <p className="mt-1 mb-3 text-xs text-muted-foreground">Distinct identified accounts with a recorded exposure followed by matching feature clicks, checkout and app-reported purchase events within this window. Missing or unattributed events are excluded; not settlement confirmation.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {report.banners.map(row => (
              <div key={row.feature} className="rounded-lg border border-border bg-card p-3">
                <p className="text-sm font-medium">{row.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.exposed} exposed · {row.clicked} clicked · {row.checkouts} checkout · {row.purchases} purchase</p>
                <p className="mt-1 text-sm font-semibold tabular-nums">{row.clickRate === null ? "No recorded exposures" : row.clickRate + "% exposure-to-click"}</p>
              </div>
            ))}
          </div>
          {Object.keys(report.errorReasons).length > 0 && <p className="mt-3 text-xs text-muted-foreground">Checkout errors by safe backend category: {Object.entries(report.errorReasons).map(([reason, count]) => `${reason.replaceAll("_", " ")}: ${count}`).join(" · ")}</p>}
          <p className="mt-3 text-xs text-muted-foreground">Customers with a checkout-error event followed by a purchase event within this window: <strong>{report.recovered}</strong>. This is not proof of payment settlement.</p>
          <p className="mt-2 text-xs text-muted-foreground">Updated: {report.readAt}{report.capped ? " · Latest 2,000 records only; counts may be incomplete" : ""}</p>
        </div>
      )}
    </section>
  );
}
