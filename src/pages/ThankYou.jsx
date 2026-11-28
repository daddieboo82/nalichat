import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CheckCircle, Music, ArrowRight, Loader2, CircleAlert } from "lucide-react";
import { motion } from "framer-motion";
import { base44 } from "@/api/base44Client";
import { useSubscription } from "@/hooks/useSubscription";
import { pollForSubscriptionConfirmation } from "@/lib/subscriptionConfirmation";
import { trackPaywallEvent } from "@/lib/paywallAnalytics";
import { CHECKOUT_ATTRIBUTION_KEY, CHECKOUT_RETURN_KEY, CHECKOUT_SUBSCRIPTION_ID_KEY } from "@/lib/subscriptionBilling";
import { getMarketingAttribution } from "@/lib/adAttribution";

// Stripe purchases this page confirms: one-time donations and artist tips.
const SUPPORTED_PURCHASE_TYPES = new Set(["donation", "tip"]);

export default function ThankYou() {
  const [processing, setProcessing] = useState(true);
  const [purchaseVerification, setPurchaseVerification] = useState("processing");
  const [purchaseKind, setPurchaseKind] = useState("donation");
  const [subscriptionConfirmation, setSubscriptionConfirmation] = useState("processing");
  const [subscriptionCheckAttempt, setSubscriptionCheckAttempt] = useState(0);
  const { refetch: refetchSubscription } = useSubscription();

  const urlParams = new URLSearchParams(window.location.search);
  const checkoutId = urlParams.get("checkout_id");
  const subscriptionId = urlParams.get("subscription_id");
  const purchaseToken = urlParams.get("purchase_token");
  const isSubscriptionCheckout = urlParams.get("subscription") === "1";

  const trackVerifiedPurchaseConversion = (checkoutId) => {
    try {
      if (!checkoutId) return;
      const purchaseValueKey = `gads_purchase_value:${checkoutId}`;
      const pendingPurchaseValue = parseFloat(localStorage.getItem(purchaseValueKey) || "0");
      if (!(pendingPurchaseValue > 0) || typeof window.gtag !== "function") return;
      const sentKey = `gads_purchase_sent:${checkoutId}`;
      if (localStorage.getItem(sentKey) === "1") return;
      window.gtag("event", "conversion", {
        send_to: "AW-18416125487/4WavCNzZ5ekcEK-Mv81E",
        value: pendingPurchaseValue,
        currency: "USD",
        transaction_id: checkoutId,
      });
      localStorage.setItem(sentKey, "1");
      localStorage.removeItem(purchaseValueKey);
    } catch {
      // Conversion attribution must not interfere with confirmed access.
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const confirmation = new AbortController();

    const confirmSubscription = async () => {
      let checkoutAttribution = null;
      try {
        const raw = sessionStorage.getItem(CHECKOUT_ATTRIBUTION_KEY);
        checkoutAttribution = raw ? JSON.parse(raw) : null;
        try { sessionStorage.removeItem(CHECKOUT_RETURN_KEY); } catch {}
      } catch {}
      let expectedPayPalAgreementId = null;
      try { expectedPayPalAgreementId = sessionStorage.getItem(CHECKOUT_SUBSCRIPTION_ID_KEY); } catch {}
      setSubscriptionConfirmation("processing");
      const result = await pollForSubscriptionConfirmation({
        signal: confirmation.signal,
        fetchStatus: async () => {
          const queryResult = await refetchSubscription();
          if (queryResult.error) throw queryResult.error;
          const subscription = queryResult.data;
          // A different existing Premium agreement must not confirm this
          // returned checkout. The backend still owns actual paid access.
          if (expectedPayPalAgreementId && subscription?.hasPaidAccess === true &&
              subscription?.verifiedPayPalAgreementId !== expectedPayPalAgreementId) {
            return { ...subscription, hasPaidAccess: false };
          }
          return subscription;
        },
      });
      if (confirmation.signal.aborted) return;

      const matchesReturnedAgreement =
        Boolean(expectedPayPalAgreementId) &&
        expectedPayPalAgreementId === result.subscription?.verifiedPayPalAgreementId;
      // A browser with no checkout agreement evidence may already have an
      // active Premium account. Display access without claiming a new sale.
      if (result.outcome === "confirmed" && !matchesReturnedAgreement) {
        setSubscriptionConfirmation("account_active");
        return;
      }
      setSubscriptionConfirmation(result.outcome);
      if (result.outcome === "confirmed") {
        const verifiedSubscriptionRecordId = result.subscription.subscriptionRecordId;
        // Provider returns may contain only ?subscription=1. Never reuse an
        // "unknown" key across distinct, verified paid subscription records.
        const verifiedTransactionKey =
          expectedPayPalAgreementId &&
          expectedPayPalAgreementId === result.subscription.verifiedPayPalAgreementId
            ? verifiedSubscriptionRecordId || null : null;
        if (verifiedTransactionKey) trackVerifiedPurchaseConversion(checkoutId || subscriptionId || verifiedTransactionKey);
        const analyticsKey = verifiedTransactionKey
          ? `nalichat_subscription_confirmation:${verifiedTransactionKey}`
          : null;
        let alreadyTracked = false;
        try {
          alreadyTracked = !analyticsKey || localStorage.getItem(analyticsKey) === "1";
          if (analyticsKey) localStorage.setItem(analyticsKey, "1");
        } catch {
          // Analytics dedupe is best-effort; never block a confirmed purchase.
        }
        if (!alreadyTracked) {
          const attribution = getMarketingAttribution();
          trackPaywallEvent(
            result.subscription.isTrialing ? "trial_started" : "purchase_completed",
            {
              plan: result.subscription.plan,
              billing_period: result.subscription.billingPeriod || "unknown",
              source: checkoutAttribution?.source || "subscription_thank_you",
              upgrade_feature: checkoutAttribution?.feature || undefined,
              checkout_sku: checkoutAttribution?.sku || undefined,
              campaign_source: attribution?.utm_source || undefined,
              campaign_medium: attribution?.utm_medium || undefined,
              campaign_name: attribution?.utm_campaign || undefined,
              campaign_term: attribution?.utm_term || undefined,
              campaign_content: attribution?.utm_content || undefined,
              campaign_landing_path: attribution?.landing_path || undefined,
              google_ads_click: Boolean(attribution?.gclid || attribution?.gbraid || attribution?.wbraid),
            },
          );
        }
        try { sessionStorage.removeItem(CHECKOUT_ATTRIBUTION_KEY); sessionStorage.removeItem(CHECKOUT_SUBSCRIPTION_ID_KEY); } catch {}
      } else if (result.outcome === "failed" || result.outcome === "timeout") {
        const attribution = getMarketingAttribution();
        trackPaywallEvent("subscription_confirmation_unresolved", {
          source: checkoutAttribution?.source || "subscription_thank_you",
          outcome: result.outcome === "timeout" ? "verification_timeout" : "verification_error",
          upgrade_feature: checkoutAttribution?.feature || undefined,
          checkout_sku: checkoutAttribution?.sku || undefined,
          campaign_source: attribution?.utm_source || undefined,
          campaign_medium: attribution?.utm_medium || undefined,
          campaign_name: attribution?.utm_campaign || undefined,
        });
      }
    };

    if (isSubscriptionCheckout) {
      confirmSubscription();
    }
    return () => {
      confirmation.abort();
    };
  }, [checkoutId, subscriptionId, isSubscriptionCheckout, refetchSubscription, subscriptionCheckAttempt]);

  useEffect(() => {
    const processThankYou = async () => {
      // Never attribute a purchase from the return URL alone.
      // Conversion tracking happens only after authoritative payment confirmation.
      if (isSubscriptionCheckout) {
        return;
      }

      // Verify the donation payment through the backend fallback so the return
      // page never trusts Stripe query parameters by themselves.
      if (!checkoutId || !purchaseToken) {
        setPurchaseVerification("failed");
        setProcessing(false);
        return;
      }
      try {
        const res = await base44.functions.invoke('verifyCheckoutPayment', { checkoutId, purchaseToken });
        const verified = res?.data;
        if (
          verified?.success !== true ||
          verified?.checkoutId !== checkoutId ||
          !Array.isArray(verified?.items) ||
          verified.items.length === 0 ||
          verified.items.some((item) => !SUPPORTED_PURCHASE_TYPES.has(item?.type))
        ) {
          setPurchaseVerification("failed");
          setProcessing(false);
          return;
        }
        setPurchaseKind(verified.items[0]?.type === "tip" ? "tip" : "donation");
        if (verified.status === "pending") {
          setPurchaseVerification("pending");
          setProcessing(false);
          return;
        }
        if (verified.status !== "paid") {
          setPurchaseVerification("failed");
          setProcessing(false);
          return;
        }
        setPurchaseVerification("confirmed");
        trackVerifiedPurchaseConversion(checkoutId);
      } catch (err) {
        console.error("Payment verification failed:", err);
        setPurchaseVerification("failed");
        setProcessing(false);
        return;
      }

      setProcessing(false);
    };

    processThankYou();
  }, [checkoutId, purchaseToken, isSubscriptionCheckout]);

  if (isSubscriptionCheckout) {
    const confirmed = subscriptionConfirmation === "confirmed";
    const accountActive = subscriptionConfirmation === "account_active";
    const timedOut = subscriptionConfirmation === "timeout";
    const failed = subscriptionConfirmation === "failed";
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:px-6 sm:py-12">
        <div className="ui-surface w-full max-w-2xl rounded-3xl border border-white/[0.06] bg-card/30 p-5 text-center sm:p-8" aria-live="polite">
          <div className="mb-6 inline-block">
            {subscriptionConfirmation === "processing" ? (
              <Loader2 className="w-20 h-20 text-primary animate-spin" />
            ) : confirmed ? (
              <CheckCircle className="w-20 h-20 text-accent" />
            ) : (
              <CircleAlert className="w-20 h-20 text-amber-500" />
            )}
          </div>

          <h1 className="mb-4 font-heading text-3xl font-black tracking-tight sm:text-5xl">
            {subscriptionConfirmation === "processing"
              ? "Confirming subscription..."
              : confirmed
                ? "You’re upgraded!"
                : accountActive
                  ? "Your paid plan is active"
                : timedOut
                  ? "Still processing"
                  : "We could not verify your subscription"}
          </h1>

          <p className="mb-8 text-base leading-relaxed text-muted-foreground sm:text-xl">
            {subscriptionConfirmation === "processing"
              ? "We are checking the authoritative account status. This can take a moment."
              : confirmed
                ? "Your plan is confirmed. NALI.ai, advanced creator tools, and your upgraded workflow are ready now."
                : accountActive
                  ? "Your account has paid access, but this browser could not link it to the checkout that just returned. No new purchase was recorded."
                : timedOut
                  ? "PayPal returned to NaliChat, but subscription confirmation is still pending. Check billing before trying another checkout to avoid a duplicate charge. Paid access stays locked until verified."
                  : "Subscription status could not be checked. Review existing billing before retrying checkout. No paid access was granted."}
          </p>

          {(confirmed || accountActive) && (
            <div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
              <Button size="lg" className="ui-hover min-h-12 w-full rounded-xl bg-gradient-to-r from-primary to-pink-500 px-8 text-base font-bold hover:opacity-90 sm:w-auto sm:h-14 sm:text-lg" asChild>
                <Link to="/studio">
                  Open Studio
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="ui-hover min-h-12 w-full rounded-xl sm:w-auto" asChild>
                <Link to="/messages">Open Messages</Link>
              </Button>
            </div>
          )}
          {(timedOut || failed) && (
            <div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
              <Button size="lg" onClick={() => {
                setSubscriptionConfirmation("processing");
                setSubscriptionCheckAttempt(attempt => attempt + 1);
              }}>Check subscription status</Button>
              <Button size="lg" variant="outline" asChild>
                <Link to={`/login?returnTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`}>
                  Sign in to confirm access
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/settings">Review billing in Settings</Link>
              </Button>
              <Button size="lg" variant="ghost" asChild>
                <Link to="/messages">Return to NaliBase</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Delayed settlement is not a failed donation and is not proof of payment.
  if (!processing && purchaseVerification === "pending") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8 sm:px-6">
        <div className="ui-surface w-full max-w-2xl rounded-3xl border border-amber-500/20 bg-card/30 p-6 text-center sm:p-8" aria-live="polite">
          <CircleAlert className="mx-auto mb-6 h-16 w-16 text-amber-500" aria-hidden="true" />
          <h1 className="mb-4 font-heading text-3xl font-black">
            {purchaseKind === "tip" ? "Tip payment processing" : "Donation payment processing"}
          </h1>
          <p className="mb-6 text-base text-muted-foreground">
            Stripe has not confirmed that your {purchaseKind === "tip" ? "tip" : "donation"} was paid yet. This may happen with delayed payment methods. Please check again later rather than paying again.
          </p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Button size="lg" onClick={() => window.location.reload()}>Check payment status again</Button>
            <Button size="lg" variant="outline" asChild><Link to="/">Back to NaliChat</Link></Button>
          </div>
        </div>
      </div>
    );
  }

  // ── Standard cart purchase view ──
  if (!processing && purchaseVerification === "failed") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:px-6 sm:py-12">
        <div className="ui-surface w-full max-w-2xl rounded-3xl border border-white/[0.06] bg-card/30 p-5 text-center sm:p-8" aria-live="polite">
          <CircleAlert className="w-20 h-20 text-amber-500 mx-auto mb-6" />
          <h1 className="mb-4 font-heading text-3xl font-black tracking-tight sm:text-5xl">Payment not verified</h1>
          <p className="mb-8 text-base leading-relaxed text-muted-foreground sm:text-xl">
            We could not verify a completed payment for this donation.
          </p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
            <Button size="lg" onClick={() => window.location.reload()}>Try again</Button>
            <Button size="lg" variant="outline" asChild>
              <Link to="/">Back to NaliBase</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:px-6 sm:py-12">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="ui-surface w-full max-w-2xl rounded-3xl border border-white/[0.06] bg-card/30 p-5 text-center sm:p-8"
      >
        <motion.div
          animate={{ rotate: processing ? 360 : 0 }}
          transition={{ duration: processing ? 2 : 0.8 }}
          className="mb-6 inline-block"
        >
          {processing ? (
            <Loader2 className="w-20 h-20 text-primary animate-spin" />
          ) : (
            <CheckCircle className="w-20 h-20 text-accent" />
          )}
        </motion.div>

        <h1 className="mb-4 font-heading text-3xl font-black tracking-tight sm:text-5xl">
          {processing
            ? "Confirming Purchase..."
            : purchaseKind === "tip" ? "Tip Sent!" : "Purchase Complete!"}
        </h1>

        <p className="mb-8 text-base leading-relaxed text-muted-foreground sm:text-xl">
          {processing
            ? "Confirming your payment. This takes just a moment..."
            : purchaseKind === "tip"
              ? "Your tip was confirmed. Thank you for supporting this artist."
              : "Thank you for supporting NaliBase — your donation helps fund ongoing app development."}
        </p>

        {!processing && purchaseKind !== "tip" && (
          <div className="ui-surface mb-8 rounded-2xl border border-primary/30 bg-card p-5 sm:p-8">
            <h2 className="font-heading font-bold text-2xl mb-4 flex items-center justify-center gap-2">
              <Music className="w-6 h-6 text-primary" />
              What's Next?
            </h2>
            <ul className="text-left space-y-3 text-muted-foreground mb-6">
              <li>✓ Create your first project in the Studio</li>
              <li>✓ Upload your tracks and collaborate</li>
              <li>✓ Connect with other artists in Network</li>
              <li>✓ Use AI Mastering on your tracks</li>
            </ul>
          </div>
        )}

        {!processing && (
          <div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
            <Button size="lg" className="ui-hover min-h-12 w-full rounded-xl bg-primary hover:bg-primary/90 sm:w-auto" asChild>
              <Link to="/studio">
                <Music className="w-5 h-5 mr-2" />
                Open Studio
                <ArrowRight className="w-5 h-5 ml-2" />
              </Link>
              </Button>
            <Button size="lg" variant="outline" className="ui-hover min-h-12 w-full rounded-xl sm:w-auto" asChild>
              <Link to="/explore">
                Explore Tracks
              </Link>
              </Button>
          </div>
        )}
      </motion.div>
    </div>
  );
}