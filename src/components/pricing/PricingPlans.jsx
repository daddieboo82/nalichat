import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, MessageSquare, Music2, Files, Sparkles, ShieldCheck, Crown, Zap } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import {
  annualSavings,
  BILLING_PERIODS,
  PAID_PLAN_IDS,
  SUBSCRIPTION_CATALOG,
  subscriptionSku,
} from "@/lib/subscriptionCatalog";
import {
  assignPaywallVariant,
  getPaywallCopy,
  PAYWALL_CONFIG,
} from "@/lib/paywallConfig";
import { trackPaywallEvent } from "@/lib/paywallAnalytics";
import { trackProductEvent } from "@/lib/productAnalytics";
import { captureMarketingAttribution, getMarketingAttribution } from "@/lib/adAttribution";
import {
  CHECKOUT_RETURN_KEY,
  CHECKOUT_ATTRIBUTION_KEY,
  createCheckoutRequestKey,
  startSubscriptionCheckout,
  resumePendingPayPalApproval,
} from "@/lib/subscriptionBilling";
import { useAppleIAP } from "@/hooks/useAppleIAP";

const FEATURE_GUIDANCE = Object.freeze({
  "studio.ai_mastering": "AI Auto-Mastering applies EQ, compression, and limiting to your Studio bounce. It’s included in Premium and Premium Plus.",
  message_search_filters: "Find past conversations with advanced message search. Included in Premium and Premium Plus.",
  "files.premium_transfer": "Access premium file transfer tools with either paid plan. Premium Plus adds resumable transfers.",
  "premium.creator_tools": "Get more NALI.ai requests and advanced Studio tools with either paid plan.",
});

function PlanCard({
  plan,
  period,
  badge,
  cta,
  isCurrent,
  isPaidSubscriber,
  isStarting,
  isCheckoutPaused,
  onSelect,
  onBillingReview,
  onContinueFree,
}) {
  const price = plan.prices[period];
  const paid = plan.id !== "free";
  const annualMonthlyEquivalent = (plan.prices.annual.amount / 12).toFixed(2);

  return (
    <article
      className={`nali-plan-card ui-surface relative flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border p-5 sm:p-6 ${
        badge ? "nali-plan-featured border-primary bg-primary/5 shadow-lg shadow-primary/10" : "border-border bg-card"
      }`}
      aria-labelledby={`${plan.id}-plan-title`}
      id={`${plan.id}-plan`}
    >
      {badge && (
        <span className="mb-4 w-fit rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
          {badge}
        </span>
      )}
      <h2 id={`${plan.id}-plan-title`} className="font-heading text-2xl font-bold">
        {plan.name}
      </h2>
      <p className="mt-2 min-h-10 text-sm text-muted-foreground">{plan.description}</p>
      <div className="mt-6 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="nali-plan-price max-w-full break-words font-heading text-4xl font-black leading-none">{price.label}</span>
        <span className="min-w-0 break-words text-sm text-muted-foreground">{price.suffix}</span>
      </div>
      {paid && period === "annual" && (
        <div className="mt-2 space-y-1 text-sm">
          <p className="font-semibold text-primary">Save ${annualSavings(plan.id)} vs. paying monthly</p>
          <p className="text-muted-foreground">Equivalent to ${annualMonthlyEquivalent}/month. Billed {price.label} once a year.</p>
        </div>
      )}
      {paid && period === "monthly" && <p className="mt-2 text-xs text-muted-foreground">Billed {price.label} monthly.</p>}
      <ul className="my-6 flex-1 space-y-3">
        {plan.features.map((feature) => (
          <li key={feature} className="flex min-w-0 items-start gap-3 text-sm leading-relaxed">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 break-words">{feature}</span>
          </li>
        ))}
      </ul>

      {paid ? (
        <Button
          className="ui-hover min-h-12 w-full rounded-xl font-semibold shadow-lg shadow-primary/10"
          disabled={isStarting || isCurrent || isPaidSubscriber}
          onClick={() => isCheckoutPaused ? onBillingReview() : onSelect(plan.id)}
        >
          {isStarting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {isCurrent ? "Current plan" : isPaidSubscriber ? "Manage in Settings" : isCheckoutPaused ? "Review existing billing" : cta}
        </Button>
      ) : (
        <Button className="ui-hover min-h-12 w-full rounded-xl font-semibold" variant="outline" onClick={onContinueFree}>
          Keep current plan
        </Button>
      )}
    </article>
  );
}

export default function PricingPlans({
  enabled = PAYWALL_CONFIG.enabled,
  variantOverride,
} = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();
  const { subscription, isLoading, isError, error, refetch } = useSubscription();
  const appleIAP = useAppleIAP();
  const [period, setPeriod] = useState(() => new URLSearchParams(window.location.search).get("billing") === "annual" ? "annual" : "monthly");
  const [startingPlan, setStartingPlan] = useState(null);
  const [resumingPayPal, setResumingPayPal] = useState(false);
  const [checkoutCanceled, setCheckoutCanceled] = useState(false);
  const [checkoutRecoveryOwner, setCheckoutRecoveryOwner] = useState(null);
  const recoveryStorageKey = user?.id ? `nalichat:paypal-recovery:${user.id}` : null;
  const storedRecovery = () => {
    try { return Boolean(recoveryStorageKey && sessionStorage.getItem(recoveryStorageKey) === "1"); }
    catch { return false; }
  };
  const checkoutRecoveryNeeded = Boolean(!appleIAP.available && user?.id && (checkoutRecoveryOwner === user.id || storedRecovery()) && !subscription.hasLiveSubscription);
  const [checkoutFailure, setCheckoutFailure] = useState(null);
  const setCheckoutRecoveryNeeded = value => {
    setCheckoutRecoveryOwner(value ? user?.id : null);
    try {
      if (!recoveryStorageKey) return;
      if (value) sessionStorage.setItem(recoveryStorageKey, "1");
      else sessionStorage.removeItem(recoveryStorageKey);
    } catch { /* In-memory lock and server-side checkout claims still apply. */ }
  };
  useEffect(() => {
    if (!subscription.hasLiveSubscription || isLoading || isError || !recoveryStorageKey) return;
    setCheckoutRecoveryOwner(null);
    try { sessionStorage.removeItem(recoveryStorageKey); } catch {}
  }, [subscription.hasLiveSubscription, isLoading, isError, recoveryStorageKey]);
  const requestKeys = useRef(new Map());
  const payPalActionInFlight = useRef(false);
  const variant = useMemo(
    () => variantOverride || assignPaywallVariant(user?.id),
    [user?.id, variantOverride],
  );
  const copy = getPaywallCopy(variant);
  const upgradeFeature = new URLSearchParams(location.search).get("feature");
  const upgradeSource = new URLSearchParams(location.search).get("source");
  const selectedBeforeSignup = new URLSearchParams(location.search).get("plan");
  useEffect(() => {
    const handlePageShow = event => {
      if (!event.persisted) return;
      payPalActionInFlight.current = false;
      setResumingPayPal(false);
      setStartingPlan(null);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  useEffect(() => {
    // Returning from registration should put the chosen paid plan in view.
    // Scrolling is navigation only; checkout still requires an explicit click.
    if (!isAuthenticated || isLoading || !PAID_PLAN_IDS.includes(selectedBeforeSignup)) return;
    const card = document.getElementById(`${selectedBeforeSignup}-plan`);
    if (card) card.scrollIntoView({ block: "start", behavior: "auto" });
  }, [isAuthenticated, isLoading, selectedBeforeSignup]);


  useEffect(() => {
    // Preserve campaign context when an ad or sitelink lands directly on pricing.
    captureMarketingAttribution();
    const attribution = getMarketingAttribution();
    trackPaywallEvent("paywall_view", {
      variant,
      source: upgradeSource || "pricing",
      upgrade_feature: upgradeFeature || undefined,
      campaign_source: attribution?.utm_source || undefined,
      campaign_medium: attribution?.utm_medium || undefined,
      campaign_name: attribution?.utm_campaign || undefined,
      campaign_term: attribution?.utm_term || undefined,
      campaign_content: attribution?.utm_content || undefined,
      campaign_landing_path: attribution?.landing_path || undefined,
      google_ads_click: Boolean(attribution?.gclid || attribution?.gbraid || attribution?.wbraid),
    });
    try {
      const canceled = new URLSearchParams(location.search).get("checkout") === "paypal_canceled";
      if (canceled) {
        setCheckoutCanceled(true);
        if (sessionStorage.getItem(CHECKOUT_RETURN_KEY) === "1") {
          sessionStorage.removeItem(CHECKOUT_RETURN_KEY);
          const raw = sessionStorage.getItem(CHECKOUT_ATTRIBUTION_KEY);
          sessionStorage.removeItem(CHECKOUT_ATTRIBUTION_KEY);
          const checkout = raw ? JSON.parse(raw) : null;
          trackPaywallEvent("checkout_canceled", {
            source: checkout?.source || "pricing",
            upgrade_feature: checkout?.feature,
            checkout_sku: checkout?.sku,
          }, checkout?.userId);
        }
      }
    } catch {
      // Checkout remains usable even when session storage is blocked.
    }
  }, [variant, upgradeFeature, upgradeSource, location.search]);

  const continueFree = () => {
    trackPaywallEvent("paywall_secondary_cta", { variant, plan: "free", source: upgradeSource || "pricing", ...campaignContext() });
    trackPaywallEvent("paywall_dismissed", { variant, source: upgradeSource ? `${upgradeSource}_dismissed` : "pricing_dismissed", ...campaignContext() });
    const returnTo = location.state?.from;
    navigate(isAuthenticated && typeof returnTo === "string" ? returnTo : isAuthenticated ? "/messages" : "/");
  };

  const campaignContext = () => {
    const attribution = getMarketingAttribution();
    return {
      upgrade_feature: upgradeFeature || undefined,
      campaign_source: attribution?.utm_source || undefined,
      campaign_medium: attribution?.utm_medium || undefined,
      campaign_name: attribution?.utm_campaign || undefined,
      campaign_term: attribution?.utm_term || undefined,
      campaign_content: attribution?.utm_content || undefined,
      campaign_landing_path: attribution?.landing_path || undefined,
      google_ads_click: Boolean(attribution?.gclid || attribution?.gbraid || attribution?.wbraid),
    };
  };

  const selectPeriod = (nextPeriod) => {
    setPeriod(nextPeriod);
    trackPaywallEvent("paywall_billing_toggle", {
      variant,
      billing_period: nextPeriod,
      source: "pricing",
      ...campaignContext(),
    });
  };

  const resumePayPal = async () => {
    if (!isAuthenticated) {
      navigate(`/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    if (payPalActionInFlight.current || resumingPayPal || subscription.hasLiveSubscription) return;
    payPalActionInFlight.current = true;
    setResumingPayPal(true);
    try {
      trackPaywallEvent("paypal_approval_resume_click", { source: "pricing" }, user?.id);
      await resumePendingPayPalApproval({ expectedUserId: user?.id, source: "pricing" });
    } catch (error) {
      trackPaywallEvent("paypal_approval_resume_failed", { source: "pricing", outcome: "recovery_failed" }, user?.id);
      const message = String(error?.response?.data?.error || error?.data?.error || error?.message || "We could not resume your earlier PayPal approval.");
      if (/reconciliation|required|not found|could not be verified|review/i.test(message)) setCheckoutRecoveryNeeded(true);
      toast.error(message + " If the agreement cannot be verified, contact billing support before starting another checkout.");
      payPalActionInFlight.current = false;
      setResumingPayPal(false);
    }
  };

  const startCheckout = async (planId) => {
    const sku = subscriptionSku(planId, period);
    if (!sku || startingPlan || payPalActionInFlight.current || checkoutRecoveryNeeded) return;
    trackPaywallEvent("paywall_tier_select", {
      variant,
      plan: planId,
      billing_period: period,
      sku,
      source: upgradeSource || "pricing",
      ...campaignContext(),
    });
    trackPaywallEvent("paywall_primary_cta", {
      variant,
      plan: planId,
      billing_period: period,
      sku,
      source: upgradeSource || "pricing",
      ...campaignContext(),
    });

    if (!isAuthenticated) {
      trackProductEvent("signup_click", { source: "pricing_plan", cta: "select_paid_plan", plan: planId, billing_period: period });
      // Preserve the buyer's selected tier and billing period across signup.
      // Registration returns to pricing; it must never initiate a charge
      // without another explicit customer action.
      const destination = new URL(location.pathname + location.search, window.location.origin);
      destination.searchParams.set("plan", planId);
      destination.searchParams.set("billing", period);
      navigate(`/register?returnTo=${encodeURIComponent(destination.pathname + destination.search)}`);
      return;
    }

    // Verify billing only when a signed-in customer is about to start
    // a payment. Anonymous plan selection is not a payment operation.
    if (isLoading || isError) {
      toast.error("We could not verify your current billing status. Try again before starting a subscription.");
      return;
    }
    if (subscription.hasLiveSubscription) {
      toast.error("Your account already has an active subscription. Manage billing in Settings.");
      return;
    }
    if (subscription.hasPending) {
      setCheckoutRecoveryNeeded(true);
      toast.error("An earlier checkout needs review before starting another subscription.");
      return;
    }

    // On iOS native, use Apple In-App Purchase instead of PayPal checkout.
    if (appleIAP.available) {
      // StoreKit owns its purchase/loading lifecycle. Do not also set the
      // PayPal-only startingPlan flag: it would stay stuck after cancellation.
      await appleIAP.purchase(sku);
      return;
    }

    payPalActionInFlight.current = true;
    setCheckoutCanceled(false);
    setCheckoutRecoveryNeeded(false);
    setStartingPlan(planId);
    setCheckoutFailure(null);
    try {
      if (!requestKeys.current.has(sku)) {
        requestKeys.current.set(sku, createCheckoutRequestKey());
      }
      try {
        try { sessionStorage.setItem(CHECKOUT_RETURN_KEY, "1"); } catch {}
        sessionStorage.setItem(CHECKOUT_ATTRIBUTION_KEY, JSON.stringify({ source: upgradeSource || "pricing", feature: upgradeFeature || undefined, sku, userId: user?.id }));
      } catch {}
      // Marketing attribution is optional. Storage or analytics failures must
      // never prevent an authenticated customer from reaching PayPal.
      let attribution = null;
      try { attribution = getMarketingAttribution(); } catch {
        console.warn("Checkout attribution unavailable");
      }
      trackPaywallEvent("checkout_started", {
        variant,
        plan: planId,
        billing_period: period,
        sku,
        source: upgradeSource || "pricing",
        upgrade_feature: upgradeFeature || undefined,
        campaign_source: attribution?.utm_source || undefined,
        campaign_medium: attribution?.utm_medium || undefined,
        campaign_name: attribution?.utm_campaign || undefined,
        campaign_term: attribution?.utm_term || undefined,
        campaign_content: attribution?.utm_content || undefined,
        campaign_landing_path: attribution?.landing_path || undefined,
        google_ads_click: Boolean(attribution?.gclid || attribution?.gbraid || attribution?.wbraid),
      });
      await startSubscriptionCheckout({
        sku,
        idempotencyKey: requestKeys.current.get(sku),
        expectedUserId: user?.id,
      });
    } catch (checkoutError) {
      try {
        try { sessionStorage.removeItem(CHECKOUT_RETURN_KEY); } catch {}
        sessionStorage.removeItem(CHECKOUT_ATTRIBUTION_KEY);
      } catch {}
      // The SDK may reject non-2xx responses before responsePayload can read
      // the structured code. Recover it from the transport response too.
      const providerError = checkoutError?.response?.data || checkoutError?.data || {};
      const checkoutMessage = String(providerError?.error || checkoutError?.message || "");
      const checkoutCode = providerError?.code || checkoutError?.code;
      // Report a bounded failure category, never provider messages or account details.
      const failureReason = checkoutCode === "PAYPAL_CHECKOUT_UNCERTAIN" ? "provider_uncertain"
        : checkoutCode === "CHECKOUT_DEPENDENCY_ERROR" ? "dependency_error"
        : /pending|already been started|previous PayPal|account review|subscription history requires review/i.test(checkoutMessage) ? "existing_billing_review"
        : /already has a paid subscription/i.test(checkoutMessage) ? "already_subscribed"
        : checkoutCode === "PAYPAL_PLAN_CONFIGURATION_REQUIRED" || /plan is not configured|plan is not currently active|subscription plan is temporarily unavailable|credentials are not configured/i.test(checkoutMessage) ? "configuration"
        : "other";
      trackPaywallEvent("purchase_failed", {
        variant,
        plan: planId,
        billing_period: period,
        sku,
        outcome: "checkout_error",
        reason: failureReason,
        source: upgradeSource || "pricing",
        upgrade_feature: upgradeFeature || undefined,
        checkout_sku: sku,
        ...campaignContext(),
      });
      if (["PAYPAL_CHECKOUT_UNCERTAIN", "PAYPAL_AGREEMENT_RECONCILIATION_REQUIRED"].includes(checkoutCode) || /pending|already been started|previous PayPal|check billing before retrying|review billing before trying again|duplicate subscriptions|checkout could not be confirmed|previous PayPal billing|previous PayPal checkout|account review|subscription history requires review/i.test(checkoutMessage)) {
        setCheckoutRecoveryNeeded(true);
      }
      setCheckoutFailure({ ownerId: user?.id, reason: failureReason });
      toast.error(checkoutMessage || "Could not start checkout. Please try again.");
      payPalActionInFlight.current = false;
      setStartingPlan(null);
    }
  };

  if (!enabled) {
    return (
      <div className="h-full min-h-0 overflow-y-auto touch-pan-y overscroll-contain [-webkit-overflow-scrolling:touch] bg-background px-4 py-10 sm:px-6 sm:py-16">
        <div className="ui-surface mx-auto max-w-xl rounded-3xl border border-border bg-card p-6 text-center sm:p-8">
          <h1 className="font-heading text-3xl font-black">Plans are temporarily unavailable</h1>
          <p className="mt-3 text-muted-foreground">Your current access remains available while paid plans are unavailable.</p>
          <Button className="ui-hover mt-6 min-h-12 rounded-xl px-6 font-semibold" onClick={continueFree}>Return to NaliBase</Button>
        </div>
      </div>
    );
  }

  const paidSubscriber = subscription.hasPaidAccess;
  // A canceled plan keeps access until its period ends but never bills again, so
  // it must not lock the customer out of buying a new plan or upgrading.
  const liveSubscriber = subscription.hasLiveSubscription;
  const canceledWithAccess = paidSubscriber && !liveSubscriber;
  const accessUntilLabel = subscription.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : null;

  return (
    <div className="h-full min-h-0 overflow-y-auto touch-pan-y overscroll-contain [-webkit-overflow-scrolling:touch] bg-background">
      <section className="mx-auto max-w-6xl px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 sm:px-6 sm:py-14">
        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-primary">{upgradeFeature ? "Unlock your next creator tool" : "NaliBase plans"}</p>
          <h1 className="mt-3 font-heading text-3xl font-black tracking-tight sm:text-5xl">{copy.headline}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{copy.subhead}</p>
          <p className="mt-4 font-semibold">Make music. Find collaborators. Finish songs. Release more.</p>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground">Premium starts at $7.99/month. Core messaging and Studio recording stay free. Upgrade for AI-assisted mastering, more NALI.ai requests and advanced messaging. Cancel anytime in Settings.</p>
          {!paidSubscriber && (
            <div className="mx-auto mt-4 flex max-w-lg flex-wrap justify-center gap-2">
              <a href="#premium-plan" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground focus-visible:ring-2 focus-visible:ring-primary/50">
                View Premium plans
              </a>
              <a href="#premium_plus-plan" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-primary/50">
                Compare Premium Plus
              </a>
            </div>
          )}
          {!paidSubscriber && (
            <div className="mx-auto mt-5 grid max-w-3xl gap-2 text-left sm:grid-cols-2">
              <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
                <div className="flex items-center gap-2 font-bold"><Zap className="h-4 w-4 text-primary" /> Premium · $7.99/mo</div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">For everyday creators: up to 200 AI requests per UTC day, AI-assisted mastering, voice transcription and scheduled messages.</p>
              </div>
              <div className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-4">
                <div className="flex items-center gap-2 font-bold"><Crown className="h-4 w-4 text-amber-400" /> Premium Plus · $14.99/mo</div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">For intensive workflows: up to 1,000 AI requests per UTC day, resumable transfers, locked chats and AI call summaries.</p>
              </div>
            </div>
          )}
          <div className="mx-auto mt-5 max-w-2xl rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
            <span className="font-bold">{Object.hasOwn(FEATURE_GUIDANCE, upgradeFeature) ? "You came here to unlock a premium creator feature:" : "Why creators upgrade:"}</span>{" "}
            {Object.hasOwn(FEATURE_GUIDANCE, upgradeFeature) ? FEATURE_GUIDANCE[upgradeFeature] : "Use AI-assisted mastering, advanced messaging and creator assistance alongside your free Studio and messaging tools."}
          </div>
          <div className="mx-auto mt-6 grid max-w-3xl grid-cols-2 gap-2 sm:grid-cols-5">{[[MessageSquare,"Messages"],[Music2,"Studio"],[Files,"File sharing"],[Sparkles,"NALI.ai"],[ShieldCheck,"Privacy"]].map(([Icon,label]) => <div key={label} className="rounded-xl border border-border/60 bg-card/60 px-3 py-2 text-xs font-semibold"><Icon className="mx-auto mb-1 h-4 w-4 text-primary" />{label}</div>)}</div>
        </div>

        {canceledWithAccess && (
          <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-border bg-card p-4 text-center" role="status">
            <p className="font-semibold">Your subscription is canceled.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {accessUntilLabel
                ? `Your ${SUBSCRIPTION_CATALOG[subscription.plan]?.name || "current"} features stay available until ${accessUntilLabel}.`
                : "You will not be billed again."}{" "}
              You can start a new plan or upgrade right away below.
            </p>
          </div>
        )}

        {subscription.hasPending && !subscription.hasPaidAccess && (
          <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-primary/40 bg-primary/5 p-4 text-center" role="status">
            <p className="text-lg font-bold">{appleIAP.available ? "Review your subscription" : "Complete your subscription"}</p>
            <p className="mt-2 text-sm text-muted-foreground">{appleIAP.available ? "An earlier approval is pending. Check your subscription in Settings." : "Your previous PayPal checkout is still pending. Continue where you left off, or check your billing status if you already approved it."}</p>
            {!appleIAP.available && isAuthenticated && (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
              <Button className="min-h-12 w-full sm:w-auto" onClick={resumePayPal} disabled={resumingPayPal || Boolean(startingPlan)}>
                {resumingPayPal && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                {resumingPayPal ? "Checking PayPal…" : "Continue existing PayPal approval"}
              </Button>
              <Button variant="outline" className="min-h-12 w-full sm:w-auto" onClick={() => refetch()} disabled={resumingPayPal || Boolean(startingPlan)}>Check subscription status</Button>
              <Button variant="ghost" className="min-h-11 w-full sm:w-auto" onClick={() => navigate("/settings")}>Review billing in Settings</Button>
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">We will check your existing agreement before continuing. If it cannot be verified, we will not start a new subscription.</p>
            <p className="mt-3 text-sm text-muted-foreground">If PayPal cannot find your previous agreement, <a className="font-semibold underline underline-offset-2" href="mailto:nalichat@nalichat.org?subject=NaliChat%20PayPal%20subscription%20review">contact billing support</a> so we can reconcile it without risking a duplicate charge.</p>
          </div>
        )}

        {checkoutRecoveryNeeded && !subscription.hasPending && !liveSubscriber && (
          <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-primary/40 bg-primary/5 p-4 text-center" role="status">
            <p className="font-semibold">Let's finish your PayPal checkout.</p>
            <p className="mt-2 text-sm text-muted-foreground">We could not confirm your last checkout. Continue your earlier approval or check your billing status. These actions do not create a new subscription.</p>
            <p className="mt-2 text-sm text-muted-foreground">Still blocked? <a className="font-semibold underline underline-offset-2" href="mailto:nalichat@nalichat.org?subject=NaliChat%20blocked%20PayPal%20checkout">Contact billing support for a checkout review</a>. Do not start another PayPal agreement until the earlier attempt is verified.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button className="min-h-11" onClick={resumePayPal} disabled={resumingPayPal || Boolean(startingPlan)}>
                {resumingPayPal && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Continue PayPal approval
              </Button>
              <Button variant="outline" className="min-h-11" onClick={() => navigate("/settings")}>Review billing</Button>
            </div>
          </div>
        )}

        {isAuthenticated && checkoutFailure?.ownerId === user?.id && !checkoutRecoveryNeeded && !subscription.hasPending && !liveSubscriber && (
          <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-destructive/40 bg-card p-4 text-center" role="alert">
            <p className="font-semibold">Checkout could not be started</p>
            <p className="mt-2 text-sm text-muted-foreground">Your subscription has not been confirmed. Check your billing status before selecting a plan again. Checking status does not start a payment.</p>
            <Button variant="outline" className="mt-3 min-h-11" onClick={() => refetch()}>Check billing status</Button>
          </div>
        )}

        {checkoutCanceled && (
          <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-border bg-card p-4 text-center" role="status">
            {appleIAP.available ? "You returned from PayPal without completing the checkout. Use Settings to review the subscription status." : "You returned without completing PayPal approval. If you already have a pending agreement, use Continue existing PayPal approval or review billing in Settings."}
          </div>
        )}

        {isAuthenticated && isError && (
          <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-destructive/50 p-4 text-center" role="alert">
            <p>We could not verify your subscription. Paid access has not been granted.</p>
            <Button className="ui-hover mt-3 min-h-10 rounded-xl" size="sm" variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
            {error?.message && <p className="sr-only">{error.message}</p>}
          </div>
        )}

        {isAuthenticated && !paidSubscriber && PAID_PLAN_IDS.includes(selectedBeforeSignup) && (
          <p className="mx-auto mt-6 max-w-2xl rounded-xl border border-primary/30 bg-primary/5 p-4 text-center text-sm" role="status">
            Welcome back! Your selected {SUBSCRIPTION_CATALOG[selectedBeforeSignup].name} plan is ready below. Select its upgrade button to continue securely to {appleIAP.available ? "Apple" : "PayPal"}.
          </p>
        )}

        <fieldset className="mt-10">
          <legend className="sr-only">Billing period</legend>
          <div className="mx-auto flex w-full max-w-sm rounded-2xl border border-border bg-card p-1.5">
            {Object.values(BILLING_PERIODS).map((option) => (
              <button
                key={option.id}
                type="button"
                className={`ui-hover min-h-11 flex-1 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  period === option.id ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
                aria-pressed={period === option.id}
                onClick={() => selectPeriod(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-8 grid gap-4 sm:mt-10 sm:gap-6 md:grid-cols-3">
          {PAID_PLAN_IDS.map((planId) => (
            <PlanCard
              key={planId}
              plan={SUBSCRIPTION_CATALOG[planId]}
              period={period}
              badge={period === "monthly" ? (planId === "premium" ? "Best value to get started" : "Maximum power") : copy.badges[planId]}
              cta={!isAuthenticated ? `Sign up for ${SUBSCRIPTION_CATALOG[planId].name}` : appleIAP.available ? "Continue with Apple" : "Continue to PayPal"}
              isCurrent={liveSubscriber && subscription.plan === planId}
              isPaidSubscriber={liveSubscriber}
              isCheckoutPaused={isAuthenticated && (isError || subscription.hasPending || checkoutRecoveryNeeded)}
              isStarting={startingPlan === planId || (isAuthenticated && (isLoading || appleIAP.purchasingProductId === subscriptionSku(planId, period)))}
              onSelect={startCheckout}
              onBillingReview={() => navigate("/settings")}
              onContinueFree={continueFree}
            />
          ))}
          <PlanCard
            plan={SUBSCRIPTION_CATALOG.free}
            period={period}
            isCurrent={!paidSubscriber}
            isPaidSubscriber={paidSubscriber}
            onContinueFree={continueFree}
          />
        </div>

        {liveSubscriber && (
          <div className="mt-8 text-center">
            <p className="mb-3 text-sm text-muted-foreground">Already subscribed? Change your plan without starting another subscription.</p>
            <Button className="min-h-12 rounded-xl" onClick={() => navigate("/settings")}>Manage or upgrade subscription</Button>
          </div>
        )}
        <div className="mt-8 text-center">
          {appleIAP.available && (
            <div className="mb-4">
              <Button
                className="ui-hover min-h-11 rounded-xl px-5"
                variant="outline"
                disabled={appleIAP.restoring}
                onClick={appleIAP.restore}
              >
                {appleIAP.restoring && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Restore Purchases
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">Already subscribed on this device? Restore your purchase to unlock access.</p>
            </div>
          )}
          <Button className="ui-hover min-h-11 rounded-xl px-5" variant="ghost" onClick={continueFree}>Maybe later</Button>
          <p className="mt-2 text-sm text-muted-foreground">Paid subscriptions can be canceled in Settings. Free features remain available; paid access follows the remaining subscription period.</p>
        </div>
      </section>
    </div>
  );
}