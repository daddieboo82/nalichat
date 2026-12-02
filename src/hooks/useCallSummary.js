import { useCallback, useEffect, useRef, useState } from "react";
// Fail closed until the consent-bound private recording upload is implemented.
export const CALL_SUMMARY_PRIVATE_UPLOAD_READY = false;
async function authorizedUpload() {
  throw new Error("Private call recording storage is not available yet.");
}
function createAiRequestKey(feature, identity) {
  return `${feature}:${identity}`;
}
import {
  CALL_SUMMARY_POLL_MS,
  callSummaryError,
  invokeCallSummary,
} from "@/lib/callSummaryClient";
import { canUploadCallCapture, shouldCaptureCallSummary } from "@/lib/callSummaryCapture";
import { useSubscription } from "@/hooks/useSubscription";

const MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];

function captureFile(chunks, mimeType, sessionId) {
  const type = mimeType || "audio/webm";
  const extension = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
  const blob = new Blob(chunks, { type });
  return new File([blob], `call-${sessionId}.${extension}`, { type });
}

export function useCallSummary({
  callState,
  callEndReason,
  localStream,
  conversation,
  currentUser,
  enabled = true,
}) {
  enabled = enabled && CALL_SUMMARY_PRIVATE_UPLOAD_READY;
  const { hasEntitlement, isLoading: subscriptionLoading } = useSubscription();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const recorderRef = useRef(null);
  const uploadPromiseRef = useRef(Promise.resolve());
  const lastCallRef = useRef(null);
  const endingRef = useRef(false);
  const dataRef = useRef(null);
  const refreshInFlightScopeRef = useRef(null);
  const requestScopeRef = useRef("");
  const requestScope = `${callState?.callId || ""}:${conversation?.id || ""}:${currentUser?.id || ""}`;
  const identityRef = useRef(null);
  identityRef.current = { callId: callState?.callId, conversationId: conversation?.id, userId: currentUser?.id, enabled };
  requestScopeRef.current = requestScope;

  const entitled = hasEntitlement("calls.summary");
  dataRef.current = data;
  if (callState?.callId) lastCallRef.current = callState;

  const applyData = useCallback((next) => {
    const identity = identityRef.current;
    if (next?.session && identity?.enabled && identity.userId
      && next.session.conversation_id === identity.conversationId
      && next.session.participant_ids?.includes(identity.userId)
      && (!identity.callId || next.session.call_id === identity.callId)) {
      setData(next);
      setError(null);
    }
    return next;
  }, []);

  const refresh = useCallback(async () => {
    const activeCallId = callState?.callId;
    const isCurrentSession = !activeCallId || dataRef.current?.session?.call_id === activeCallId;
    const callId = activeCallId || dataRef.current?.session?.call_id;
    const sessionId = isCurrentSession ? dataRef.current?.session?.id : null;
    if (!callId && !sessionId) return null;
    const requestScopeAtStart = requestScopeRef.current;
    if (refreshInFlightScopeRef.current === requestScopeAtStart) return null;
    refreshInFlightScopeRef.current = requestScopeAtStart;
    try {
      const next = await invokeCallSummary("get", {
        call_id: callId,
        session_id: sessionId,
      });
      if (requestScopeRef.current !== requestScopeAtStart) return null;
      return applyData(next);
    } catch (requestError) {
      const details = requestError.callSummary || callSummaryError(requestError);
      if (details.code !== "CALL_SUMMARY_NOT_FOUND") setError(details);
      return null;
    } finally {
      if (refreshInFlightScopeRef.current === requestScopeAtStart) {
        refreshInFlightScopeRef.current = null;
      }
    }
  }, [applyData, callState?.callId]);

  useEffect(() => {
    if (!enabled) return undefined;
    if (!callState?.callId && !data?.session?.id) return undefined;
    refresh();
    const interval = setInterval(refresh, CALL_SUMMARY_POLL_MS);
    return () => clearInterval(interval);
  }, [callState?.callId, data?.session?.id, enabled, refresh]);

  useEffect(() => {
    const loadedConversationId = dataRef.current?.session?.conversation_id;
    if (
      !enabled
      || callState?.callId
      || (loadedConversationId && loadedConversationId !== conversation?.id)
      || loadedConversationId === conversation?.id
      || !conversation?.id
    ) return;
    let cancelled = false;
    const requestedConversationId = conversation.id;
    invokeCallSummary("list", { conversation_id: requestedConversationId })
      .then((next) => {
        if (!cancelled && conversation?.id === requestedConversationId) applyData(next);
      })
      .catch((requestError) => {
        if (cancelled) return;
        const details = requestError.callSummary || callSummaryError(requestError);
        if (details.code !== "CALL_SUMMARY_NOT_FOUND") setError(details);
      });
    return () => {
      cancelled = true;
    };
  }, [
    applyData,
    callState?.callId,
    conversation?.id,
    data?.session?.conversation_id,
    enabled,
  ]);

  const pauseForCaptureFailure = useCallback(async (reason) => {
    const sessionId = dataRef.current?.session?.id;
    if (!sessionId) return;
    try {
      applyData(await invokeCallSummary("pause", { session_id: sessionId, reason }));
    } catch (requestError) {
      setError(requestError.callSummary || callSummaryError(requestError));
    }
  }, [applyData]);

  const stopCapture = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return uploadPromiseRef.current;
    recorder.stop();
    setCapturing(false);
    return uploadPromiseRef.current;
  }, []);

  const ownConsentAccepted = data?.consents?.some(item => item.participant_id === currentUser?.id && item.state === "accepted") === true;

  useEffect(() => {
    const shouldCapture = shouldCaptureCallSummary({
      callStatus: callState?.status,
      captureAllowed: enabled && data?.capture_allowed === true
        && !!callState?.callId && data?.session?.call_id === callState.callId
        && data?.session?.conversation_id === conversation?.id
        && data?.session?.participant_ids?.includes(currentUser?.id)
        && ownConsentAccepted,
      localStream,
    });
    if (!shouldCapture) {
      stopCapture();
      return undefined;
    }
    if (recorderRef.current?.state === "recording") return undefined;
    if (typeof MediaRecorder === "undefined") {
      pauseForCaptureFailure("capture_unavailable");
      return undefined;
    }

    const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported?.(type)) || "";
    let recorder;
    try {
      recorder = new MediaRecorder(
        new MediaStream(localStream.getAudioTracks()),
        mimeType ? { mimeType } : undefined,
      );
    } catch {
      pauseForCaptureFailure("capture_unavailable");
      return undefined;
    }

    const captureSessionId = data?.session?.id;
    const captureStartedAt = new Date().toISOString();
    const captureChunks = [];
    let resolveUpload;
    uploadPromiseRef.current = new Promise((resolve) => {
      resolveUpload = resolve;
    });
    recorder.ondataavailable = (event) => {
      if (event.data?.size) captureChunks.push(event.data);
    };
    recorder.onstop = () => {
      const stoppedAt = new Date().toISOString();
      const currentData = dataRef.current;
      if (recorderRef.current === recorder) recorderRef.current = null;
      if (
        !captureSessionId
        || currentData?.session?.id !== captureSessionId
        || identityRef.current?.conversationId !== currentData?.session?.conversation_id
        || identityRef.current?.userId !== currentUser?.id
        || (identityRef.current?.callId && identityRef.current.callId !== currentData?.session?.call_id)
        || captureChunks.length === 0
        || !canUploadCallCapture(currentData, currentUser?.id)
      ) {
        resolveUpload?.();
        return;
      }
      const file = captureFile(captureChunks, recorder.mimeType, captureSessionId);
      (async () => {
        try {
          const uploaded = await authorizedUpload(file, { accept: "audio" });
          const next = await invokeCallSummary("register_capture", {
            session_id: captureSessionId,
            audio_url: uploaded.file_url,
            mime_type: file.type,
            byte_size: file.size,
            capture_started_at: captureStartedAt,
            capture_ended_at: stoppedAt,
          });
          applyData(next);
        } catch (requestError) {
          setError(requestError.callSummary || callSummaryError(requestError));
          await pauseForCaptureFailure("capture_failed");
        } finally {
          resolveUpload?.();
        }
      })();
    };
    recorderRef.current = recorder;
    recorder.start(1000);
    setCapturing(true);
    return () => {
      if (recorder.state !== "inactive") recorder.stop();
      setCapturing(false);
    };
  }, [
    applyData,
    callState?.status,
    callState?.callId,
    conversation?.id,
    enabled,
    data?.capture_allowed,
    ownConsentAccepted,
    data?.session?.call_id,
    data?.session?.participant_ids?.includes(currentUser?.id),
    data?.session?.conversation_id,
    data?.session?.id,
    localStream,
    pauseForCaptureFailure,
    stopCapture,
    currentUser?.id,
  ]);

  const requestConsent = useCallback(async () => {
    if (!callState?.callId || !conversation?.id) return;
    if (!enabled) return;
    setBusy(true);
    try {
      applyData(await invokeCallSummary("start", {
        call_id: callState.callId,
        conversation_id: conversation.id,
        accept_terms: true,
      }));
    } catch (requestError) {
      setError(requestError.callSummary || callSummaryError(requestError));
    } finally {
      setBusy(false);
    }
  }, [applyData, callState?.callId, conversation?.id, enabled]);

  const respondConsent = useCallback(async (decision) => {
    const sessionId = dataRef.current?.session?.id;
    if (!sessionId) return;
    setBusy(true);
    try {
      applyData(await invokeCallSummary("consent", { session_id: sessionId, decision }));
    } catch (requestError) {
      setError(requestError.callSummary || callSummaryError(requestError));
    } finally {
      setBusy(false);
    }
  }, [applyData]);

  const finishCall = useCallback(async (reason = "ended") => {
    const sessionId = dataRef.current?.session?.id;
    if (!sessionId || endingRef.current) return;
    endingRef.current = true;
    try {
      await stopCapture();
      applyData(await invokeCallSummary("end", { session_id: sessionId, reason }));
    } catch (requestError) {
      setError(requestError.callSummary || callSummaryError(requestError));
    } finally {
      endingRef.current = false;
    }
  }, [applyData, stopCapture]);

  useEffect(() => {
    if (callState) return;
    const previous = lastCallRef.current;
    if (!previous) return;
    lastCallRef.current = null;
    if (!enabled || !dataRef.current?.session?.id || dataRef.current.session.call_id !== previous.callId || dataRef.current.session.conversation_id !== conversation?.id) return;
    finishCall(callEndReason === "call_failed" ? "call_failed" : "ended");
    lastCallRef.current = null;
  }, [callEndReason, callState, finishCall, enabled, conversation?.id]);

  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
    };
  }, []);

  useEffect(() => {
    if (
      callState?.callId
      && data?.session?.call_id
      && callState.callId !== data.session.call_id
    ) {
      setData(null);
      setError(null);
    }
  }, [callState?.callId, data?.session?.call_id]);

  useEffect(() => {
    if (data?.session?.conversation_id && data.session.conversation_id !== conversation?.id) {
      setData(null);
      setError(null);
    }
  }, [conversation?.id, data?.session?.conversation_id]);

  const generate = useCallback(async () => {
    const session = dataRef.current?.session;
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      applyData(await invokeCallSummary("generate", {
        session_id: session.id,
        request_key: createAiRequestKey(
          "call_summary",
          `${session.id}:${(dataRef.current?.summary?.attempts || 0) + 1}`,
        ),
      }));
    } catch (requestError) {
      setError(requestError.callSummary || callSummaryError(requestError));
      await refresh();
    } finally {
      setBusy(false);
    }
  }, [applyData, refresh]);

  const deleteSummary = useCallback(async () => {
    const sessionId = dataRef.current?.session?.id;
    if (!sessionId) return;
    setBusy(true);
    try {
      await invokeCallSummary("delete", { session_id: sessionId });
      setData(null);
      setError(null);
    } catch (requestError) {
      setError(requestError.callSummary || callSummaryError(requestError));
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    data,
    error,
    busy,
    capturing,
    entitled,
    subscriptionLoading,
    currentUserId: currentUser?.id,
    requestConsent,
    respondConsent,
    finishCall,
    generate,
    deleteSummary,
    refresh,
  };
}
