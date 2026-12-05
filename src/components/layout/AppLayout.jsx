import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import PageTransition from "@/components/layout/PageTransition";
import { useEffect, useRef, useState } from "react";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { useAuth } from "@/lib/AuthContext";

import DesktopNav from "@/components/navigation/DesktopNav";
import MobileHeader from "@/components/navigation/MobileHeader";
import MobileNav from "@/components/navigation/MobileNav";
import { useSystemTheme } from "@/hooks/use-system-theme";
import { useMediaQuery } from "@/hooks/use-media-query";
import GlobalInviteDialog from "@/components/GlobalInviteDialog";
import GlobalMessageDialog from "@/components/GlobalMessageDialog";
import GlobalHelpDialog from "@/components/GlobalHelpDialog";
import GlobalAudioPlayer from "@/components/audio/GlobalAudioPlayer";
import WorldContinuityBar from "@/components/layout/WorldContinuityBar";
import WorldAtmosphere from "@/components/layout/WorldAtmosphere";
import { Link } from "react-router-dom";
import { Gem, Sparkles } from "lucide-react";
import { useSubscription } from "@/hooks/useSubscription";
import { trackProductEvent } from "@/lib/productAnalytics";
import { premiumBannerOffer, bannerImpressionKey } from "@/lib/premiumBannerOffer";
import { SUBSCRIPTION_CATALOG } from "@/lib/subscriptionCatalog";

export default function AppLayout() {
  const location = useLocation();
  const [showHelp, setShowHelp] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showMessage, setShowMessage] = useState(false);
  const { user, isAuthenticated } = useAuth();
  // The public homepage already provides its own header and signup controls.
  const isPublicHome = location.pathname === '/' && !(isAuthenticated && user);
  const { subscription, hasPaidAccess, isLoading: subscriptionLoading, isError: subscriptionError } = useSubscription();
  const billingReviewNeeded = subscriptionError || subscription.hasPending;
  const offer = premiumBannerOffer(location.pathname);
  const showUpgrade = Boolean(isAuthenticated && user && !subscriptionLoading && !hasPaidAccess && !["/pricing", "/pricingplans"].includes(location.pathname.toLowerCase()));
  const impressionKey = showUpgrade ? bannerImpressionKey(user?.id, offer, billingReviewNeeded) : null;
  const seenOffers = useRef(new Set());
  useEffect(() => {
    if (!impressionKey || seenOffers.current.has(impressionKey)) return;
    seenOffers.current.add(impressionKey);
    trackProductEvent("upgrade_banner_impression", { source: "app_upgrade_banner", user_id: user.id, upgrade_feature: offer.feature });
  }, [impressionKey, offer.feature, user?.id]);
  const price = SUBSCRIPTION_CATALOG.premium.prices.monthly.label;
  const lastUserIdRef = useRef(user?.id || null);
  const audioPlayer = useAudioPlayer();
  const hasAudioPlayer = !!audioPlayer?.currentTrack;
  // Both nav bars used to mount at every viewport and were only hidden with
  // CSS, so the notification bell inside each one ran twice: two /me calls, two
  // notification fetches, two realtime subscriptions and, on every incoming
  // notification, a duplicated toast, sound and push. Mount only the bar the
  // current breakpoint actually shows. `lg` matches the Tailwind classes below.
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  useSystemTheme();

  useEffect(() => {
    const nextUserId = user?.id || null;
    if (lastUserIdRef.current === nextUserId) return;
    lastUserIdRef.current = nextUserId;
    setShowHelp(false);
    setShowInvite(false);
    setShowMessage(false);
  }, [user?.id]);

  return (
    <div className="relative h-screen h-[100dvh] flex flex-col bg-background overflow-hidden">
      <WorldAtmosphere />
      {/* Mobile Header */}
      {!isDesktop && !isPublicHome && <MobileHeader />}

      {/* Storefront continuity — users remain visibly inside their selected NaliBase mall. */}
      <WorldContinuityBar />

      {showUpgrade && (
        <div className="relative z-20 border-b border-amber-400/15 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-pink-500/10 px-3 py-2">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
              <p className="min-w-0 text-xs leading-snug text-foreground/80">
                <strong className="text-foreground">{billingReviewNeeded ? "Review your existing Premium billing" : <>{offer.benefit} <span className="font-normal whitespace-nowrap">from {price}/mo</span></>}</strong>
              </p>
            </div>
            <Link
              to={billingReviewNeeded ? "/settings" : "/pricing?source=app_upgrade_banner&feature=" + encodeURIComponent(offer.feature)}
              onClick={() => trackProductEvent(billingReviewNeeded ? "billing_review_click" : "upgrade_click", { source: "app_upgrade_banner", cta: billingReviewNeeded ? "review_billing" : "see_premium", ...(billingReviewNeeded ? {} : { upgrade_feature: offer.feature }) })}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-black text-black shadow-sm transition hover:bg-amber-300"
            >
              <Gem className="h-3.5 w-3.5" /> {billingReviewNeeded ? "Review billing" : "Compare plans"}
            </Link>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className={`relative z-10 flex-1 overflow-hidden flex flex-col min-h-0 ${isPublicHome ? 'pb-0' : hasAudioPlayer ? 'pb-[calc(8rem+env(safe-area-inset-bottom))] md:pb-[calc(9rem+env(safe-area-inset-bottom))] lg:pb-[5.5rem]' : 'pb-[calc(3.75rem+env(safe-area-inset-bottom))] lg:pb-0'}`}>
        {/* Render incoming routes immediately; waiting for the outgoing fade
            adds needless latency to every mobile tab and feature switch. */}
        <div className="relative flex-1 min-h-0 min-w-0 overflow-hidden">
        <AnimatePresence initial={false} mode="sync">
          <PageTransition key={location.pathname} scroll={!location.pathname.startsWith('/messages')}>
            <Outlet />
          </PageTransition>
        </AnimatePresence>
        </div>
      </main>

      {/* Navigation Bars */}
      {!isDesktop && !isPublicHome && <MobileNav />}
      {isDesktop && !isPublicHome && (
        <DesktopNav
          onMessageClick={() => setShowMessage(true)}
          onInviteClick={() => setShowInvite(true)}
          onHelpClick={() => setShowHelp(true)}
        />
      )}



      {/* Modals */}
      <GlobalInviteDialog open={showInvite} onOpenChange={setShowInvite} />
      <GlobalMessageDialog open={showMessage} onOpenChange={setShowMessage} />
      <GlobalHelpDialog open={showHelp} onOpenChange={setShowHelp} />
      <GlobalAudioPlayer />
    </div>
  );
}