import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Sparkles, Music, MessageSquare, FolderOpen, ArrowRight, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { sounds } from "@/hooks/use-sound";
import { trackPaywallEvent } from "@/lib/paywallAnalytics";
import { toast } from "sonner";
import { trackProductEvent } from "@/lib/productAnalytics";

const ACTIONS = [
  { icon: Music, label: "Record in Studio", path: "/studio", action: "first_record" },
  { icon: MessageSquare, label: "Send a message", path: "/messages", action: "first_message_open" },
  { icon: FolderOpen, label: "Share files", path: "/files", action: "first_files_open" },
];

export default function WelcomeTour({ open, onClose }) {
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(null);
  const activeAccount = useRef(null);
  const navigate = useNavigate();
  const { user } = useAuth();
  activeAccount.current = user?.id;

  useEffect(() => {
    if (!open || !user?.id) return;
    trackPaywallEvent("entitlement_prompt_view", {
      source: "first_login_welcome_tour", plan: "premium",
    }, user.id);
  }, [open, user?.id]);

  const handleAction = async (path, action) => {
    const id = user?.id;
    if (!id || inFlight.current) return;
    const attempt = {};
    inFlight.current = attempt;
    setSaving(true);
    sounds.click();
    try {
      let timer;
      const res = await Promise.race([
        base44.functions.invoke("updateMyProfile", { welcome_tour_completed: true }),
        new Promise(resolve => { timer = setTimeout(() => resolve(null), 1500); }),
      ]).finally(() => clearTimeout(timer));
      if (activeAccount.current !== id) return;
      if (res?.data?.error || res?.data?.success !== true ||
          res?.data?.action !== "update_my_profile" || res?.data?.userId !== id ||
          !res?.data?.updatedFields?.includes("welcome_tour_completed")) {
        toast.error("Tour progress could not be saved. You can still continue.");
      }
    } catch {
      if (activeAccount.current !== id) return;
      toast.error("Tour progress could not be saved. You can still continue.");
    } finally {
      if (inFlight.current === attempt) {
        inFlight.current = null;
        setSaving(false);
      }
    }
    if (activeAccount.current !== id) return;
    if (path === "/pricing?source=first_login_welcome_tour") {
      trackPaywallEvent("entitlement_prompt_convert", { source: "first_login_welcome_tour", plan: "premium" }, id);
    } else {
      trackPaywallEvent("paywall_dismissed", { source: "first_login_welcome_tour", plan: "free" }, id);
    }
    trackProductEvent("post_login_action", { user_id: id, source: "first_login_welcome_tour", action, route: path || "/" });
    onClose();
    if (path) navigate(path);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            className="nali-onboarding-panel relative w-full max-w-md bg-card border border-border rounded-3xl overflow-hidden shadow-2xl"
          >
            <button
              disabled={saving}
              onClick={() => handleAction(null, "first_explore")}
              className="absolute right-4 top-4 z-10 text-muted-foreground hover:text-foreground p-2 transition-colors"
              aria-label="Dismiss tour"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="max-h-[85dvh] overflow-y-auto p-6 sm:p-8">
              <Sparkles className="mb-3 h-8 w-8 text-primary" aria-hidden="true" />
              <h2 className="font-heading text-2xl font-black">Welcome to NaliBase!</h2>
              <p className="mb-5 mt-2 text-sm text-muted-foreground">Your profile is ready. Choose a free tool to start creating or connecting.</p>
              <div className="space-y-2">
                {ACTIONS.map(({ icon: Icon, label, path, action }) => (
                  <Button key={path} disabled={saving} variant="outline" onClick={() => handleAction(path, action)} className="min-h-12 w-full justify-start gap-3 rounded-xl">
                    <Icon className="h-5 w-5" aria-hidden="true" /> {label} <ArrowRight className="ml-auto h-4 w-4" aria-hidden="true" />
                  </Button>
                ))}
                <Button disabled={saving} variant="ghost" className="min-h-11 w-full" onClick={() => handleAction("/pricing?source=first_login_welcome_tour", "first_premium")}>Explore Premium plans — from $7.99/month</Button>
                <Button disabled={saving} variant="ghost" className="min-h-11 w-full" onClick={() => handleAction(null, "first_explore")}>Continue free</Button>
                {saving && <p role="status" className="text-center text-xs text-muted-foreground">Saving tour preference…</p>}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}