import React, { useState, useEffect, useRef } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { readCreatorReferral, clearCreatorReferral } from "@/lib/creatorReferral";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, CheckCircle2, Music, UserRound, MapPin, CalendarDays, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import OnboardingNaliGuide from "@/components/onboarding/OnboardingNaliGuide";
import { trackProductEvent } from "@/lib/productAnalytics";
import { onboardingLoginPath, safeReturnTo } from "@/lib/authReturnTo";

const PROFILE_LIMITS = { display_name: 120, bio: 2000, location: 200 };

// Retain only the public display name in this tab, scoped to the signed-in account.
const draftKey = id => `nali:onboarding:name:${id}`;
function readNameDraft(id) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey(id)) || 'null');
    if (draft && typeof draft.name === 'string' && Date.now() - draft.at < 86400000) {
      return draft.name.slice(0, PROFILE_LIMITS.display_name);
    }
    sessionStorage.removeItem(draftKey(id));
  } catch { /* Storage can be disabled. */ }
  return null;
}
function writeNameDraft(id, name) {
  if (!id) return;
  try { sessionStorage.setItem(draftKey(id), JSON.stringify({ name, at: Date.now() })); } catch {}
}
function clearNameDraft(id) {
  try { sessionStorage.removeItem(draftKey(id)); } catch {}
}

function LengthHint({ id, value, limit }) {
  const remaining = limit - value.length;
  return (
    <p id={id} className={remaining > 20 ? "sr-only" : "text-xs text-muted-foreground"}>
      {remaining > 20 ? `Maximum ${limit} characters.`
        : remaining < 0 ? `${-remaining} over the ${limit}-character limit.`
        : remaining === 0 ? `${limit}-character limit reached.`
        : `${remaining} of ${limit} characters left.`}
    </p>
  );
}

function destinationAfterSetup() {
  const destination = safeReturnTo();
  const { pathname } = new URL(destination, window.location.origin);
  return /^\/onboarding\/*$/i.test(pathname) ? "/" : destination;
}

export default function Onboarding() {
  const { user, isAuthenticated } = useAuth();
  // Freeze the validated destination for this mounted setup route. React may
  // render the completed-account redirect while the history URL is changing.
  const destination = useRef(destinationAfterSetup()).current;
  useEffect(() => {
    if (user?.id && user.onboarding_completed === true) clearNameDraft(user.id);
  }, [user?.id, user?.onboarding_completed]);
  if (isAuthenticated && user?.id && user.onboarding_completed === true) {
    return <Navigate to={destination} replace />;
  }
  return <OnboardingForm destination={destination} />;
}

function OnboardingForm({ destination }) {
  const { user, checkUserAuth, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const studioDestination = /^\/studio\/*$/i.test(new URL(destination, window.location.origin).pathname);
  
  const [form, setForm] = useState({
    display_name: "",
    birthdate: "",
    bio: "",
    location: ""
  });
  const [formOwnerId, setFormOwnerId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [slowSave, setSlowSave] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const saveInFlightRef = useRef(null);
  const activeUserIdRef = useRef(user?.id);
  activeUserIdRef.current = user?.id;
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [savedProfileOwner, setSavedProfileOwner] = useState(null);
  const [setupError, setSetupError] = useState("");
  const [fieldError, setFieldError] = useState(null);
  const displayNameInput = useRef(null);
  const birthdateInput = useRef(null);
  const [validationRecovery, setValidationRecovery] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [onboardingInteractionTracked, setOnboardingInteractionTracked] = useState(false);

  useEffect(() => {
    if (!user?.id || user.onboarding_completed === true) return;
    trackProductEvent("onboarding_view", { source: "profile_setup", user_id: user.id, destination: studioDestination ? "studio" : "other" });
  }, [user?.id, user?.onboarding_completed, studioDestination]);

  const markOnboardingInteraction = () => {
    if (onboardingInteractionTracked) return;
    setOnboardingInteractionTracked(true);
    trackProductEvent("onboarding_form_interaction", {
      source: "profile_setup",
      stage: "first_field_interaction",
      user_id: user?.id,
    });
  };

  useEffect(() => {
    if (user) {
      if (formOwnerId === user.id && onboardingInteractionTracked) return;
      if (formOwnerId !== user.id) {
        // A previous account's pending save must not lock this account's form.
        saveInFlightRef.current = null;
        setLoading(false);
        setSlowSave(false);
        setCheckingStatus(false);
        setSavedProfileOwner(null);
        setOnboardingInteractionTracked(false);
        setFieldError(null);
        setSetupError("");
        setShowOptionalDetails(false);
        setValidationRecovery(false);
      }
      setForm(f => ({
        ...f,
        display_name: readNameDraft(user.id) ?? (user.display_name || user.full_name || ""),
        birthdate: user.birthdate || "",
        bio: user.bio || "",
        location: user.location || "",
      }));
      setFormOwnerId(user.id);
      setInitializing(false);
    } else if (isAuthenticated === false) {
      // Invalidate pending completion requests before redirecting away. Their
      // eventual success or failure must not update a later signed-in account.
      saveInFlightRef.current = null;
      setLoading(false);
      setSavedProfileOwner(null);
      setFormOwnerId(null);
      window.location.href = onboardingLoginPath();
    }
  }, [user, isAuthenticated, formOwnerId, onboardingInteractionTracked]);

  useEffect(() => {
    if (showOptionalDetails && fieldError?.field === "birthdate") {
      birthdateInput.current?.focus();
    }
  }, [showOptionalDetails, fieldError]);

  const hasOptionalEdits = form.birthdate !== (user?.birthdate || "") ||
    form.bio !== (user?.bio || "") ||
    form.location !== (user?.location || "");

  const profileSaved = Boolean(user?.id && savedProfileOwner === user.id);

  const handleSave = async (displayNameOnly = false) => {
    // A second tap in the same event cycle must not dispatch twice.
    if (loading || saveInFlightRef.current) return;
    setValidationRecovery(false);
    setFieldError(null);
    setSetupError("");
    const submittingUserId = user?.id;

    if (!submittingUserId || formOwnerId !== submittingUserId) {
      toast.error("Your account changed. Please wait for setup to reload.");
      return;
    }
    const displayName = form.display_name.trim();
    if (!profileSaved && !displayName) {
      trackProductEvent("onboarding_validation_blocked", { source: "profile_setup", user_id: submittingUserId, reason: "missing_display_name" });
      setFieldError({ field: "display_name", message: "Please enter your display name." });
      displayNameInput.current?.focus();
      return;
    }
    // The backend accepts only a real YYYY-MM-DD birthdate that is not in
    // the future. Validate locally so mobile users receive a useful message
    // instead of an opaque HTTP 400 during onboarding.
    if (!profileSaved && !displayNameOnly && form.birthdate) {
      const parsed = new Date(form.birthdate + "T00:00:00Z");
      const today = new Date();
      const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthdate) ||
          Number.isNaN(parsed.getTime()) ||
          parsed.toISOString().slice(0, 10) !== form.birthdate ||
          parsed.getTime() > todayUtc) {
        trackProductEvent("onboarding_validation_blocked", { source: "profile_setup", user_id: submittingUserId, reason: "invalid_birthdate" });
        setFieldError({ field: "birthdate", message: "Enter a valid birthdate that is not in the future, or leave it blank." });
        setShowOptionalDetails(true);
        return;
      }
    }

    const saveAttempt = { userId: submittingUserId };
    saveInFlightRef.current = saveAttempt;
    const stillCurrentAttempt = () => activeUserIdRef.current === submittingUserId && saveInFlightRef.current === saveAttempt;
    setLoading(true);
    setSlowSave(false);
    // Once the backend confirms the profile, later auth-refresh failures
    // must not be presented as a failed save to the creator.
    let profileWriteConfirmed = profileSaved;
    try {
      if (!profileSaved) {
        trackProductEvent("onboarding_submit", { source: "profile_setup", user_id: submittingUserId, mode: displayNameOnly ? "name_only" : "full_form" });
        const referrerId = readCreatorReferral();
        if (referrerId && referrerId !== submittingUserId) {
          // Referral attribution is optional. A failed or slow claim must not
          // prevent the creator from completing their profile.
          let timer;
          try {
            const claim = await Promise.race([
              base44.functions.invoke("claimCreatorReferral", { referrerId }),
              new Promise(resolve => { timer = setTimeout(() => resolve(null), 1500); }),
            ]);
            if (stillCurrentAttempt() && claim?.data?.success === true &&
                claim.data.action === "claim_creator_referral" &&
                claim.data.userId === submittingUserId) clearCreatorReferral(referrerId);
          } catch {} finally { clearTimeout(timer); }
          if (!stillCurrentAttempt()) return;
        }
        const res = await base44.functions.invoke("completeOnboarding", {
          display_name: displayName,
          birthdate: displayNameOnly ? "" : form.birthdate,
          bio: displayNameOnly ? (user.bio || "") : form.bio,
          location: displayNameOnly ? (user.location || "") : form.location,
        });
        if (!stillCurrentAttempt()) return;
        if (res?.data?.error) throw new Error(res.data.error);
        if (
          res?.data?.success !== true ||
          res?.data?.action !== "complete_onboarding" ||
          res?.data?.userId !== submittingUserId ||
          res?.data?.onboardingCompleted !== true
        ) throw new Error("Profile setup was not confirmed");
        profileWriteConfirmed = true;
        clearNameDraft(submittingUserId);
        setSavedProfileOwner(submittingUserId);
        trackProductEvent("onboarding_profile_saved", {
          source: "profile_setup",
          user_id: submittingUserId,
        });
      }

      if (!stillCurrentAttempt()) return;
      const refreshedUser = await checkUserAuth();
      if (!stillCurrentAttempt()) return;
      if (
        !refreshedUser?.id ||
        refreshedUser.id !== submittingUserId ||
        refreshedUser.onboarding_completed !== true
      ) {
        throw new Error("Your profile is saved. Select Continue to retry opening NaliBase.");
      }
      
      trackProductEvent("onboarding_complete", {
        user_id: submittingUserId,
        source: "profile_setup",
        destination: studioDestination ? "studio" : "other",
      });

      // SPA navigation — the auth state is already refreshed in React context
      // (checkUserAuth confirmed onboarding_completed), so a full page reload
      // would just re-download JS and re-run the auth probe for nothing.
      navigate(destination, {
        replace: true,
        state: destination === "/" ? { setupCompletedBy: submittingUserId } : undefined,
      });
    } catch (error) {
      if (!stillCurrentAttempt()) return;
      const httpStatus = Number(error?.response?.status ?? error?.status ?? 0);
      const isBadRequest = httpStatus === 400 || /status code 400/.test(String(error?.message || ""));
      const errorDetail = error?.response?.data?.error || error?.data?.error || error?.message || "Failed to complete setup";
      const message = profileWriteConfirmed
        ? "Your profile is saved. Select Continue to retry opening NaliBase."
        : typeof errorDetail === "string" ? errorDetail : "Failed to complete setup";
      trackProductEvent(profileWriteConfirmed ? "onboarding_session_refresh_failed" : "onboarding_save_failed", {
        source: "profile_setup",
        user_id: submittingUserId,
        reason: profileWriteConfirmed ? "session_refresh_failed_after_save" : isBadRequest ? "request_rejected" : "save_or_session_failed",
      });
      setSetupError(message);
      setValidationRecovery(!profileWriteConfirmed && isBadRequest && !displayNameOnly);
    } finally {
      if (stillCurrentAttempt()) {
        saveInFlightRef.current = null;
        setLoading(false);
      }
    }
  };

  // Do not start another mutation while a slow save is unresolved. Let users
  // verify the persisted profile instead, without losing their name draft.
  useEffect(() => {
    if (!loading || !user?.id) return;
    const timer = setTimeout(() => setSlowSave(true), 10000);
    return () => clearTimeout(timer);
  }, [loading, user?.id]);

  const checkPendingSetup = async () => {
    const attempt = saveInFlightRef.current;
    const id = user?.id;
    if (!attempt || !id || checkingStatus) return;
    setCheckingStatus(true);
    try {
      const refreshed = await checkUserAuth();
      if (activeUserIdRef.current !== id || saveInFlightRef.current !== attempt) return;
      if (refreshed?.id === id && refreshed.onboarding_completed === true) {
        clearNameDraft(id);
        saveInFlightRef.current = null;
        setLoading(false);
        navigate(destination, { replace: true });
      } else {
        setSetupError("Setup is not confirmed yet. Your original request may still finish. Check status again instead of submitting twice.");
      }
    } catch {
      if (activeUserIdRef.current === id && saveInFlightRef.current === attempt) {
        setSetupError("Could not verify setup. Check your connection and try checking status again.");
      }
    } finally {
      if (activeUserIdRef.current === id) setCheckingStatus(false);
    }
  };

  if (initializing || (user?.id && formOwnerId !== user.id)) {
    return (
      <div className="flex min-h-screen min-h-[100dvh] items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const returningToSetup = user?.onboarding_completed !== true &&
    Date.parse(user?.created_date) <= Date.now() - 24 * 60 * 60 * 1000;

  const detailsVisible = showOptionalDetails && !profileSaved;
  const submitSection = (
    <>
      {setupError && <p className="text-sm text-destructive" role="alert">{setupError}</p>}
      {loading && slowSave && (
        <div className="space-y-2 rounded-xl border border-border p-3 text-sm" role="status">
          <p>Setup is taking longer than expected. Your display name is retained in this tab.</p>
          <Button type="button" variant="outline" className="min-h-11 w-full" disabled={checkingStatus} onClick={checkPendingSetup}>{checkingStatus ? "Checking setup..." : "Check setup status"}</Button>
        </div>
      )}
      <Button type="submit" disabled={loading} className="ui-hover min-h-12 w-full rounded-xl font-semibold shadow-lg shadow-primary/15" size="lg">
        {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
        {loading ? "Continuing..." : profileSaved ? "Continue" : studioDestination ? "Enter Studio" : "Enter NaliBase"}
      </Button>
    </>
  );

  return (
    <>
    <div className="flex min-h-screen min-h-[100dvh] items-start sm:items-center justify-center overflow-y-auto touch-pan-y overscroll-contain [-webkit-overflow-scrolling:touch] bg-background px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lg:justify-start lg:pl-[6%] xl:pl-[12%]">
      <div className="ui-surface w-full max-w-lg rounded-3xl border border-border/80 bg-card/90 p-5 shadow-2xl backdrop-blur-xl sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 ring-1 ring-primary/20">
            <Music className="h-5 w-5 text-primary" />
          </div>
          <div>
            <p className="font-heading font-bold text-lg leading-tight">{studioDestination ? "One last step before Studio" : "Welcome to NaliBase"}</p>
            <p className="text-xs text-muted-foreground">{studioDestination ? "Choose your display name to start creating. Add other profile details whenever you like." : "Use your display name to finish setup and enter the NaliBase Plaza. You can add profile details later."}</p>
          </div>
        </div>

        {returningToSetup && (
          <p className="mb-4 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-sm">
            Welcome back. Finish your profile below whenever you’re ready.
          </p>
        )}
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          void handleSave(!showOptionalDetails && !hasOptionalEdits);
        }}>
          <div className="space-y-1.5">
            <label htmlFor="setup-display-name" className="flex items-center gap-2 text-sm font-semibold"><UserRound className="h-4 w-4 text-primary" aria-hidden="true" />Display Name <span className="text-primary">*</span></label>
            <Input
              id="setup-display-name"
              maxLength={PROFILE_LIMITS.display_name}
              ref={displayNameInput}
              readOnly={profileSaved}
              autoComplete="nickname"
              enterKeyHint="go"
              aria-required="true"
              aria-invalid={fieldError?.field === "display_name"}
              aria-describedby={fieldError?.field === "display_name" ? "setup-display-name-error setup-display-name-length" : "setup-display-name-length"}
              value={form.display_name}
              onChange={(e) => { if (user?.id === formOwnerId && !profileSaved) writeNameDraft(user.id, e.target.value); markOnboardingInteraction(); setFieldError(error => error?.field === "display_name" ? null : error); setForm(f => ({ ...f, display_name: e.target.value })); }}
              placeholder="What should we call you?"
            className="min-h-11 rounded-xl border-border/70 bg-background/70 focus:border-primary/60 focus:ring-2 focus:ring-primary/20" />
            <p className="text-xs text-muted-foreground">Only your display name is required. Other details can wait.</p>
            <LengthHint id="setup-display-name-length" value={form.display_name} limit={PROFILE_LIMITS.display_name} />
          </div>
          {fieldError?.field === "display_name" && (
            <p id="setup-display-name-error" role="alert" className="text-sm text-destructive">{fieldError.message}</p>
          )}
          {!detailsVisible && submitSection}
          <button
            type="button"
            aria-expanded={detailsVisible}
            aria-controls="setup-optional-details"
            disabled={loading || profileSaved}
            onClick={() => setShowOptionalDetails(open => !open)}
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-border/70 px-3 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Optional profile details
            <ChevronDown aria-hidden="true" className={showOptionalDetails ? "h-4 w-4 rotate-180" : "h-4 w-4"} />
          </button>
          <div id="setup-optional-details" hidden={!detailsVisible} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="setup-birthdate" className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />Birthdate <span className="font-normal text-muted-foreground">(optional)</span></label>
              <Input
                id="setup-birthdate"
                ref={birthdateInput}
                aria-invalid={fieldError?.field === "birthdate"}
                aria-describedby={fieldError?.field === "birthdate" ? "setup-birthdate-error" : undefined}
                type="date"
                value={form.birthdate}
                onChange={(e) => { markOnboardingInteraction(); setFieldError(error => error?.field === "birthdate" ? null : error); setForm(f => ({ ...f, birthdate: e.target.value })); }}
              className="min-h-11 rounded-xl border-border/70 bg-background/70 focus:border-primary/60 focus:ring-2 focus:ring-primary/20" />
            </div>
            {fieldError?.field === "birthdate" && (
              <div>
                <p id="setup-birthdate-error" role="alert" className="text-sm text-destructive">{fieldError.message}</p>
                <Button type="button" variant="outline" className="mt-2 min-h-11 rounded-xl" onClick={() => {
                  setForm(current => ({ ...current, birthdate: "" }));
                  setFieldError(null);
                  birthdateInput.current?.focus();
                }}>
                  Remove birthdate
                </Button>
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="setup-bio" className="text-sm font-semibold">Bio <span className="font-normal text-muted-foreground">(optional)</span></label>
              <Textarea
                id="setup-bio"
                maxLength={PROFILE_LIMITS.bio}
                aria-describedby="setup-bio-length"
                value={form.bio}
                onChange={(e) => { markOnboardingInteraction(); setForm(f => ({ ...f, bio: e.target.value })); }}
                placeholder="A short bio about your music (optional)"
                rows={3}
              className="min-h-[88px] resize-y rounded-xl border-border/70 bg-background/70 focus:border-primary/60 focus:ring-2 focus:ring-primary/20" />
              <LengthHint id="setup-bio-length" value={form.bio} limit={PROFILE_LIMITS.bio} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="setup-location" className="flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 text-primary" aria-hidden="true" />Location <span className="font-normal text-muted-foreground">(optional)</span></label>
              <Input
                id="setup-location"
                maxLength={PROFILE_LIMITS.location}
                aria-describedby="setup-location-length"
                enterKeyHint="go"
                value={form.location}
                onChange={(e) => { markOnboardingInteraction(); setForm(f => ({ ...f, location: e.target.value })); }}
                placeholder="City, Country"
              className="min-h-11 rounded-xl border-border/70 bg-background/70 focus:border-primary/60 focus:ring-2 focus:ring-primary/20" />
              <LengthHint id="setup-location-length" value={form.location} limit={PROFILE_LIMITS.location} />
            </div>
          </div>
          {detailsVisible && submitSection}
          {validationRecovery && (
            <div role="alert" className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
              <p>Profile details were not accepted. You can try again with only your required display name. Optional information will not be saved in that attempt.</p>
              <Button type="button" variant="outline" disabled={loading} className="min-h-11 w-full" onClick={() => handleSave(true)}>Finish with display name only</Button>
            </div>
          )}
          {!profileSaved && !showOptionalDetails && hasOptionalEdits && !validationRecovery && (
            <Button type="button" variant="outline" disabled={loading} className="min-h-11 w-full" onClick={() => handleSave(true)}>
              Finish with display name only
            </Button>
          )}
        </form>
        <OnboardingNaliGuide />
      </div>
    </div>
    </>
  );
}