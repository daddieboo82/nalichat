import { useState, useEffect, useRef } from "react";
import { captureMarketingAttribution, getMarketingAttribution } from "@/lib/adAttribution";
import { trackProductEvent } from "@/lib/productAnalytics";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { creatorReferralLink } from "@/lib/creatorReferral";
import { copyToClipboard } from "@/lib/clipboard";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  MessageSquare, Music, BarChart3, Sparkles,
  Trophy, ArrowRight, Zap, Shield, Star,
  Headphones, Wand2, FileAudio, ChevronRight, UserCircle, Video, Layers, ShoppingCart,
  SlidersHorizontal, Tag, FolderKanban, MapPin, Mic, FolderOpen
} from "lucide-react";
import { motion } from "framer-motion";
import QuickStartGuide from "@/components/home/QuickStartGuide";
import DonationButton from "@/components/home/DonationButton";
import AffiliateLinksSection from "@/components/home/AffiliateLinksSection";
import StudioTutorial from "@/components/home/StudioTutorial";
import PublicStudioPreview from "@/components/home/PublicStudioPreview";
import HowItWorks from "@/components/home/HowItWorks";
import InteractiveWizard from "@/components/onboarding/InteractiveWizard";
import WelcomeTour from "@/components/onboarding/WelcomeTour";

import { sounds } from "@/hooks/use-sound";
import { useAuth } from "@/lib/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { recentOwnedStudioSession } from "@/lib/recentOwnedStudioSession";
import PullToRefresh from "@/components/layout/PullToRefresh";
import Logo from "@/components/branding/Logo";
import AdSlot from "@/components/ads/AdSlot";
import { getLastVisitedWorld, rememberWorldContext, WORLD_CONTEXTS, WORLD_ORDER } from "@/lib/nalibaseWorldContext";

const PLAZA_WORLD_DETAILS = Object.freeze({
  connect: { subtitle: "NaliChat", icon: MessageSquare },
  create: { subtitle: "NaliStudio", icon: Music },
  discover: { subtitle: "Creator World", icon: Sparkles },
  share: { subtitle: "Files & Projects", icon: FolderKanban },
  visualize: { subtitle: "Visual World", icon: Video },
  compete: { subtitle: "Challenges", icon: Trophy },
});



const PLAZA_WORLDS = WORLD_ORDER.map((id) => ({
  id,
  title: WORLD_CONTEXTS[id].label,
  storefronts: WORLD_CONTEXTS[id].storefronts,
  gradient: WORLD_CONTEXTS[id].plazaGradient,
  action: `enter_${id}`,
  ...PLAZA_WORLD_DETAILS[id],
}));

function WorldToolLinks({ userId }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {PLAZA_WORLDS.map(({ id, title, subtitle, icon: Icon, gradient, storefronts, action }) => (
        <section key={id} className={`nali-world-card min-w-0 rounded-2xl border border-border bg-gradient-to-br ${gradient} p-4`}>
          <header className="mb-3 flex items-center gap-3">
            <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="font-heading font-bold">{title}</h3>
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            </div>
          </header>
          <ul className="grid grid-cols-2 gap-2">
            {storefronts.map(({ label, path }) => (
              <li key={path} className="min-w-0">
                <Link
                  to={path}
                  state={{ fromWorld: id }}
                  onClick={() => {
                    if (!userId) return;
                    rememberWorldContext(id, userId);
                    trackProductEvent("post_login_action", { user_id: userId, source: "nalibase_hub", action, route: path });
                  }}
                  className="flex min-h-11 items-center rounded-xl border border-border bg-background/70 px-2.5 py-1.5 text-sm font-medium leading-tight hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const features = [
  {
    icon: MessageSquare,
    label: "Unlimited Messages",
    path: "/messages",
    description: "Real-time messaging, unlimited voice notes & high-res file sharing",
    gradient: "from-primary to-accent",
    badge: "Included",
  },
  {
    icon: Video,
    label: "Live Jam Rooms",
    path: "/studio",
    description: "Real-time multiplayer Studio co-editing with live audio and video.",
    gradient: "from-accent to-cyan-500",
    badge: "Included",
  },
  {
    icon: Layers,
    label: "AI Stem Engine",
    path: "/studio",
    description: "Instantly separate stems or generate royalty-free background samples on the fly.",
    gradient: "from-indigo-500 to-purple-500",
    badge: "New",
  },
  {
    icon: SlidersHorizontal,
    label: "AI Mastering",
    path: "/studio",
    description: "Automatically master your tracks to industry-standard loudness and clarity.",
    gradient: "from-orange-500 to-red-500",
    badge: "Included",
  },
  {
    icon: FolderKanban,
    label: "Project Management",
    path: "/studio",
    description: "Create projects, organize tracks, set milestones, and manage collaborators & statuses.",
    gradient: "from-teal-500 to-emerald-500",
  },
  {
    icon: Tag,
    label: "AI Tagging",
    path: "/studio",
    description: "Auto-suggest BPM, genre, and key for every track you upload.",
    gradient: "from-fuchsia-500 to-pink-500",
  },
  {
    icon: ShoppingCart,
    label: "Track Discovery",
    path: "/explore",
    description: "Drop your music, discover trending tracks, and connect with other creators.",
    gradient: "from-blue-500 to-indigo-500",
  },
  {
    icon: Wand2,
    label: "AI Cover Art",
    path: "/cover-art",
    description: "Generate stunning album covers for your tracks using AI.",
    gradient: "from-yellow-400 to-orange-500",
  },
  {
    icon: Music,
    label: "Playlists",
    path: "/playlists",
    description: "Curate, share, and vibe to your favorite artist collections",
    gradient: "from-green-500 to-emerald-500",
  },
  {
    icon: Trophy,
    label: "Leaderboard",
    path: "/leaderboard",
    description: "Climb rankings & showcase your talent to the world",
    gradient: "from-pink-500 to-rose-500",
  },
  {
    icon: UserCircle,
    label: "Creator Profile",
    path: "/profile",
    description: "Showcase your portfolio, track achievements, and level up.",
    gradient: "from-violet-500 to-fuchsia-500",
  },
  {
    icon: BarChart3,
    label: "Deep Analytics",
    path: "/analytics",
    description: "Track plays, reach, audience growth & listener engagement",
    gradient: "from-cyan-500 to-blue-500",
    badge: "Included",
  },
];

const creatorBenefits = [
  {
    name: "Create",
    role: "Studio workflow",
    avatar: "C",
    color: "from-primary to-accent",
    quote: "Record, arrange, mix, master, and export from one connected workspace.",
    metric: "All-in-one",
  },
  {
    name: "Collaborate",
    role: "Messaging + sharing",
    avatar: "C",
    color: "from-yellow-500 to-orange-500",
    quote: "Keep conversations, files, project context, and creative feedback together.",
    metric: "Real-time",
  },
  {
    name: "Grow",
    role: "Creator presence",
    avatar: "G",
    color: "from-accent to-cyan-500",
    quote: "Publish your work, build your profile, organize releases, and track engagement.",
    metric: "Built in",
  },
];

const pillars = [
  { icon: Zap, label: "Real-time collaboration", color: "text-yellow-400" },
  { icon: Shield, label: "Your files, your rights", color: "text-green-400" },
  { icon: Star, label: "Community-driven", color: "text-purple-400" },
  { icon: Headphones, label: "High-quality audio", color: "text-accent" },
  { icon: FileAudio, label: "Multi-format support", color: "text-pink-400" },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.1 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

export default function Home() {
  const { user: authUser, isAuthenticated, authChecked } = useAuth();
  const queryClient = useQueryClient();
  const [showWizard, setShowWizard] = useState(false);
  const [showTour, setShowTour] = useState(false);
  // Only treat as logged-in when both the flag and the user record are present,
  // so the greeting disappears instantly on logout.
  const user = isAuthenticated ? authUser : null;
  const location = useLocation();
  const navigate = useNavigate();
  const homepageViewTracked = useRef(false);
  const showFirstAction = Boolean(user?.id && location.state?.setupCompletedBy === user.id);
  const { data: recentSession } = useQuery({
    queryKey: ["home-recent-owned-studio", user?.id],
    queryFn: () => recentOwnedStudioSession(base44.entities.Project, user.id),
    enabled: Boolean(user?.id && authChecked && !showFirstAction),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

  const [referralStatsOwner, setReferralStatsOwner] = useState(null);
  const referralStats = useQuery({
    queryKey: ["creator-referral-stats", user?.id],
    enabled: Boolean(user?.id && referralStatsOwner === user.id && user.onboarding_completed === true),
    retry: false,
    staleTime: 60000,
    gcTime: 0,
    queryFn: async () => {
      const result = await base44.functions.invoke("getCreatorReferralStats", {});
      const data = result?.data;
      if (data?.success !== true || data.action !== "creator_referral_stats" || data.userId !== user.id ||
          !["attributed", "onboarded", "activated"].every(k => Number.isSafeInteger(data.counts?.[k]) && data.counts[k] >= 0) ||
          data.counts.activated > data.counts.onboarded || data.counts.onboarded > data.counts.attributed) throw new Error("Referral statistics unavailable");
      return data.counts;
    },
  });

  // Preserve Google Ads and UTM attribution through the anonymous signup journey.
  useEffect(() => {
    if (!authChecked || homepageViewTracked.current) return;
    homepageViewTracked.current = true;
    captureMarketingAttribution();
    const attribution = getMarketingAttribution();
    trackProductEvent("homepage_view", {
      authenticated: Boolean(user),
      campaign_source: attribution?.utm_source || undefined,
      campaign_medium: attribution?.utm_medium || undefined,
      campaign_name: attribution?.utm_campaign || undefined,
      campaign_landing_path: attribution?.landing_path || undefined,
    });
  }, [authChecked, user]);

  // On phones the Home screen should be immediately usable after onboarding.
  // Keep the tour available from its explicit button, and retain the desktop
  // first-run experience without placing a modal over mobile navigation.
  useEffect(() => {
    if (showFirstAction || !user?.onboarding_completed || user.welcome_tour_completed) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)")?.matches) return;
    const timer = setTimeout(() => setShowTour(true), 1500);
    return () => clearTimeout(timer);
  }, [showFirstAction, user?.id, user?.onboarding_completed, user?.welcome_tour_completed]);

  const lastVisitedWorld = user ? getLastVisitedWorld(user.id) : null;

  // A focused public landing page; the authenticated home below remains unchanged.
  if (!user) {
    return (
      <main className="nali-landing relative min-h-[100dvh] overflow-hidden bg-background text-foreground">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -right-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-primary/15 blur-[100px]" />
          <div className="absolute -bottom-48 -left-40 h-[28rem] w-[28rem] rounded-full bg-accent/10 blur-[100px]" />
        </div>
        <header className="nali-landing-header relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
          <Link to="/" aria-label="NaliBase home" className="flex items-center gap-3"><Logo size={42} glow={false} /><span className="font-heading text-xl font-black tracking-tight">NaliBase</span></Link>
          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Main navigation">
            <Button variant="ghost" className="rounded-xl px-3" asChild><Link to="/login">Log in</Link></Button>
          </nav>
        </header>
        <section className="relative z-10 mx-auto grid min-h-[72vh] max-w-7xl items-center gap-8 px-5 pb-12 pt-4 sm:px-8 sm:pt-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:pb-24">
          <div className="max-w-2xl">
            <h1 className="font-heading text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">Record your next track.<br /><span className="nali-landing-highlight text-primary">Create together.</span></h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">Record, mix and share your music in NaliStudio. Message collaborators and keep your projects together in NaliBase.</p>
            <div className="mt-6 flex flex-col sm:flex-row">
              <Button size="lg" className="nali-landing-primary min-h-12 rounded-xl px-6 text-base font-bold" asChild><Link to="/register?returnTo=%2Fstudio" onClick={() => trackProductEvent("signup_click", { source: "public_landing_hero", cta: "start_recording", target: "/studio" })}>Start Recording <ArrowRight className="ml-2 h-5 w-5" /></Link></Button>
            </div>
            <Link to="/register" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline" onClick={() => trackProductEvent("signup_click", { source: "public_landing_hero", cta: "start_free" })}>Create your free account</Link>
            <Link to="/music-collaboration" onClick={() => trackProductEvent("homepage_demo_click", { source: "public_landing_hero", cta: "see_how_it_works" })} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              See how NaliChat works before joining <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="nali-landing-grid grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><PublicStudioPreview /></div>
            {[
              { icon: MessageSquare, title: "Connect", text: "Chat and collaborate with your people.", tone: "text-primary bg-primary/10" },
              { icon: Music, title: "Create", text: "Bring musical ideas into the Studio.", tone: "text-pink-400 bg-pink-400/10" },
              { icon: Sparkles, title: "Discover", text: "Find creators, sounds, and inspiration.", tone: "text-cyan-400 bg-cyan-400/10" },
              { icon: FolderKanban, title: "Share", text: "Keep creative files and projects together.", tone: "text-violet-400 bg-violet-400/10" },
            ].map((item) => {
              const ItemIcon = item.icon;
              return <div key={item.title} className="nali-landing-card rounded-2xl border border-border/80 bg-card/65 p-5 shadow-sm backdrop-blur-sm transition-colors hover:border-primary/30"><span className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${item.tone}`}><ItemIcon className="h-5 w-5" /></span><h2 className="font-heading text-lg font-bold">{item.title}</h2><p className="mt-1.5 text-sm leading-6 text-muted-foreground">{item.text}</p></div>;
            })}
            <div className="col-span-1 flex items-center gap-3 rounded-2xl border border-border/80 bg-card/40 px-4 py-3 sm:col-span-2"><Shield className="h-5 w-5 shrink-0 text-primary" /><p className="text-sm text-muted-foreground">One home for your creative life, with room to grow.</p></div>
          </div>
        </section>
        <footer className="relative z-10 border-t border-border/70 px-5 py-5 text-center text-xs text-muted-foreground sm:px-8">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <DonationButton variant="hero" />
            <a className="inline-flex min-h-11 items-center font-semibold hover:underline" href="mailto:nalichat@nalichat.org?subject=NaliBase%20Website%20Feedback">Send feedback</a>
          </div>
        </footer>
      </main>
    );
  }

  if (showFirstAction) {
    return (
      <main className="mx-auto flex min-h-[70dvh] max-w-lg flex-col justify-center gap-4 px-5 py-12">
        <h1 className="font-heading text-3xl font-bold">Your profile is ready</h1>
        <Button asChild className="min-h-12 justify-start gap-3">
          <Link to="/studio" replace onClick={() => trackProductEvent("post_login_action", { user_id: user.id, source: "first_setup_action", action: "first_record", route: "/studio" })}><Music className="h-5 w-5" aria-hidden="true" />Record in Studio</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-12 justify-start gap-3">
          <Link to="/messages" replace onClick={() => trackProductEvent("post_login_action", { user_id: user.id, source: "first_setup_action", action: "first_message_open", route: "/messages" })}><MessageSquare className="h-5 w-5" aria-hidden="true" />Send a message</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-12 justify-start gap-3">
          <Link to="/files" replace onClick={() => trackProductEvent("post_login_action", { user_id: user.id, source: "first_setup_action", action: "first_files_open", route: "/files" })}><FolderOpen className="h-5 w-5" aria-hidden="true" />Share files</Link>
        </Button>
        <Button asChild variant="ghost" className="min-h-11">
          <Link to="/pricing?source=first_setup_action" replace onClick={() => trackProductEvent("upgrade_click", { user_id: user.id, source: "first_setup_action", cta: "explore_premium" })}>Explore Premium plans</Link>
        </Button>
        <Button variant="ghost" onClick={() => { trackProductEvent("post_login_action", { user_id: user.id, source: "first_setup_action", action: "first_explore", route: "/" }); navigate("/", { replace: true, state: null }); }}>Explore NaliBase</Button>
      </main>
    );
  }

  return (
    <PullToRefresh onRefresh={() => queryClient.invalidateQueries()} className="h-full overflow-auto bg-background">

      {/* — Hero — */}
      <section className="nali-hub-hero relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden px-4 pb-20 pt-[max(5.5rem,env(safe-area-inset-top))] sm:px-6 sm:pb-28 md:min-h-[700px] md:pt-28">
        {/* Animated blobs */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-[600px] h-[600px] bg-primary/30 rounded-full blur-[100px] animate-float-blob" />
          <div className="absolute -bottom-40 -left-40 w-[600px] h-[600px] bg-accent/30 rounded-full blur-[100px] animate-float-blob" style={{ animationDelay: "-5s" }} />
          <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-accent/20 rounded-full blur-[100px] animate-float-blob" style={{ animationDelay: "-9s" }} />
          <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-yellow-500/20 rounded-full blur-[80px] animate-float-blob" style={{ animationDelay: "-3s" }} />
        </div>

        {/* Subtle grid + vignette for depth on all screens */}
        <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-transparent to-background" />

        <motion.div
          initial={{ opacity: 0, y: -20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, type: "spring", bounce: 0.4 }}
          className="relative z-10 mx-auto max-w-5xl text-center"
        >
          {/* Logo icon */}
          <div className="relative mb-6 flex justify-center sm:mb-8">
            <div className="absolute inset-0 bg-primary/30 blur-2xl rounded-full scale-150 animate-pulse" />
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
              className="relative z-10 flex items-center justify-center shadow-2xl"
            >
              <Logo size={96} glow={false} />
            </motion.div>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.5 }}
            className="mb-6 font-heading text-4xl font-black tracking-tight text-gradient-animate drop-shadow-xl sm:text-5xl md:text-6xl"
          >
            NaliBase
          </motion.h1>

          {/* NaliBase hub: the logged-in home is a launch world, not a dashboard. */}
          {user && (
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="mx-auto mb-8 w-full max-w-5xl text-left">
              <p className="text-center text-xs font-bold uppercase tracking-[0.28em] text-primary">
                Welcome to NaliBase, {(user.display_name || user.full_name)?.split(" ")[0] || "Creator"}
              </p>
              <h2 className="mt-2 text-center font-heading text-3xl font-black sm:text-5xl">Where do you want to go?</h2>
              <p className="mx-auto mt-3 max-w-2xl text-center text-sm text-muted-foreground sm:text-base">Choose a tool to open it directly.</p>
              <nav aria-label="Creator quick actions" className="mx-auto mt-5 grid max-w-3xl grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                {[
                  { label: "Start Recording", detail: "Open Studio", path: "/studio", action: "quick_record", Icon: Mic, primary: true },
                  { label: "My Sessions", detail: "Saved recordings", path: "/projects-summary", action: "quick_sessions", Icon: FolderOpen },
                  { label: "Messages", detail: "Connect with creators", path: "/messages", action: "quick_messages", Icon: MessageSquare },
                ].map(({ label, detail, path, action, Icon, primary }) => (
                  <Link key={path} to={path} onClick={() => trackProductEvent("post_login_action", { user_id: user.id, source: "home_quick_actions", action, route: path })} className={`flex min-h-16 min-w-0 items-center gap-2 rounded-xl border px-3 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${primary ? "col-span-2 border-primary bg-primary text-primary-foreground sm:col-span-1" : "border-border bg-card/80 hover:border-primary/50"}`}>
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0"><span className="block text-sm font-bold leading-tight">{label}</span><span className={`mt-1 block text-xs leading-tight ${primary ? "opacity-90" : "text-muted-foreground"}`}>{detail}</span></span>
                  </Link>
                ))}
              </nav>
              {recentSession && <Link to={`/studio?room=${encodeURIComponent(recentSession.id)}`} onClick={() => trackProductEvent("post_login_action", { user_id: user.id, source: "home_quick_actions", action: "quick_resume_session", route: "/studio" })} className="mx-auto mt-3 flex min-h-16 max-w-3xl items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <FolderOpen className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold">Resume Last Session</span><span className="block truncate text-xs text-muted-foreground">{recentSession.title}</span></span>
                <ArrowRight className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              </Link>}
              {user.onboarding_completed === true && creatorReferralLink(user.id) && (
                <section className="mx-auto mt-4 max-w-3xl rounded-xl border border-border bg-card/60 p-3">
                  <p className="text-sm font-semibold">Invite a creator</p>
                  <p className="mt-1 text-xs text-muted-foreground">Share your personal registration link with a friend.</p>
                  <Button variant="outline" className="mt-2 min-h-11 w-full sm:w-auto" onClick={async () => {
                    const link = creatorReferralLink(user.id);
                    if (await copyToClipboard(link)) toast.success("Referral link copied");
                    else toast.error("Could not copy the referral link.");
                  }}>Copy Referral Link</Button>
                  <Button variant="ghost" className="mt-2 min-h-11 w-full sm:w-auto" onClick={() => {
                    if (referralStatsOwner === user.id) void referralStats.refetch();
                    else setReferralStatsOwner(user.id);
                  }}>View Referral Statistics</Button>
                  {referralStatsOwner === user.id && (
                    <div className="mt-3 space-y-2 text-xs" aria-live="polite">
                      {referralStats.isFetching ? <p>Loading referral statistics…</p> : referralStats.isError ? <p>Referral statistics unavailable. Try again.</p> : referralStats.data && (
                        <dl className="grid grid-cols-3 gap-2">
                          {[[ "Referred", "attributed" ], [ "Onboarded", "onboarded" ], [ "Active creators", "activated" ]].map(([label,key]) => (
                            <div key={key} className="rounded-lg border border-border p-2"><dt className="text-muted-foreground">{label}</dt><dd className="text-lg font-bold">{referralStats.data[key]}</dd></div>
                          ))}
                        </dl>
                      )}
                      <p className="text-muted-foreground">Active creators have saved an audio session or published audio. Referral rewards are not yet available.</p>
                    </div>
                  )}
                </section>
              )}
              <div className="mx-auto mt-6 max-w-3xl" aria-label="NaliBase Central Plaza map">
                <div className="flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-[0.22em] text-foreground/45">
                  <span className="h-px flex-1 bg-gradient-to-r from-transparent to-white/15" />
                  <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5">You are here · Central Plaza</span>
                  <span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/15" />
                </div>
                <div className="relative mx-auto mt-2 h-5 max-w-2xl" aria-hidden="true">
                  <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-gradient-to-b from-white/20 to-transparent" />
                  <motion.span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-full bg-white/70 shadow-[0_0_12px_rgba(255,255,255,.55)]" animate={{ y: [0, 12, 0], opacity: [.45, 1, .45] }} transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }} />
                </div>
              </div>
              <Link to="/meetings" className="nali-hub-room group mx-auto mb-5 flex min-h-24 max-w-3xl items-center gap-4 rounded-2xl border border-violet-400/35 bg-gradient-to-r from-violet-700/25 via-slate-800/20 to-cyan-500/15 px-5 py-4 text-left shadow-lg transition hover:border-violet-300/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-400/20 text-violet-200"><Video className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1"><span className="block text-[10px] font-black uppercase tracking-[.2em] text-violet-200">Private video rooms</span><span className="mt-1 block font-heading text-lg font-black">Meeting Hub</span><span className="block text-xs text-foreground/70">Host business meetings and artist listening parties.</span></span>
                <ArrowRight className="h-5 w-5 shrink-0 text-violet-200" />
              </Link>
              <Link to="/battles" onClick={() => trackProductEvent("post_login_action", { user_id: user.id, source: "nalibase_hub", action: "enter_battle_arena" })} className="nali-hub-room group mx-auto mb-5 flex min-h-24 max-w-3xl items-center gap-4 rounded-2xl border border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-700/25 via-purple-800/20 to-amber-500/15 px-5 py-4 text-left shadow-lg backdrop-blur-xl transition hover:border-fuchsia-300/60 hover:bg-white/[.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-fuchsia-400/20 text-fuchsia-200"><Trophy className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1"><span className="block text-[10px] font-black uppercase tracking-[0.2em] text-fuchsia-200">Live rap & singing</span><span className="mt-1 block font-heading text-lg font-black">Enter Battle Arena</span><span className="block text-xs text-foreground/70">Watch a live battle or challenge another artist with your track.</span></span>
                <ArrowRight className="h-5 w-5 shrink-0 text-fuchsia-200 transition-transform group-hover:translate-x-1" />
              </Link>
              {lastVisitedWorld && (
                <div className="mb-4 flex justify-center">
                  <Link to={lastVisitedWorld.storefronts[0].path} state={{ fromWorld: lastVisitedWorld.id }} onClick={() => trackProductEvent("post_login_action", { user_id: user.id, source: "nalibase_hub", action: `return_${lastVisitedWorld.id}` })} className={`group relative inline-flex items-center gap-3 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br ${lastVisitedWorld.plazaGradient} px-4 py-3 text-left shadow-lg backdrop-blur-xl transition hover:border-white/25 hover:shadow-xl`}>
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-foreground/45">Quick access</span>
                    <span className="font-heading text-sm font-black">Open {lastVisitedWorld.storefronts[0].label}</span>
                    <span className="hidden text-xs text-foreground/50 sm:inline">{lastVisitedWorld.name}</span>
                    <ArrowRight className="h-4 w-4 text-foreground/45 transition-transform group-hover:translate-x-1 group-hover:text-foreground" />
                  </Link>
                </div>
              )}
              <WorldToolLinks userId={user.id} />
              <div className="mt-5 flex flex-col items-center gap-2 text-center">
                <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-foreground/50">
                  <MapPin className="h-3 w-3" />
                  Central Plaza · Six worlds
                </div>
                <p className="text-xs text-muted-foreground">One identity. Multiple worlds. Return to NaliBase anytime to choose your next experience.</p>
              </div>
            </motion.div>
          )}

          {!user && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3 }}
              className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-xl border border-primary/40 bg-gradient-to-r from-primary/20 to-accent/20 px-4 py-2 text-xs font-bold text-foreground backdrop-blur-md sm:px-5"
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
              </span>
              THE CREATOR WORKSPACE · PREMIUM POWER WHEN YOU'RE READY
            </motion.div>
          )}

          {!user && (
            <>
              <h1 className="mb-5 font-heading text-4xl font-black leading-[1.02] tracking-tight drop-shadow-xl text-gradient-animate sm:text-6xl md:mb-6 md:text-8xl lg:text-[7rem]">
                Make Music.<br className="hidden md:block" />{" "}
                <span>Connect. Create. Grow.</span>
              </h1>
              <p className="mx-auto mb-5 max-w-3xl text-base font-medium leading-relaxed text-foreground/90 sm:text-xl md:text-2xl">
                Message creators, record and produce in NaliStudio, share files, and build projects together — all in one place.
              </p>
              <p className="mx-auto mb-5 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base md:mb-6">
                Create your account with email. No card. No payment. Start creating immediately.
              </p>
              <div className="mx-auto mb-5 hidden max-w-3xl rounded-2xl border border-primary/25 bg-card/55 p-4 text-left shadow-2xl backdrop-blur-xl sm:block sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-xl bg-primary/15 p-2"><Music className="h-5 w-5 text-primary" /></div>
                  <div>
                    <p className="text-sm font-black text-foreground sm:text-base">Your music workspace is ready when you are.</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">Record and produce in NaliStudio, message creators, and keep project files together. Premium expands the workflow with more AI and advanced creator tools.</p>
                  </div>
                </div>
              </div>
              <div className="mx-auto mb-8 flex max-w-3xl flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-semibold text-foreground/80 sm:text-sm">
                <span className="inline-flex items-center gap-1.5"><Music className="h-4 w-4 text-primary" /> NaliStudio</span>
                <span className="inline-flex items-center gap-1.5"><MessageSquare className="h-4 w-4 text-primary" /> Creator messaging</span>
                <span className="inline-flex items-center gap-1.5"><FolderKanban className="h-4 w-4 text-primary" /> Project sharing</span>
              </div>
            </>
          )}

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center w-full max-w-sm mx-auto sm:max-w-none">
            {user ? null : (
              <>
                <Button size="lg" className="ui-hover min-h-12 w-full rounded-xl bg-gradient-to-r from-primary to-accent px-7 text-base font-semibold glow-primary shimmer-hover hover:opacity-90 sm:w-auto" asChild>
                  <Link
                    to="/register"
                    className="w-full sm:w-auto"
                    onClick={() => trackProductEvent("signup_click", { source: "home_hero", cta: "start_creating_free" })}
                  >
                    <Sparkles className="w-5 h-5 mr-2" />
                    Start Creating Free
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" className="ui-hover min-h-12 w-full rounded-xl border-amber-400/50 bg-amber-400/10 px-6 font-bold text-foreground hover:bg-amber-400/20 sm:w-auto" asChild>
                  <Link
                    to="/pricing?source=home_hero_premium"
                    onClick={() => trackProductEvent("upgrade_click", { source: "home_hero_premium", cta: "compare_premium" })}
                  >
                    <Sparkles className="mr-2 h-4 w-4 text-amber-400" />
                    Explore Premium · $7.99/mo
                  </Link>
                </Button>
                <p className="w-full text-center text-xs text-muted-foreground">Free signup requires no card. Premium subscriptions are optional and billed after your approval.</p>
                <Button size="lg" variant="outline" className="ui-hover min-h-12 w-full rounded-xl border-white/20 bg-card/30 px-7 text-base font-semibold backdrop-blur-xl sm:w-auto" asChild>
                  <a
                    href="#studio-demo"
                    className="w-full sm:w-auto"
                    onClick={() => trackProductEvent("homepage_demo_click", { source: "home_hero", target: "studio_tutorial" })}
                  >
                    <Video className="w-5 h-5 mr-2" />
                    See NaliStudio in Action
                  </a>
                </Button>
              </>
            )}
          </div>

          {/* Trust strip */}
          {!user && (
            <p className="mx-auto mt-5 max-w-xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
             Start creating immediately · Premium unlocks more AI, advanced Studio tools and larger creative workflows
            </p>
          )}
        </motion.div>
      </section>

      {user && (
        <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <AffiliateLinksSection />
        </section>
      )}

      {!user && authChecked && (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-border/60 bg-background/90 px-3 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_40px_rgba(0,0,0,.28)] backdrop-blur-xl sm:hidden">
          <div className="mx-auto flex max-w-md items-center gap-3">
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-xs font-black text-foreground">Start creating free</p>
              <p className="truncate text-[11px] text-muted-foreground">No card · Sign up with email</p>
            </div>
            <Button size="sm" className="min-h-11 shrink-0 rounded-xl bg-gradient-to-r from-primary to-accent px-5 font-bold glow-primary" asChild>
              <Link
                to="/register"
                onClick={() => trackProductEvent("signup_click", { source: "home_mobile_sticky", cta: "start_creating_free" })}
              >
                Start Free
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      )}

      {!user && <>
      {/* — Fast reassurance for visitors deciding whether to continue — */}
      <section className="relative z-10 border-y border-border/70 bg-card/55 px-4 py-5 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div>
            <p className="text-sm font-bold text-foreground sm:text-base">See what NaliChat can do before you sign up.</p>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">Watch the NaliStudio walkthrough, then create your free account when you're ready.</p>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
            <Button variant="outline" className="min-h-11 rounded-xl border-white/20 bg-background/30" asChild>
              <a href="#studio-demo" onClick={() => trackProductEvent("homepage_demo_click", { source: "home_reassurance", target: "studio_tutorial" })}>
                <Video className="mr-2 h-4 w-4" /> Watch Studio Demo
              </a>
            </Button>
            <Button className="min-h-11 rounded-xl bg-gradient-to-r from-primary to-accent" asChild>
              <Link to="/register" onClick={() => trackProductEvent("signup_click", { source: "home_reassurance", cta: "start_free" })}>
                Start Free <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* — Pillar pills — */}
      <section className="relative z-10 overflow-hidden border-b border-border/70 bg-card/50 py-3 backdrop-blur-xl sm:py-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="no-scrollbar flex justify-start gap-2 overflow-x-auto px-4 sm:flex-wrap sm:justify-center sm:gap-3 sm:px-6"
        >
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.label} className="flex shrink-0 items-center gap-2 rounded-full bg-secondary/60 px-4 py-2 text-sm font-medium">
                <Icon className={`w-4 h-4 ${p.color}`} />
                <span className="text-foreground/80">{p.label}</span>
              </div>
            );
          })}
        </motion.div>
      </section>

      <section className="relative z-10 mx-auto max-w-7xl space-y-14 px-4 py-12 sm:space-y-20 sm:px-6 sm:py-16 lg:space-y-24 lg:py-20">

        {/* — What You Can Do — */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="ui-surface relative w-full overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-5 backdrop-blur-xl sm:p-8 md:p-12"
        >
          <div className="absolute -inset-px bg-gradient-to-br from-primary/10 via-transparent to-accent/10 rounded-2xl pointer-events-none" />
          <div className="relative z-10">
            <p className="mb-3 text-xs font-black uppercase tracking-[0.24em] text-primary">The NaliBase Universe</p>
            <h2 className="font-heading font-bold text-3xl md:text-5xl mb-3">Six worlds. One identity. Endless creative movement.</h2>
            <p className="text-foreground/90 text-lg mb-10 max-w-3xl">NaliBase is designed as a universe, not a pile of pages. Every world has a purpose, its own districts and a direct path back to the Hub, so your creative life stays connected as the platform grows.</p>
            
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
              {[
                {
                  title: "🎧 Produce in the Studio",
                  items: ["Full DAW Interface", "Live Video Jam Rooms", "AI Stem Separation", "AI Stem Generation", "AI Mastering", "AI BPM/Genre/Key Tagging"],
                  link: "/studio",
                  linkLabel: "Open Studio"
                },
                {
                  title: "📁 Projects & Organization",
                  items: ["Create & manage projects", "Organize tracks & stems", "Set milestones & statuses", "Folders for files"],
                  link: "/projects-summary",
                  linkLabel: "Manage Projects"
                },
                {
                  title: "💬 Creator Messaging & Collaboration",
                  items: ["Real-time direct & group messaging", "Voice notes & audio sharing", "Real-time co-editing", "Find collaborators", "Secure file sharing"],
                  link: "/messages",
                  linkLabel: "Open Messages"
                },
                {
                  title: "🎨 Create & Share",
                  items: ["Art posts with album art", "AI Cover Art Generation", "Cloud File Storage", "Custom Playlists"],
                  link: "/explore",
                  linkLabel: "Explore"
                },
                {
                  title: "📈 Build Your Presence",
                  items: ["Release your tracks", "Discover creator music", "Climb the leaderboard", "Grow your following"],
                  link: "/leaderboard",
                  linkLabel: "View Leaderboard"
                },
                {
                  title: "👤 Showcase Talent",
                  items: ["Creator Profiles", "Earn Achievements", "Display Portfolio", "Level Up Status"],
                  link: "/profile",
                  linkLabel: "View Profile"
                }
              ].map((block) => (
                <div key={block.title} className="ui-surface ui-hover group flex h-full min-w-0 flex-col break-words rounded-2xl border border-border/60 bg-card/40 p-5 backdrop-blur-xl transition-all duration-300 hover:border-border hover:bg-card/60 focus-within:ring-2 focus-within:ring-primary/30 sm:p-6">
                  <h3 className="font-heading font-bold text-xl mb-4">{block.title}</h3>
                  <ul className="space-y-2 flex-1 mb-6">
                    {block.items.map((item) => (
                      <li key={item} className="flex items-center gap-3 text-foreground/90">
                        <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  {block.link && (
                    <Link to={block.link} className="ui-hover mt-auto inline-flex min-h-11 w-fit items-center gap-2 rounded-xl px-2 text-sm font-semibold text-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-primary/40">
                      {block.linkLabel} <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        <WorldToolLinks />

        {/* — Quick Start Guide — */}
        <QuickStartGuide />

        {/* — Studio Video Tutorial — */}
        <div id="studio-demo" className="scroll-mt-24">
          <StudioTutorial />
        </div>

        {/* — Messaging Hero Card — */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <Link to={user ? "/messages" : "/register"} onClick={() => { if (!user) trackProductEvent("signup_click", { source: "home_messaging_card", cta: "open_messages" }); }}>
            <div className="ui-surface ui-hover group relative cursor-pointer overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-5 backdrop-blur-xl transition-all duration-300 hover:border-border hover:bg-card/70 focus-visible:ring-2 focus-visible:ring-primary/40 sm:p-8 md:p-12">
              <div className="absolute inset-0 bg-gradient-to-r from-primary/0 via-primary/8 to-accent/0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="absolute -bottom-20 -right-20 w-80 h-80 bg-primary/10 rounded-full blur-3xl group-hover:bg-primary/20 transition-colors duration-500" />

              <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-6 md:gap-8">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-xs font-bold tracking-widest text-primary uppercase bg-primary/10 px-3 py-1 rounded-full">Live Collaboration</span>
                  </div>
                  <h2 className="font-heading font-bold text-2xl sm:text-3xl md:text-4xl mb-3 flex items-center gap-3">
                    <MessageSquare className="w-8 h-8 text-primary shrink-0" />
                    Seamless Communication
                  </h2>
                  <p className="text-lg text-foreground/90 mb-6 max-w-xl">
                    Connect instantly with other artists. Share files, exchange ideas, and collaborate without friction. All conversations in one organized inbox.
                  </p>
                  <div className="flex items-center gap-2 text-primary font-semibold group-hover:gap-3 transition-all">
                    Start connecting <ChevronRight className="w-4 h-4" />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-3 md:w-48 md:grid-cols-1 md:gap-3 shrink-0">
                  <div className="bg-primary/10 rounded-2xl p-4 text-center">
                    <p className="text-2xl font-black text-primary">DMs</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Direct & group</p>
                  </div>
                  <div className="bg-accent/10 rounded-2xl p-4 text-center">
                    <p className="text-2xl font-black text-accent">Live</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Real-time</p>
                  </div>
                  <div className="bg-purple-500/10 rounded-2xl p-4 text-center">
                    <p className="text-2xl font-black text-purple-400">24/7</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Always On</p>
                  </div>
                </div>
              </div>
            </div>
          </Link>
        </motion.div>

        {/* — Nali AI Banner — */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="ui-surface relative overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-5 backdrop-blur-xl transition-all duration-300 hover:border-border sm:p-8 md:p-10">
            <div className="absolute -top-20 -right-20 w-72 h-72 bg-primary/15 rounded-full blur-3xl" />
            <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-yellow-500/10 rounded-full blur-2xl" />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-6">
              <div className="w-20 h-20 shrink-0 rounded-3xl bg-gradient-to-br from-yellow-500 via-primary to-accent flex items-center justify-center shadow-lg shadow-primary/30">
                <Sparkles className="w-10 h-10 text-white" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-bold tracking-widest text-yellow-400 uppercase bg-yellow-400/10 px-3 py-1 rounded-full">Meet Nali AI</span>
                </div>
                <h2 className="font-heading font-bold text-2xl md:text-3xl mb-2">Your Personal Music Assistant</h2>
                <p className="text-foreground/90 leading-relaxed">
                  Premium adds NALI.ai for production guidance, track-tag suggestions, Studio help, and creator questions across the app—giving serious creators a faster, deeper workflow.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* — Features Grid — */}
        <div>
          <div className="mb-10 md:mb-12 text-center md:text-left flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <h2 className="font-heading font-black text-3xl sm:text-4xl md:text-5xl mb-4 text-gradient-animate drop-shadow-lg inline-block">Everything You Need</h2>
              <p className="text-foreground/70 text-xl font-medium">One explosive platform. Every tool a music creator could want.</p>
            </div>
          </div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
            >
            {features.map((feature) => {
               const Icon = feature.icon;
               return (
                 <motion.div key={feature.label} variants={itemVariants} className="h-full">
                   <Link to={feature.path} onClick={() => sounds.click()} className="block h-full">
                     <div className="ui-surface ui-hover group relative h-full overflow-hidden rounded-2xl border border-border/60 bg-card/50 backdrop-blur-xl transition-all duration-300 hover:border-border hover:bg-card/70 hover:shadow-[0_8px_32px_-8px_rgba(0,0,0,0.5)] focus-visible:ring-2 focus-visible:ring-primary/40">
                       <div className={`absolute -inset-20 bg-gradient-to-br ${feature.gradient} opacity-0 group-hover:opacity-[0.08] blur-3xl transition-opacity duration-500 pointer-events-none`} />
                       <div className="relative h-full p-6 flex flex-col justify-between">
                         <div className="flex-1">
                           {feature.badge && (
                             <span className={`absolute top-5 right-5 text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-gradient-to-r ${feature.gradient} text-white shadow-lg`}>
                               {feature.badge}
                             </span>
                           )}
                           <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${feature.gradient} flex items-center justify-center mb-5 shadow-lg transition-transform duration-300 group-hover:scale-110`}>
                             <Icon className="w-6 h-6 text-white" />
                           </div>
                           <h3 className="font-heading font-bold text-lg mb-1.5 text-foreground">{feature.label}</h3>
                           <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                         </div>
                         <div className="flex items-center gap-1.5 mt-4 shrink-0 text-xs font-semibold text-primary transition-all duration-300 group-hover:gap-2.5">
                           Explore <ArrowRight className="w-3.5 h-3.5" />
                         </div>
                       </div>
                     </div>
                   </Link>
                 </motion.div>
               );
             })}
          </motion.div>
        </div>

        {/* — Interactive Tutorial — */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-10"
        >
          <div className="ui-surface flex flex-col items-start justify-between gap-6 rounded-2xl border border-border/60 bg-card/50 p-5 backdrop-blur-xl transition-all duration-300 hover:border-border sm:p-8 md:flex-row md:items-center">
            <div>
              <h3 className="font-heading font-bold text-2xl mb-2 text-foreground">Interactive Tutorial</h3>
              <p className="text-muted-foreground text-lg">New to NaliBase? Take our interactive onboarding wizard to get up to speed in seconds.</p>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
              <Button onClick={() => setShowWizard(true)} size="lg" className="ui-hover h-12 w-full rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/20 hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary/50 sm:h-14 sm:w-auto sm:px-8 sm:text-base">
                Start Onboarding Wizard
              </Button>
              {user && (
                <Button onClick={() => setShowTour(true)} variant="outline" size="lg" className="ui-hover h-12 w-full rounded-xl px-5 text-sm font-bold focus-visible:ring-2 focus-visible:ring-primary/40 sm:h-14 sm:w-auto sm:px-8 sm:text-base">
                  Take Welcome Tour
                </Button>
              )}
            </div>
          </div>
        </motion.div>

        <InteractiveWizard open={showWizard} onOpenChange={setShowWizard} />

        <WelcomeTour open={showTour} onClose={() => setShowTour(false)} />

        {/* — How it Works — */}
        <HowItWorks />

        {/* — Creator value — */}
        <div>
          <div className="text-center mb-10">
            <h2 className="font-heading font-bold text-3xl md:text-4xl mb-3">Built for the Creative Workflow</h2>
            <p className="text-foreground/90 text-lg">Core ways NaliBase helps creators move from idea to release</p>
          </div>
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            {creatorBenefits.map((t) => (
              <motion.div key={t.name} variants={itemVariants}>
                <div className="bg-card/50 backdrop-blur-xl border border-border/60 rounded-2xl p-6 h-full hover:border-border hover:bg-card/70 transition-all duration-300">
                  <div className="flex items-center gap-1 mb-4">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                    ))}
                  </div>
                  <p className="text-sm text-foreground/90 leading-relaxed mb-5 italic">"{t.quote}"</p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${t.color} flex items-center justify-center text-white font-bold text-sm`}>
                        {t.avatar}
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{t.name}</p>
                        <p className="text-xs text-muted-foreground">{t.role}</p>
                      </div>
                    </div>
                    {t.metric && (
                      <div className="text-right">
                        <p className="font-bold text-primary text-sm">{t.metric}</p>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>

        {/* — Stats — */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, type: "spring" }}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
          {[
            { value: "Studio", label: "Create & master", from: "from-primary", to: "to-pink-500" },
            { value: "Chat", label: "Message & collaborate", from: "from-accent", to: "to-cyan-400" },
            { value: "Files", label: "Share & organize", from: "from-pink-500", to: "to-purple-500" },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`bg-card/50 backdrop-blur-xl border border-border/60 rounded-2xl p-6 md:p-8 text-center transition-all duration-300 hover:-translate-y-1 hover:border-border hover:bg-card/70 group overflow-hidden relative`}
            >
              <div className={`absolute inset-0 bg-gradient-to-br ${stat.from} ${stat.to} opacity-0 group-hover:opacity-10 transition-opacity duration-500 blur-xl`} />
              <div className="relative z-10">
                <p className={`text-5xl sm:text-6xl md:text-7xl font-black mb-3 bg-gradient-to-br ${stat.from} ${stat.to} bg-clip-text text-transparent tracking-tighter drop-shadow-sm group-hover:scale-110 transition-transform duration-500`}>{stat.value}</p>
                <p className="text-foreground/80 font-bold tracking-wide uppercase text-xs md:text-sm">{stat.label}</p>
              </div>
            </div>
          ))}
        </motion.div>

        {/* — Final CTA — */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, type: "spring" }}
          className="mb-24"
        >
          <div className="ui-surface relative overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-5 text-center backdrop-blur-xl transition-all duration-300 hover:border-border sm:p-12 md:p-16">
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <div className="absolute -top-40 -right-40 w-96 h-96 bg-primary/40 rounded-full blur-[100px] animate-pulse" />
              <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-accent/40 rounded-full blur-[100px] animate-pulse" style={{ animationDelay: '2s' }} />
              <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:4rem_4rem]" />
            </div>
            
            <div className="relative z-10">
              <div className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 mx-auto mb-6 md:mb-8 rounded-[2rem] bg-gradient-to-br from-primary via-accent/60 to-accent flex items-center justify-center glow-primary shadow-2xl animate-float-blob border border-border/60">
                <Sparkles className="w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 text-white" />
              </div>
              <h3 className="font-heading font-black text-4xl sm:text-5xl md:text-7xl mb-4 md:mb-6 text-gradient-animate drop-shadow-xl tracking-tight">
                {user ? `Start Chatting, ${(user.display_name || user.full_name)?.split(" ")[0] || "Creator"}` : "Collaboration Starts Here"}
              </h3>
              <p className="text-lg sm:text-xl text-foreground/90 font-medium mb-8 md:mb-10 max-w-3xl mx-auto leading-relaxed">
                {user
                  ? "Jump into your messages, share your latest ideas, and connect with your team instantly."
                  : "Start creating, move between NaliBase worlds, and unlock Premium power as your workflow grows."}
              </p>
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 justify-center items-center w-full max-w-sm mx-auto sm:max-w-none">
                {user ? (
                    <>
                      <Button size="lg" className="w-full sm:w-auto rounded-2xl h-14 md:h-16 px-6 md:px-10 text-lg md:text-xl font-bold bg-gradient-to-r from-primary to-accent hover:opacity-90 glow-primary transition-all hover:scale-105" asChild>
                        <Link to="/messages" className="w-full sm:w-auto">
                          <MessageSquare className="w-5 h-5 md:w-6 md:h-6 mr-2 md:mr-3" />
                          Open Messages
                        </Link>
                        </Button>

                    </>
                  ) : (
                  <>
                    <Button size="lg" className="w-full sm:w-auto rounded-xl h-14 md:h-16 px-6 md:px-10 text-lg md:text-xl font-bold bg-gradient-to-r from-primary to-accent hover:opacity-90 glow-primary transition-all hover:scale-105 shadow-xl shadow-primary/30" asChild>
                      <Link
                        to="/register"
                        className="w-full sm:w-auto"
                        onClick={() => trackProductEvent("signup_click", { source: "home_bottom_cta", cta: "start_creating_free" })}
                      >
                        <MessageSquare className="w-5 h-5 md:w-6 md:h-6 mr-2 md:mr-3" />
                        Start Free
                        <ArrowRight className="w-5 h-5 md:w-6 md:h-6 ml-2 md:ml-3" />
                      </Link>
                      </Button>
                  </>
                )}
              </div>
              {!user && (
                <p className="mt-8 text-sm font-bold text-muted-foreground tracking-wide uppercase">
                  Create immediately · Upgrade to Premium for the complete creator toolkit
                </p>
              )}
            </div>
          </div>
        </motion.div>

        {!user && (
          <div className="mb-10 text-center">
            <DonationButton variant="hero" />
          </div>
        )}

        </section>
      </>}

      {!user && (
          <div className="mx-auto max-w-3xl px-4 pb-6">
            <AdSlot slot="home-footer" />
          </div>
        )}

      {!user && (
          <footer className="pb-4 text-center text-sm text-muted-foreground">
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
              <Link to="/privacy" className="min-h-11 inline-flex items-center hover:text-foreground">Privacy Policy</Link>
              <Link to="/terms" className="min-h-11 inline-flex items-center hover:text-foreground">Terms of Service</Link>
              <Link to="/login" className="min-h-11 inline-flex items-center hover:text-foreground">Sign In</Link>
              <Link to="/register" className="min-h-11 inline-flex items-center hover:text-foreground" onClick={() => trackProductEvent("signup_click", { source: "public_footer", cta: "create_account" })}>Create Account</Link>
              <Link to="/pricing" className="min-h-11 inline-flex items-center hover:text-foreground">Compare Plans</Link>
              <Link to="/download" className="min-h-11 inline-flex items-center hover:text-foreground">Download Apps</Link>
              <a href="https://discord.gg/hU9WhHNWA" target="_blank" rel="noopener noreferrer" onClick={() => trackProductEvent("discord_invite_click", { source: "public_home", placement: "footer" })} className="min-h-11 inline-flex items-center hover:text-foreground">Join Discord</a>
              <a href="mailto:support@nalichat.org" className="min-h-11 inline-flex items-center hover:text-foreground">Contact Support</a>
            </div>
            <p className="mt-2">NaliBase · Six connected worlds for creativity, entertainment, collaboration, and discovery</p>
          </footer>
        )}

    </PullToRefresh>
  );
}