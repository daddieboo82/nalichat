import { committedStudioTrack } from '@/lib/studioTrackCommit';
import { secureUploadFile } from "@/lib/secureUpload";
import { validateUpload } from "@/lib/uploadValidation";
import { markActivationComplete, trackFirstStudioRecording, trackProductEvent } from "@/lib/productAnalytics";
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, lazy, Suspense } from 'react';
import JSZip from 'jszip';
import { studioAudioExtension, studioAudioMimeForExtension } from '@/lib/studioArchiveAudio';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Play, Square, Circle, Mic, Settings2, Volume2, Save, Download, FastForward, Rewind, Maximize2, Pause, Layers, Keyboard, Upload, Activity, Crosshair, Link2, SlidersHorizontal, Wand2, Image as ImageIcon, Monitor, Users, Video, VideoOff, Loader2, Check, Edit2, ChevronLeft, RefreshCw, ListTodo, AudioLines, Folder, FolderOpen } from 'lucide-react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from '@/lib/utils';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import BounceDialog from '@/components/studio/BounceDialog';
import Metronome from '@/components/studio/Metronome';
import MarkersBar from '@/components/studio/MarkersBar';
import { sounds } from '@/hooks/use-sound';
import { useStudioMobileViewport } from '@/hooks/useStudioMobileViewport';
import '@/styles/studioMobileOrientation.css';
import { usePerformance } from '@/hooks/use-performance';
import { useSubscription } from '@/hooks/useSubscription';
import StudioStatusBanners, { StudioPerformanceNotice } from '@/components/studio/StudioStatusBanners';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getTrackEffects, separateStems, generateMelody, renderMixToWav, renderTunedVocal, audioBufferToWav } from '@/lib/audioProcessing';
import { createMixEngine, needsCrossOrigin } from '@/lib/studioMixEngine';
import { createStudioSpectralHold, waitForStudioMediaSeek } from '@/lib/studioSpectralHold';
import { createStudioSpectralMonitor } from '@/lib/studioSpectralMonitor';
import { voxPitchRatio } from '@/lib/voxShift';
import { prepareStudioSpectralStart } from '@/lib/studioSpectralStart';
import { releaseStudioAudioPlayer } from '@/lib/studioAudioPlayerRelease';
import { startStudioBoundaryPlayback } from '@/lib/studioBoundaryPlayback';
import { renderInstrumentPhrase, isSynthesizable, getInstrument } from '@/lib/instruments';
import { useStudioPresence } from '@/hooks/useStudioPresence';
import { useAuth } from '@/lib/AuthContext';
import LivePresenceBar from '@/components/studio/LivePresenceBar';
import HardwarePreferencesDialog from '@/components/studio/HardwarePreferencesDialog';
const MixerPanel = lazy(() => import('@/components/studio/MixerPanel'));
import KeyboardShortcutsDialog from '@/components/studio/KeyboardShortcutsDialog';
import { studioLaneHeight, studioVisibleWaveformLanes } from '@/lib/studioVisibleWaveformLanes';
import { studioClipWaveformVisible } from '@/lib/studioClipWaveformVisible';
import { studioVisibleRulerTicks } from '@/lib/studioVisibleRulerTicks';
import { studioTimelineZoomLimit } from '@/lib/studioTimelineZoom';
import TrackWaveformSVG from '@/components/studio/TrackWaveformSVG';
import StudioExtras from '@/components/studio/StudioExtras';
import StudioWelcome from '@/components/studio/StudioWelcome';
import StudioDialogs from '@/components/studio/StudioDialogs';
import JamRoomOverlay from '@/components/studio/JamRoomOverlay';
import StudioToolbar2 from '@/components/studio/StudioToolbar2';
import MobileStudioTracks from '@/components/studio/MobileStudioTracks';
import { studioDesktopHandoffUrl } from '@/lib/studioDesktopHandoff';
import { getMobileStudioRecordingStatus } from '@/lib/mobileStudioRecordingStatus';
import { studioCaptureHealth, shouldFinalizeMobilePcm } from '@/lib/studioCaptureHealth';
import { analyzeMobileMicLevel, mobileMicLevelMessage } from '@/lib/mobileMicLevel';
import { createMobileVocalCoach } from '@/lib/mobileVocalCoach';
import { readStudioRecoveryDuration, saveStudioRecoveryTake, studioRecoveryScope } from '@/lib/studioTakeRecovery';
import { startMobileRecordingCheckpoints } from '@/lib/mobileRecordingCheckpoints';
import { startCompressedRecordingCheckpoints } from '@/lib/compressedRecordingCheckpoints';
import MobileStudioRecoveries from '@/components/studio/MobileStudioRecoveries';
import MobileStudioPreflight from '@/components/studio/MobileStudioPreflight';
import MobileTakeReview from '@/components/studio/MobileTakeReview';
import { relatedMobileTakes, studioPlaybackTracksForReview } from '@/lib/mobileTakeComparison';
import { copyToClipboard } from '@/lib/clipboard';
import StudioVideoHelp from '@/components/studio/StudioVideoHelp';
import ExportPurchaseDialog from '@/components/studio/ExportPurchaseDialog';
const PluginRack = lazy(() => import('@/components/studio/PluginRack'));
const VoiceMatchDialog = lazy(() => import('@/components/studio/VoiceMatchDialog'));
import TransportCounter from '@/components/studio/TransportCounter';
import CpuMeter from '@/components/studio/CpuMeter';
import CountInIndicator from '@/components/studio/CountInIndicator';
import PreRollPostRoll from '@/components/studio/PreRollPostRoll';
import ClipGainLine from '@/components/studio/ClipGainLine';
import SpotDialog from '@/components/studio/SpotDialog';
import SelectionRegion from '@/components/studio/SelectionRegion';
import AutomationLane from '@/components/studio/AutomationLane';
import PianoRoll from '@/components/studio/PianoRoll';
import CrossfadeOverlay from '@/components/studio/CrossfadeOverlay';
const BeatDetectiveDialog = lazy(() => import('@/components/studio/BeatDetectiveDialog'));
import TrackCommitDialog from '@/components/studio/TrackCommitDialog';
import TrackHeader from '@/components/studio/TrackHeader';
import BigCounter from '@/components/studio/BigCounter';
const AudioSuiteDialog = lazy(() => import('@/components/studio/AudioSuiteDialog'));
import FadePresetsDialog from '@/components/studio/FadePresetsDialog';
import NudgeValueSelector from '@/components/studio/NudgeValueSelector';
import VcaTrackHeader from '@/components/studio/VcaTrackHeader';
import FolderTrackHeader from '@/components/studio/FolderTrackHeader';
import { useStudioKeyboard } from '@/hooks/useStudioKeyboard';
import { cutStudioClipAtPointer } from '@/lib/studioClipCut';
import { getStudioClipLaneId, groupStudioClipLanes, visibleStudioClipLanes, reorderVisibleStudioClipLanes } from '@/lib/studioClipLanes';
import { isStudioArmedLane } from '@/lib/studioRecordingLanes';
import { applyStudioRecordedTake, studioNewRecordingLaneCount } from '@/lib/studioRecordingTake';
import { setVocalAutoPolish } from '@/lib/studioAutoPolish';
import { selectReconstructionTrack } from '@/lib/studioReconstructionSelection';
import { isPrivateVoiceTrainingEnabled, setPrivateVoiceTrainingEnabled, shouldTrainNaliVoiceTake } from '@/lib/naliVoiceTrainingConsent';
import { trainPrivateNaliVoiceFromRecording, forgetPrivateNaliVoiceTraining } from '@/lib/naliVoicePrivateTraining';
import { studioPlaybackPosition } from '@/lib/studioPlaybackPosition';
import { nextStudioTransportPosition, studioReviewEndPosition } from '@/lib/studioTransportBoundary';
import { studioTransportFrameDelta } from '@/lib/studioTransportDelta';
import { studioSinglePlaybackClock, studioPlaybackTimeAfterStall, studioPlaybackDriftTarget } from '@/lib/studioPlaybackClock';
import { studioPreRollWindow } from '@/lib/studioPreRollWindow';
import { compactStudioWaveform } from '@/lib/studioTrackStripWaveform';
import { studioRecordedWaveform, studioWaveformRegion } from '@/lib/studioRecordedWaveform';
import { createStudioWaveformCache } from '@/lib/studioWaveformCache';
import { analyzeStudioPcmWav, analyzeStudioRemotePcmRegion, analyzeStudioLocalPcmRegion } from '@/lib/studioPcmWaveform';
import { appendStudioLiveWaveform, drawStudioLiveWaveform } from '@/lib/studioLiveWaveform';
import { analyzeStudioCaptureQuality } from '@/lib/studioCaptureQuality';
import { openStudioMicrophone, inspectSharedStudioCaptureSettings, studioMicrophoneErrorMessage } from '@/lib/sharedStudioCapture';
import { createPreferredStudioRecorder } from '@/lib/studioPcmRecorder';
import { openStudioPcmSpool } from '@/lib/studioPcmSpool';
import NaliLatencyControl from '@/components/studio/NaliLatencyControl';
import { readStudioLatencyProfile, safeNaliOverdubCompensation } from '@/lib/naliLatencyEngine';
import { fetchAuthorizedStudioVoiceMessage } from '@/lib/studioMessageVoiceImport';
import { isCurrentStudioHardwareScan } from '@/lib/studioHardwareScan';
import { releasedStudioMidiSustainNotes } from '@/lib/studioMidiSustain';
import { retriggerStudioMidiNote, finalizeStudioMidiNote } from '@/lib/studioMidiRetrigger';
import { studioMidiNoteKey, studioMidiSustainKey } from '@/lib/studioMidiInputKeys';
import { drainStudioDisconnectedMidiNotes } from '@/lib/studioMidiDisconnect';
import { studioRecoverMidiOnAudioFailure } from '@/lib/studioRecoverMidiOnAudioFailure';
import { hydrateStudioTracks, needsStudioWaveformRefresh, applyStudioWaveformRefresh, isWaveformOnlyRefresh } from '@/lib/studioTrackPersistence';
import { hasStudioSaveRevisionChanged } from '@/lib/studioSaveRevision';

const createArmedVocalTrack = (id) => ({
  id, name: "Vocal 1", type: "audio", color: "bg-purple-500",
  volume: 75, pan: 50, muted: false, solo: false, armed: true,
  waveform: [], startTime: 0, duration: 0,
});
const MAX_TRACKS = 999;
const generateWaveform = (len = 8000) => Array.from({ length: len }, (_, i) => Math.min(1, Math.max(0.001, Math.abs((Math.sin(i * 0.1) * Math.cos(i * 0.05)) * (Math.random() * 0.8 + 0.1) * (Math.sin(i * Math.PI / len) * 0.8 + 0.2)) * 2)));

const nextTrackId = (tracks) => {
  const numericIds = tracks
    .map((track) => typeof track.id === 'number' ? track.id : Number(track.id))
    .filter(Number.isFinite);
  return numericIds.length > 0 ? Math.max(...numericIds) + 1 : Date.now();
};

const portableTrackState = (track, audioUrl) => {
  const {
    _optimistic,
    _persistedTrackId,
    ...rest
  } = track;
  return {
    ...rest,
    audioUrl,
    file_url: audioUrl,
    waveform: compactStudioWaveform(track.waveform),
    ...(track._persistedTrackId ? { persisted_track_id: track._persistedTrackId } : {}),
  };
};

// LocalStorage cannot rehydrate object URLs after the browser document closes.
const hasTransientStudioAudio = (tracks) => Array.isArray(tracks) && tracks.some((track) => {
  const sources = [track?.audioUrl, track?.file_url];
  if (Array.isArray(track?.playlists)) {
    track.playlists.forEach((take) => sources.push(take?.audioUrl, take?.file_url));
  }
  return sources.some((url) => typeof url === "string" && url.startsWith("blob:"));
});

async function listPersistedTracks(projectId) {
  const rows = [];
  const pageSize = 200;
  for (let skip = 0; ; skip += pageSize) {
    const page = await base44.entities.Track.filter(
      { project_id: projectId },
      "created_date",
      pageSize,
      skip,
    );
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export default function Studio() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { hasPaidAccess, isLoading: subscriptionLoading } = useSubscription();
  const studioOpenTrackedRef = useRef(false);
  useEffect(() => {
    if (studioOpenTrackedRef.current) return;
    studioOpenTrackedRef.current = true;
    trackProductEvent("studio_open", { route: "/studio", user_id: user?.id || "" });
  }, [user?.id]);
  const studioStorageOwner = user?.id || null;
  const masterFxStorageKey = studioStorageOwner ? `nalistudio_master_fx:${studioStorageOwner}` : null;
  const autosaveStorageKey = studioStorageOwner ? `nalistudio_project_autosave:${studioStorageOwner}` : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const roomId = searchParams.get('room');
  const inviteToken = searchParams.get('invite');
  const voiceMessageId = searchParams.get('voiceMessage');
  const voiceMessageImportRef = useRef(null);
  const {mobile:isMobile,landscape:isLandscapePhone} = useStudioMobileViewport();
  const { isLowEnd } = usePerformance();
  const WAVEFORM_POINTS = isMobile ? 2000 : 8000;
  // Project hydration must not rerun just because the responsive waveform
  // resolution changes; use the latest resolution during an intentional load.
  const waveformPointsRef = useRef(WAVEFORM_POINTS);
  waveformPointsRef.current = WAVEFORM_POINTS;
  const [mobileStudioTab, setMobileStudioTab] = useState('record');
  const [mobileReviewedTakeId, setMobileReviewedTakeId] = useState(null);
  const mobileReviewPanelRef = useRef(null);
  const [mobileDesktopHandoffUrl, setMobileDesktopHandoffUrl] = useState(null);
  const [mobileHandoffSaving, setMobileHandoffSaving] = useState(false);
  const [studioCloudSaving, setStudioCloudSaving] = useState(false);
  const [mobilePageVisible, setMobilePageVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');
  const [mobileTakeFinalizing, setMobileTakeFinalizing] = useState(false);
  const [mobileMicLevel, setMobileMicLevel] = useState(null);
  const [mobileCoachGuidance, setMobileCoachGuidance] = useState(null);
  const [mobileCoachEnabled, setMobileCoachEnabled] = useState(true);
  const [mobileCaptureProgress, setMobileCaptureProgress] = useState({elapsedSeconds:0,checkpointSeconds:0,capturedBytes:0,pcm:false,checkpointError:false});
  const lastSavedStudioProjectRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const waveformTransportBusyRef = useRef(false);
  useLayoutEffect(() => {
    waveformTransportBusyRef.current = isPlaying || isRecording;
  }, [isPlaying, isRecording]);
  const currentTimeRef = useRef(0);
  const timeDisplayRef = useRef(null);
  const recordingIndicatorRefs = useRef({});
  const recordingCanvasRefs = useRef({});
  const analyserRef = useRef(null);
  const dataArrayRef = useRef(null);
  const liveWaveformRef = useRef([]);
  const recordingStartRealRef = useRef(null); // performance.now() at recording start for accurate sync
  const [requestedZoom, setRequestedZoom] = useState(1);
  const [transportHorizon, setTransportHorizon] = useState(100);
  const transportHorizonRef = useRef(100);
  const playheadRef = useRef(null);
  const headerPlayheadRef = useRef(null);

  const formatTime = (seconds) => {
    seconds = Math.max(0, seconds || 0);
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const frames = Math.floor((seconds % 1) * 30);
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}:${frames.toString().padStart(2, '0')}`;
  };

  // Millisecond-precision time for surgical editing tooltips
  const formatTimePrecise = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
  };

  // Floating tooltip for precision editing — DOM-direct to avoid re-renders during drag
  const editTooltipRef = useRef(null);
  const showEditTooltip = (x, y, time) => {
    const el = editTooltipRef.current;
    if (!el) return;
    el.style.opacity = '1';
    el.style.left = `${x + 12}px`;
    el.style.top = `${y - 34}px`;
    el.textContent = formatTimePrecise(time);
  };
  const hideEditTooltip = () => {
    if (editTooltipRef.current) editTooltipRef.current.style.opacity = '0';
  };
  const mediaStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const spectralMonitorRef = useRef(null);
  const monitorRequestedRef = useRef(false);
  const [monitorRequested,setMonitorRequested] = useState(false);
  const clearSpectralMonitor = () => {
    const monitor=spectralMonitorRef.current;spectralMonitorRef.current=null;
    try{monitor?.dispose();}catch{/* audio context may already be closed */}
  };
  const toggleSpectralMonitor = () => {
    if(monitorRequestedRef.current){monitorRequestedRef.current=false;setMonitorRequested(false);clearSpectralMonitor();return;}
    if(isRecording || microphoneStartupRef.current.pending)return;
    monitorRequestedRef.current=true;setMonitorRequested(true);
    toast.info('Headphone monitor enabled for the next take. Use headphones to prevent feedback.');
  };
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingFinalizeInFlightRef = useRef(false);
  const recordingCheckpointRef = useRef(null);
  const mobileCoachRef = useRef(createMobileVocalCoach());
  // Read the existing muted-monitor analyser; no additional microphone
  // stream, audio processing, gain changes, or cloud transfer is involved.
  useEffect(() => {
    if (!isMobile || !isRecording) {setMobileMicLevel(null);setMobileCoachGuidance(null);return undefined;}
    mobileCoachRef.current.reset();
    const samples = new Uint8Array(1024);
    let frames = 0;
    const update = () => {
      const analyser = analyserRef.current;
      if (!analyser || !mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
      analyser.getByteTimeDomainData(samples);
      const level = analyzeMobileMicLevel(samples);
      setMobileMicLevel(level);
      mobileCoachRef.current.push(level);
      if(++frames % 12 === 0) setMobileCoachGuidance(mobileCoachRef.current.analyze());
    };
    update();
    const timer = window.setInterval(update,150);
    return () => window.clearInterval(timer);
  }, [isMobile,isRecording]);
  const mobileCaptureAutoFinishRef = useRef(false);
  useEffect(() => {
    if (!isRecording || !isMobile) return undefined;
    const refresh = () => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state !== 'recording') return;
      const elapsed = recordingStartRealRef.current ? (performance.now()-recordingStartRealRef.current)/1000 : 0;
      const capturedBytes = Number.isFinite(recorder.capturedByteLength)
        ? recorder.capturedByteLength
        : audioChunksRef.current.reduce((total,chunk)=>total+(chunk?.size||0),0);
      const pcm = typeof recorder.snapshot === 'function';
      setMobileCaptureProgress(prev => ({...prev,elapsedSeconds:Math.max(0,elapsed),capturedBytes,pcm,incremental:Boolean(recorder.incrementalStorage),
        ...(recorder.incrementalStorage && capturedBytes > 0 ? {checkpointSeconds: Math.max(prev.checkpointSeconds, elapsed * Math.min(1,recorder.persistedByteLength / capturedBytes))} : {}),
      }));
      if (shouldFinalizeMobilePcm(capturedBytes,pcm,Boolean(recorder.incrementalStorage)) && !mobileCaptureAutoFinishRef.current &&
          !recordingFinalizeInFlightRef.current) {
        mobileCaptureAutoFinishRef.current = true;
        toast.warning(recorder.incrementalStorage ? 'Recording is approaching the incremental capture limit. Finishing this take to preserve the audio captured.' : 'Recording is approaching the phone memory limit. Finishing this take to preserve the audio captured.');
        void toggleRecordRef.current?.();
      }
    };
    refresh();
    const ticker = window.setInterval(refresh,1000);
    return () => window.clearInterval(ticker);
  },[isRecording,isMobile]);
  useEffect(() => {
    const updateVisibility = () => setMobilePageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);
  const recordingOverdubRef = useRef({ hasBackingTrack: false, micDeviceId: null });
  const audioRouteEpochRef = useRef(0);
  const microphoneStartupRef = useRef({ token: 0, pending: false });
  const studioMountedRef = useRef(true);
  const midiActiveNotesRef = useRef(new Map());
  const midiRecordingRef = useRef(false);
  const midiSustainRef = useRef(new Map()), midiAccessRef = useRef(null);
  const studioSaveInFlightRef = useRef(false);
  const studioRestoreInFlightRef = useRef(false);
  const studioDeviceExportInFlightRef = useRef(false);
  // Newly generated demo URLs awaiting an applied track-state commit.
  const pendingDemoAudioCleanupRef = useRef([]);
  // A newly created project already has this tab's working tracks. Skip only
  // its first route-triggered hydration so edits made during upload survive.
  const newlyCreatedProjectHandoffRef = useRef(null);
  const pendingStudioProjectRef = useRef(null);
  const audioElementsRef = useRef({});
  const getTrackAudioRef = useRef(null);
  const playbackStartingRef = useRef(new Map());
  const playbackFailedRef = useRef(new Set());
  const playbackAttemptRef = useRef(0);
  const playbackReviewRef = useRef(null);
  const spectralStartRef = useRef(null);
  const spectralHoldRef = useRef(null);
  if (!spectralHoldRef.current) spectralHoldRef.current=createStudioSpectralHold();
  const spectralEnabled = import.meta.env.VITE_STUDIO_SPECTRAL_PREVIEW === 'true';
  const resetSpectralTransport = () => {
    spectralStartRef.current = null;
    spectralHoldRef.current.cancel();
    const engine = mixEngineRef.current;
    const status = engine?.spectralPlaybackStatus()?.status;
    if (status === 'ready' || status === 'preparing' || status === 'resetting') engine.resetSpectralPlayback();
  };
  const holdSpectralJump = () => {
    const engine=mixEngineRef.current;
    if(!spectralHoldRef.current.pending && engine?.spectralPlaybackStatus()?.status!=='ready')return false;
    spectralHoldRef.current.begin({
      pause:()=>Object.values(audioElementsRef.current).forEach(a=>a.pause()),
      settle:isCurrent=>waitForStudioMediaSeek(()=>tracksRef.current.filter(t=>studioPlaybackPosition(t,currentTimeRef.current).active && t.audioUrl).map(t=>audioElementsRef.current[t.id]).filter(Boolean),isCurrent),
      refresh:()=>engine.refreshSpectralPlayback(),
      onFailure:()=>{engine.resetSpectralPlayback();toast.warning('Spectral reset unavailable; using the existing VoxShift engine.');},
    });
    return true;
  };
  const mixEngineRef = useRef(null);
  const fxFallbackNotifiedRef = useRef(false);
  if (!mixEngineRef.current) mixEngineRef.current = createMixEngine();
  const fileInputRef = useRef(null);
  const [renamingTrack, setRenamingTrack] = useState(null);
  const [newTrackName, setNewTrackName] = useState("");
  const [creatingTrack, setCreatingTrack] = useState(false);
  const [newTrackType, setNewTrackType] = useState('audio');
  const [newTrackCount, setNewTrackCount] = useState(1);
  const [newTrackInstrument, setNewTrackInstrument] = useState('default');
  const [newTrackMidiChannel, setNewTrackMidiChannel] = useState('1');
  const [selectedTrackIds, setSelectedTrackIds] = useState([]);
  const [pianoRollTrackId, setPianoRollTrackId] = useState(null);
  const workspaceRef = useRef(null);
  const [rulerViewport, setRulerViewport] = useState(null);

  const maxTracks = MAX_TRACKS;
  const [recordingStartTime, setRecordingStartTime] = useState(null);
  
  const [editMode, setEditMode] = useState('slip'); // slip, grid, shuffle
  const [activeTool, setActiveTool] = useState('grab'); // zoomer, trim, selector, grab, scrub, pencil, smart (+ Nali cut/fade)
  const [gridSize, setGridSize] = useState(1);

  const [masterVolume, setMasterVolume] = useState(100);
  const [showMixerPanel, setShowMixerPanel] = useState(false);
  const [loopActive, setLoopActive] = useState(false);
  const loopActiveRef = useRef(false);
  useEffect(() => { loopActiveRef.current = loopActive; }, [loopActive]);
  const [metronomeEnabled, setMetronomeEnabled] = useState(false);
  const [countInActive, setCountInActive] = useState(false);
  const skipCountInRef = useRef(false);
  const toggleRecordRef = useRef(null);

  // Pro Tools-style Pre-roll / Post-roll for punch-in recording
  const [preRoll, setPreRoll] = useState(0);
  const [postRoll, setPostRoll] = useState(0);
  const pendingRecordStartRef = useRef(null); // time in seconds when actual recording should begin (after pre-roll)
  const skipPreRollRef = useRef(false);
  const preRollRequestRef = useRef(0);
  const pendingStopAfterRef = useRef(null); // time in seconds when playback should stop (after post-roll)

  // Spot mode dialog — lets the user type exact timecode for a clip
  const [spotDialogOpen, setSpotDialogOpen] = useState(false);
  const [spotClip, setSpotClip] = useState(null);

  // Pro Tools-style selection region (in/out points)
  const [selectionStart, setSelectionStart] = useState(null);
  const [selectionEnd, setSelectionEnd] = useState(null);
  const selectionStartRef = useRef(null);
  const selectionEndRef = useRef(null);
  useEffect(() => { selectionStartRef.current = selectionStart; }, [selectionStart]);
  useEffect(() => { selectionEndRef.current = selectionEnd; }, [selectionEnd]);

  // Session musical settings shown in the transport (BPM, time signature, key)
  const [bpm, setBpm] = useState(120);
  const bpmRef = useRef(120);
  const [bpmInput, setBpmInput] = useState('120');
  useEffect(() => { bpmRef.current = bpm; }, [bpm]);
  const [timeSignature, setTimeSignature] = useState('4/4');
  const [songKey, setSongKey] = useState('C Maj');
  const [audioSettings, setAudioSettings] = useState({ sampleRate: "44.1 kHz", bitDepth: "24-bit", bufferSize: "256" });
  
  const [bounceOpen, setBounceOpen] = useState(false);
  const [projectName, setProjectName] = useState("Untitled Project"); const [pendingTimeSignature, setPendingTimeSignature] = useState(null); const [pendingSongKey, setPendingSongKey] = useState(null);
  const [bounceRedirect, setBounceRedirect] = useState(null);
  const [showPreferencesDialog, setShowPreferencesDialog] = useState(false);
  const [showShortcutsDialog, setShowShortcutsDialog] = useState(false);
  const [showQuickMemo, setShowQuickMemo] = useState(false);
  const [showMilestones, setShowMilestones] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showBeatDetective, setShowBeatDetective] = useState(false);
  const [showCommitDialog, setShowCommitDialog] = useState(false);
  const [showBigCounter, setShowBigCounter] = useState(false);
  const [showAudioSuite, setShowAudioSuite] = useState(false);
  const [showFadePresets, setShowFadePresets] = useState(false);
  const [nudgeValue, setNudgeValue] = useState(0.01); // 10ms default nudge
  
  const [hardware, setHardware] = useState({
    mic: false,
    interface: false,
    output: false,
    midi: false
  });
  const [jamRoomActive, setJamRoomActive] = useState(false);
  const [jamVideoActive, setJamVideoActive] = useState(false);
  const [defaultRole, setDefaultRole] = useState("editor");
  const [canEditProject, setCanEditProject] = useState(!roomId);
  const [projectLoading, setProjectLoading] = useState(Boolean(roomId));
  const [projectLoadError, setProjectLoadError] = useState(false);
  const [projectLoadRetryKey, setProjectLoadRetryKey] = useState(0);
  const [isProcessing, setIsProcessing] = useState(null); // 'separate' | 'generate' | null

  // Real-time collaborator presence
  const { peers: livePeers, setActivity } = useStudioPresence(roomId || 'local_studio');
  
  // Keep track changes and their history journal in the same React state update.
  const [trackState, setTrackState] = useState(() => ({ tracks: [], journal: [] }));
  const tracks = trackState.tracks;
  const setTracks = React.useCallback((updater) => {
    setTrackState(previous => {
      const next = typeof updater === 'function' ? updater(previous.tracks) : updater;
      return next === previous.tracks ? previous : { ...previous, tracks: next };
    });
  }, []);
  const timelineSeconds = useMemo(() => tracks.reduce((end, t) =>
    Math.max(end, (Number(t.startTime) || 0) + (Number(t.duration) || 0) + 15),
    Math.max(100, transportHorizon)), [tracks, transportHorizon]);
  const maxTimelineZoom = studioTimelineZoomLimit(timelineSeconds);
  const zoom = Math.min(requestedZoom, maxTimelineZoom);
  const setZoom = value => setRequestedZoom(previous => {
    const current = Math.min(previous, maxTimelineZoom);
    const next = typeof value === 'function' ? value(current) : value;
    return Number.isFinite(next) ? Math.max(0.5, Math.min(maxTimelineZoom, next)) : current;
  });
  useEffect(() => {
    setRequestedZoom(previous => Math.min(previous, maxTimelineZoom));
  }, [maxTimelineZoom]);

  const timelineLanes = useMemo(() => visibleStudioClipLanes(tracks), [tracks]);
  const visibleWaveformLanes = useMemo(() => studioVisibleWaveformLanes(timelineLanes, rulerViewport), [timelineLanes, rulerViewport]);
  const allStudioLanes = useMemo(() => groupStudioClipLanes(tracks), [tracks]);
  const mixerLanes = useMemo(() => allStudioLanes.map(lane => ({
    ...lane.primary, laneClips: lane.clips,
  })), [allStudioLanes]);
  const timelineHasSolo = useMemo(() => tracks.some(t => t.solo), [tracks]);
  const projectEndMarker = useMemo(() => tracks.reduce((end, t) =>
    Math.max(end, (t.startTime || 0) + (t.duration || 0)), 20), [tracks]);

  const [waveformDetail, setWaveformDetail] = useState(null);
  const detailCacheRef = useRef(null);
  useEffect(() => {
    const abort = new AbortController();
    const cache = createStudioWaveformCache(async url => {
      const response = await fetch(url, { signal: abort.signal });
      if (!response.ok) return null;
      const maxSourceBytes = 16 * 1024 * 1024;
      const declared = Number(response.headers.get('content-length'));
      if (declared > maxSourceBytes) { await response.body?.cancel().catch(() => {}); return null; }
      const reader = response.body?.getReader();
      if (!reader) return null;
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxSourceBytes) { await reader.cancel(); return null; }
          chunks.push(value);
        }
      } finally { reader.releaseLock(); }
      if (abort.signal.aborted) return null;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      const context = new Ctor();
      try { return await context.decodeAudioData(await new Blob(chunks).arrayBuffer()); }
      finally { if (context.state !== 'closed') await context.close().catch(() => {}); }
    });
    detailCacheRef.current = cache;
    return () => { abort.abort(); cache.clear(); detailCacheRef.current = null; };
  }, [roomId, studioStorageOwner]);

  const detailClip = selectedTrackIds.length === 1
    ? tracks.find(t => t.id === selectedTrackIds[0]) : null;
  const detailId = detailClip?.id;
  const detailUrl = detailClip?.audioUrl;
  const detailStart = detailClip?.clipStart || 0;
  const detailDuration = detailClip?.duration || 0;
  const detailPeakCount = detailClip?.waveform?.length || 0;
  const detailSourceDuration = detailClip?.fullDuration || detailDuration;
  useEffect(() => {
    setWaveformDetail(null);
    if (!detailUrl || !detailPeakCount || !detailSourceDuration || isPlaying || isRecording ||
        projectLoading || zoom < 8 || (isMobile && mobileStudioTab !== 'timeline')) return;
    let active = true, timer, revision = 0, rangeController = null, lastRegion = null;
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const schedule = () => {
      clearTimeout(timer);
      rangeController?.abort();
      const request = ++revision;
      timer = setTimeout(async () => {
      if (!workspace) return;
      const track = detailClip;
      const header = workspace.querySelector('.nali-studio-track-headers')?.getBoundingClientRect().width || 0;
      const visibleWidth = Math.max(1, workspace.clientWidth - header);
      const timelineStart = workspace.scrollLeft / (20 * zoom);
      const start = Math.max(detailStart, detailStart + timelineStart - (track.startTime || 0));
      const end = Math.min(detailStart + detailDuration, detailStart + timelineStart + visibleWidth / (20 * zoom) - (track.startTime || 0));
      const points = Math.min(8192, Math.ceil(visibleWidth * 2));
      if (end <= start || points <= (end - start) / detailSourceDuration * detailPeakCount * 2) return;
      // Reuse the last measured region when it already covers the viewport.
      // Keep it local to this effect (same clip, source, zoom and project).
      if (lastRegion && lastRegion.startTime <= start &&
          lastRegion.startTime + lastRegion.duration >= end &&
          lastRegion.waveform.length / lastRegion.duration >= points / (end - start) * 0.9) return;
      // Prefetch a small margin to avoid repeated reads during nearby scrolling.
      const margin = (end - start) * 0.25;
      const regionStart = Math.max(detailStart, start - margin);
      const regionEnd = Math.min(detailStart + detailDuration, end + margin);
      const regionPoints = Math.min(8192, Math.ceil(points * (regionEnd - regionStart) / (end - start)));
      let result = null;
      // Local Blob and HTTP sources can support bounded byte-range PCM reads.
      // Unsupported layouts, missing range validators or network errors fall back.
      if (typeof detailUrl === 'string' && /^(https?:|blob:)/i.test(detailUrl)) {
        const controller = new AbortController();
        rangeController = controller;
        const deadline = setTimeout(() => controller.abort(), 4000);
        try {
          const analyzeRegion = detailUrl.startsWith('blob:') ? analyzeStudioLocalPcmRegion : analyzeStudioRemotePcmRegion;
          result = await analyzeRegion(detailUrl, regionStart, regionEnd, regionPoints, {signal: controller.signal});
        } finally {
          clearTimeout(deadline);
          if (rangeController === controller) rangeController = null;
        }
      }
      if (!active || request !== revision) return;
      if (result && Math.abs(result.sourceDuration - detailSourceDuration) > 0.05) result = null;
      if (!result) {
        const buffer = await detailCacheRef.current?.get(detailUrl);
        if (!active || request !== revision || !buffer) return;
        // Reject mismatched source timing rather than overlaying misleading peaks.
        if (Math.abs(buffer.duration - detailSourceDuration) > Math.max(0.05, 2 / buffer.sampleRate)) return;
        result = studioWaveformRegion(buffer, regionStart, regionEnd, regionPoints);
      }
      if (active && request === revision && result && result.duration > 0 &&
          result.waveform.length / result.duration > detailPeakCount / detailSourceDuration) {
        lastRegion = result;
        setWaveformDetail({...result, id: detailId, url: detailUrl, zoom, clipStart: detailStart, clipDuration: detailDuration});
      }
      }, 250);
    };
    workspace.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      active = false;
      clearTimeout(timer);
      rangeController?.abort();
      workspace.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [detailId, detailUrl, detailStart, detailDuration, detailPeakCount, detailSourceDuration,
    detailClip?.startTime, zoom, isPlaying, isRecording, projectLoading, isMobile, mobileStudioTab, roomId, studioStorageOwner]);

  // Studio Sound is ON by default for vocal recordings. Its reversible audio
  // insert is shared by live playback and the export renderer; originals stay dry.
  const [autoPolishVocals, setAutoPolishVocals] = useState(true);
  const [trainMyVoice, setTrainMyVoice] = useState(false);
  useEffect(() => {
    let active = true;
    setTrainMyVoice(false);
    if (user?.id) isPrivateVoiceTrainingEnabled(user.id)
      .then(enabled => { if (active) setTrainMyVoice(enabled); })
      .catch(() => { if (active) toast.warning('Could not load private voice training settings.'); });
    return () => { active = false; };
  }, [user?.id]);
  const togglePrivateVoiceTraining = async () => {
    if (!user?.id) return toast.error('Sign in to manage private voice training.');
    const next = !trainMyVoice;
    if (next && !window.confirm('Train my private NaliVoice model automatically from future recordings I make in Studio? Only use recordings you have permission to train on. Audio stays on this device; learned model weights are saved privately to your NaliChat account. You can switch this off at any time.')) return;
    try {
      await setPrivateVoiceTrainingEnabled(user.id, next);
      setTrainMyVoice(next);
      toast.success(next ? 'Voice learning ON. Just record normally.' : 'Voice learning OFF. Your saved model is unchanged.');
    } catch { toast.error('Could not save your voice learning setting.'); }
  };
  const erasePrivateVoiceModel = async () => {
    if (!user?.id) return;
    if (!window.confirm('Delete my trained NaliVoice model from my account and turn voice learning off? This cannot be undone.')) return;
    try {
      await forgetPrivateNaliVoiceTraining(user.id);
      setTrainMyVoice(false);
      toast.success('Private NaliVoice model erased from NaliChat storage.');
    } catch { toast.error('Could not erase the private voice model. Please retry.'); }
  };
  // Existing sessions can persist each track's Auto Polish flag in the track data.
  // Newly recorded/imported vocal tracks inherit the current session toggle.
  useEffect(() => {
    if (autoPolishVocals) setTracks(current => setVocalAutoPolish(current, true));
  }, [tracks, autoPolishVocals]);
  const toggleAutoPolishVocals = () => {
    const enabled = !autoPolishVocals;
    setAutoPolishVocals(enabled);
    setTracks(current => setVocalAutoPolish(current, enabled));
    toast.success(enabled ? 'Auto Polish ON — vocal tracks are processed automatically' : 'Auto Polish OFF — original vocal audio remains unchanged');
  };
  const [showWelcome, setShowWelcome] = useState(true);
  const [hasAutosave, setHasAutosave] = useState(false);
  const [showPluginRack, setShowPluginRack] = useState(false);
  // FX target for the plugin rack: 'master' or a track id. null = follow selection.
  const [fxTarget, setFxTarget] = useState(null);
  const [masterFx, setMasterFx] = useState({});
  // Synchronous save revision snapshot; include musical metadata as well as
  // tracks so late uploads cannot misrepresent an older project as current.
  const studioSaveRevisionRef = useRef(null);
  useLayoutEffect(() => {
    studioSaveRevisionRef.current = { tracks, projectName, bpm, songKey, timeSignature, masterFx, roomId, userId: user?.id };
  }, [tracks, projectName, bpm, songKey, timeSignature, masterFx, roomId, user?.id]);
  const selectedPluginTrack = fxTarget === 'master'
    ? null
    : (tracks.find(t => t.id === fxTarget) || tracks.find(t => selectedTrackIds.includes(t.id)));
  const handlePluginsChange = (plugins) => {
    if (fxTarget === 'master') {
      setMasterFx(plugins || {});
      return;
    }
    if (!selectedPluginTrack) {
      toast.error('Select a track first to edit its FX chain');
      return;
    }
    const laneId = getStudioClipLaneId(selectedPluginTrack);
    setTracksWithHistory(prev => prev.map(t => (
      getStudioClipLaneId(t) === laneId ? { ...t, effects: undefined, plugins } : t
    )));
  };

  const openTrackFx = (trackId) => {
    const track = tracks.find(t => t.id === trackId);
    if (!track) {
      toast.error('That track no longer exists');
      return;
    }
    setFxTarget(trackId);
    setSelectedTrackIds([trackId]);
    setShowPluginRack(true);
  };

  const openMasterFx = () => {
    setFxTarget('master');
    setShowPluginRack(true);
  };

  // Master FX persists to the Project entity when in a room (so it follows the
  // project across devices and collaborators), and to localStorage otherwise.
  // The ref gates saving so we never clobber a collaborator's chain with the
  // empty default before the initial load resolves.
  const masterFxLoadedRef = useRef(false);

  const loadLocalMasterFx = () => {
    if (!masterFxStorageKey) return null;
    try {
      const saved = localStorage.getItem(masterFxStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {
      console.error('Failed to load master FX chain', e);
    }
    return null;
  };

  useEffect(() => {
    if (!studioStorageOwner) return;
    setTracks([]);
    setSelectedTrackIds([]);
    setMasterFx({});
    setHasAutosave(false);
    setShowWelcome(true);
    masterFxLoadedRef.current = false;
  }, [studioStorageOwner]);

  useEffect(() => {
    if (!masterFxStorageKey || roomId) return; // room projects load their chain with the project below
    masterFxLoadedRef.current = false;
    const local = loadLocalMasterFx();
    if (local) setMasterFx(local);
    masterFxLoadedRef.current = true;
  }, [roomId, masterFxStorageKey]);

  useEffect(() => {
    if (!masterFxStorageKey || !masterFxLoadedRef.current) return;
    const chain = masterFx || {};
    const timeoutId = setTimeout(() => {
      try {
        localStorage.setItem(masterFxStorageKey, JSON.stringify(chain));
      } catch (e) {
        console.error('Failed to autosave master FX chain', e);
      }
      if (roomId && canEditProject && user?.id) {
        base44.functions.invoke("mutateProject", {
          projectId: roomId,
          data: { master_fx: chain },
        }).then((res) => {
          if (
            res?.data?.error ||
            res?.data?.success !== true ||
            res?.data?.action !== "update_project" ||
            res?.data?.userId !== user.id ||
            res?.data?.projectId !== roomId ||
            !Array.isArray(res?.data?.updatedFields) ||
            !res.data.updatedFields.includes("master_fx")
          ) {
            throw new Error(res?.data?.error || "Master FX sync was not confirmed.");
          }
        }).catch(err => console.error('Failed to sync master FX to project', err));
      }
    }, 1000);
    return () => clearTimeout(timeoutId);
  }, [masterFx, roomId, canEditProject, masterFxStorageKey, user?.id]);

  useEffect(() => {
    setHasAutosave(false);
    if (!autosaveStorageKey || roomId) return;
    try {
      const saved = localStorage.getItem(autosaveStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0 && !hasTransientStudioAudio(parsed)) setHasAutosave(true);
      }
    } catch {}
  }, [autosaveStorageKey, roomId]);

  useEffect(() => {
    if (!roomId || !user?.id) {
      setProjectLoading(false);
      setProjectLoadError(false);
      return;
    }
    if (newlyCreatedProjectHandoffRef.current === roomId) {
      newlyCreatedProjectHandoffRef.current = null;
      setProjectLoading(false);
      setProjectLoadError(false);
      setJamRoomActive(true);
      return;
    }

    let cancelled = false;
    const waveformAbort = new AbortController();
    const recoverSavedWaveforms = async (savedTracks) => {
      const missing = savedTracks.filter(needsStudioWaveformRefresh);
      if (!missing.length) return savedTracks;
      const sources = [...new Set(missing.map(track => track.audioUrl))];
      const recovered = new Map();
      const deadline = setTimeout(() => waveformAbort.abort(), 8000);
      let context;
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return savedTracks;
        context = new AudioContextClass();
        for (const source of sources) {
          if (cancelled || waveformAbort.signal.aborted) break;
          try {
            const response = await fetch(source, { signal: waveformAbort.signal });
            if (!response.ok) continue;
            const buffer = await context.decodeAudioData(await response.arrayBuffer());
            if (cancelled || waveformAbort.signal.aborted) break;
            const waveform = studioRecordedWaveform(buffer, waveformPointsRef.current);
            if (waveform.length && Number.isFinite(buffer.duration) && buffer.duration > 0) {
              recovered.set(source, { waveform, fullDuration: buffer.duration });
            }
          } catch {
            // Keep the original clip when its source cannot be decoded.
          }
        }
      } catch {
        // Waveform recovery must never prevent opening the project.
      } finally {
        clearTimeout(deadline);
        if (context && context.state !== 'closed') void context.close().catch(() => {});
      }
      return savedTracks.map(track => {
        return applyStudioWaveformRefresh(track, recovered.get(track.audioUrl));
      });
    };
    // Apply only to the pristine session; never replace an edited track array.
    const queueWaveformRecovery = (initialTracks, epoch) => {
      if (!initialTracks.some(needsStudioWaveformRefresh)) return;
      void recoverSavedWaveforms(initialTracks).then(recoveredTracks => {
        if (cancelled || historyEpochRef.current !== epoch ||
            waveformTransportBusyRef.current || studioSaveInFlightRef.current || microphoneStartupRef.current.pending ||
            recordingFinalizeInFlightRef.current) return;
        if (!recoveredTracks.some((track, index) => track !== initialTracks[index])) return;
        setTracks(current => {
          if (cancelled || historyEpochRef.current !== epoch || current !== initialTracks ||
              waveformTransportBusyRef.current || studioSaveInFlightRef.current || microphoneStartupRef.current.pending ||
              recordingFinalizeInFlightRef.current) return current;
          return recoveredTracks;
        });
      }).catch(() => {});
    };
    masterFxLoadedRef.current = false;
    setProjectLoading(true);
    setProjectLoadError(false);

    (async () => {
      try {
        if (inviteToken) {
          const accepted = await base44.functions.invoke("acceptProjectInvite", {
            projectId: roomId,
            token: inviteToken,
          });
          if (accepted?.data?.error) throw new Error(accepted.data.error);
          if (
            accepted?.data?.success !== true ||
            accepted?.data?.action !== "accept_project_invite" ||
            accepted?.data?.userId !== user.id ||
            accepted?.data?.projectId !== roomId ||
            !["owner", "editor", "viewer"].includes(accepted?.data?.role) ||
            typeof accepted?.data?.already_member !== "boolean"
          ) throw new Error("Project invite acceptance was not confirmed.");
          if (!cancelled) {
            setSearchParams(prev => {
              const nextParams = new URLSearchParams(prev);
              nextParams.delete("invite");
              return nextParams;
            }, { replace: true });
          }
        }
        const project = await base44.entities.Project.get(roomId);
        if (!project || cancelled) return;

        const canEdit = project.owner_id === user.id || (project.editor_ids || []).includes(user.id);
        setCanEditProject(Boolean(canEdit));
        setProjectName(project.title || "Untitled Project");
        if (project.bpm) {
          setBpm(project.bpm);
          setBpmInput(String(project.bpm));
        }
        if (project.key) setSongKey(project.key);

        const remote = project.master_fx;
        if (remote && typeof remote === 'object') setMasterFx(remote);
        else {
          const local = loadLocalMasterFx();
          if (local) setMasterFx(local);
        }

        const savedState = project.studio_state;
        // An explicitly saved empty track list is authoritative. Fall back
        // to legacy Track rows only when no modern track list was saved.
        if (Array.isArray(savedState?.tracks)) {
          const hydrated = hydrateStudioTracks(savedState.tracks);
          if (cancelled) return;
          if (spectralEnabled) resetSpectralTransport();
    historyEpochRef.current += 1;
          historyRef.current = [hydrated];
          historyIndexRef.current = 0;
          setHistoryIndex(0);
          setSelectedTrackIds([]);
          setFxTarget(null);
          setTracks(hydrated);
          queueWaveformRecovery(hydrated, historyEpochRef.current);
          if (Number.isFinite(savedState.masterVolume)) setMasterVolume(savedState.masterVolume);
          if (savedState.timeSignature) setTimeSignature(savedState.timeSignature);
        } else {
          const persistedTracks = await listPersistedTracks(roomId);
          if (cancelled) return;
          {
            // An empty cloud project must clear the previous session too.
            const hydrated = persistedTracks.map((track) => ({
              id: track.id,
              _persistedTrackId: track.id,
              name: track.name,
              type: track.type || "vocal",
              color: track.color || "bg-green-500",
              volume: track.volume ?? 75,
              pan: track.pan ?? 50,
              muted: Boolean(track.muted),
              solo: Boolean(track.solo),
              armed: false,
              waveform: Array.isArray(track.waveform_data) && track.waveform_data.length > 0
                ? track.waveform_data
                : [],
              startTime: 0,
              duration: track.duration || 0,
              audioUrl: track.file_url || "",
              file_url: track.file_url || "",
              locked: false,
              grouped: false,
              showAutomation: false,
              elasticAudio: false,
              fadeIn: 0,
              fadeOut: 0,
            }));
            if (cancelled) return;
            if (spectralEnabled) resetSpectralTransport();
    historyEpochRef.current += 1;
            historyRef.current = [hydrated];
            historyIndexRef.current = 0;
            setHistoryIndex(0);
            setSelectedTrackIds([]);
            setFxTarget(null);
            setTracks(hydrated);
          queueWaveformRecovery(hydrated, historyEpochRef.current);
          }
        }

        if (cancelled) return;
        setShowWelcome(false);
        setJamRoomActive(true);
        if (!cancelled) setProjectLoadError(false);
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to load project:", err);
          setProjectLoadError(true);
          toast.error("Couldn't load this Studio project.");
        }
      } finally {
        if (!cancelled) {
          masterFxLoadedRef.current = true;
          setProjectLoading(false);
        }
      }
    })();

    return () => { cancelled = true; waveformAbort.abort(); };
  }, [roomId, inviteToken, user?.id, projectLoadRetryKey, setSearchParams]);

  const handleStartBlank = () => {
    if (studioSaveInFlightRef.current || studioRestoreInFlightRef.current || studioDeviceExportInFlightRef.current) {
      toast.error("Finish saving or restoring before starting a blank session.");
      return;
    }
    if (isRecording || isPlaying || microphoneStartupRef.current.pending || recordingFinalizeInFlightRef.current) {
      toast.error("Finish recording, take finalization, and playback before starting a blank session.");
      return;
    }
    if (!canEditProject || roomId) return;
    const starterTracks = [createArmedVocalTrack(nextTrackId([]))];
    // Starting a new session must not inherit Undo/Redo from the last one.
    if (spectralEnabled) resetSpectralTransport();
    historyEpochRef.current += 1;
    historyRef.current = [starterTracks];
    historyIndexRef.current = 0;
    setHistoryIndex(0);
    setTracks(starterTracks);
    setSelectedTrackIds([starterTracks[0].id]);
    setFxTarget(null);
    setShowWelcome(false);
  };

  const handleLoadAutosave = () => {
    if (roomId) {
      toast.error("Leave the cloud project before opening a standalone draft recovery.");
      return;
    }
    if (studioSaveInFlightRef.current || studioRestoreInFlightRef.current || studioDeviceExportInFlightRef.current) {
      toast.error("Finish saving or restoring before loading a local session.");
      return;
    }
    if (isRecording || isPlaying || microphoneStartupRef.current.pending || recordingFinalizeInFlightRef.current) {
      toast.error("Finish recording, take finalization, and playback before loading a local session.");
      return;
    }
    if (!autosaveStorageKey) {
      toast.error("No autosave found");
      return;
    }
    try {
      const saved = localStorage.getItem(autosaveStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (hasTransientStudioAudio(parsed)) {
            setHasAutosave(false);
            toast.error("This autosave contains temporary audio that expired after reload. Restore your downloaded Studio ZIP backup or open the project in My Sessions.");
            return;
          }
          // Loading a local session is also a full session replacement.
          if (spectralEnabled) resetSpectralTransport();
    historyEpochRef.current += 1;
          historyRef.current = [parsed];
          historyIndexRef.current = 0;
          setHistoryIndex(0);
          setTracks(parsed);
          setSelectedTrackIds([]);
          setFxTarget(null);
          setShowWelcome(false);
          return;
        }
      }
    } catch {}
    toast.error("No autosave found");
  };

  // Demo audio is generated locally so it always plays (the old hosted sample 404'd)
  const handleLoadDemo = async () => {
    if (studioSaveInFlightRef.current || studioRestoreInFlightRef.current || studioDeviceExportInFlightRef.current) {
      toast.error("Finish saving or restoring before loading the demo.");
      return;
    }
    if (isRecording || isPlaying || microphoneStartupRef.current.pending || recordingFinalizeInFlightRef.current) {
      toast.error("Finish recording, take finalization, and playback before loading the demo.");
      return;
    }
    const toastId = toast.loading("Preparing demo session...");
    const base = { volume: 75, pan: 50, muted: false, solo: false, armed: false, startTime: 0, locked: false, grouped: false, showAutomation: false, elasticAudio: false, fadeIn: 0, fadeOut: 0 };
    const demoTracks = [
      { ...base, id: 1, name: "Demo Lead", color: "bg-purple-500", waveform: generateWaveform(400), duration: 20, audioUrl: null },
      { ...base, id: 2, name: "Demo Bassline", color: "bg-blue-500", waveform: generateWaveform(400), duration: 20, audioUrl: null },
    ];
    // A demo replaces the previous session, including its Undo/Redo timeline.
    if (spectralEnabled) resetSpectralTransport();
    historyEpochRef.current += 1;
    const demoEpoch = historyEpochRef.current;
    historyRef.current = [demoTracks];
    historyIndexRef.current = 0;
    setHistoryIndex(0);
    setSelectedTrackIds([]);
    setFxTarget(null);
    setTracks(demoTracks);
    setShowWelcome(false);
    try {
      // Wait for both generators to settle. If either fails, dispose of any
      // successful temporary audio before returning the demo as placeholders.
      const results = await Promise.allSettled([
        generateMelody({ seconds: 20, bpm: 90 }),
        generateMelody({ seconds: 20, bpm: 120 })
      ]);
      const releaseResult = (result) => {
        const url = result.status === "fulfilled" ? result.value?.url : null;
        if (typeof url === "string" && url.startsWith("blob:")) URL.revokeObjectURL(url);
      };
      // A stale generation must not report an error for a session the user
      // already left, even if one of the generators failed.
      if (historyEpochRef.current !== demoEpoch) {
        results.forEach(releaseResult);
        toast.dismiss(toastId);
        return;
      }
      if (results.some(result => result.status === "rejected")) {
        results.forEach(releaseResult);
        throw new Error("One or more demo audio tracks could not be generated.");
      }
      const [lead, beat] = results.map(result => result.value);
      pendingDemoAudioCleanupRef.current.push(lead.url, beat.url);
      setTracks(prev => prev.map(track => {
        const initial = demoTracks.find(item => item.id === track.id);
        if (!initial || track.audioUrl || track.waveform !== initial.waveform) return track;
        const rendered = track.id === 1 ? lead : beat;
        return { ...track, waveform: rendered.waveform, duration: rendered.duration, audioUrl: rendered.url };
      }));
      toast.success("Demo session ready", { id: toastId });
    } catch (e) {
      console.error("Demo session failed", e);
      toast.error("Demo audio could not be generated; the demo editor is still available.", { id: toastId });
    }
  };

  // After React commits demo media updates, discard generated blob URLs that
  // were skipped because a placeholder was edited, replaced or removed.
  useEffect(() => {
    if (!pendingDemoAudioCleanupRef.current.length) return;
    const pending = pendingDemoAudioCleanupRef.current;
    pendingDemoAudioCleanupRef.current = [];
    const retained = new Set();
    const retainTrackAudio = (snapshotTracks) => {
      if (!Array.isArray(snapshotTracks)) return;
      snapshotTracks.forEach(track => {
        if (!track) return;
        [track.audioUrl, track.file_url].forEach(url => { if (url) retained.add(url); });
        (Array.isArray(track.playlists) ? track.playlists : []).forEach(take => {
          [take?.audioUrl, take?.file_url].forEach(url => { if (url) retained.add(url); });
        });
      });
    };
    retainTrackAudio(tracks);
    // Audio may no longer appear on the active tracks but still be reachable
    // through Undo/Redo. Revoking it here would break restored history clips.
    historyRef.current.forEach(retainTrackAudio);
    pending.forEach(url => {
      if (typeof url === "string" && url.startsWith("blob:") && !retained.has(url)) {
        URL.revokeObjectURL(url);
      }
    });
  }, [tracks]);

  // Temporary object URLs only live in the current browser document. Give
  // users a chance to save a portable ZIP or cloud project before closing it.
  useEffect(() => {
    if (showWelcome || !hasTransientStudioAudio(tracks)) return;
    const warnOnUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnOnUnload);
    return () => window.removeEventListener("beforeunload", warnOnUnload);
  }, [tracks, showWelcome]);

  // Only store durable URLs. A transient blob: reference cannot be reopened
  // after reload and must not overwrite the last recoverable local autosave.
  useEffect(() => {
    // This owner-scoped recovery key is for standalone drafts only.
    // Cloud room projects have their own durable state and must not overwrite
    // a different draft's recovery in the shared localStorage slot.
    if (!autosaveStorageKey || roomId || !tracks || tracks.length === 0 || hasTransientStudioAudio(tracks)) return;
    const timeoutId = setTimeout(() => {
      try {
        localStorage.setItem(autosaveStorageKey, JSON.stringify(tracks));
      } catch (e) {
        console.error("Failed to autosave project", e);
      }
    }, 1000);
    return () => clearTimeout(timeoutId);
  }, [tracks, autosaveStorageKey, roomId]);

  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyRef = useRef([]);
  const historyIndexRef = useRef(-1);
  // Invalidates queued history writes after a complete session replacement.
  const historyEpochRef = useRef(0);
  const tracksRef = useRef(tracks);
  const automationLatchRef = useRef(new Map());

  // Keep save completion and audio callbacks aligned with committed edits.
  // A passive effect can lag a successful render when an upload resolves.
  useLayoutEffect(() => {
    const priorTracks = tracksRef.current;
    tracksRef.current = tracks;
    if (historyRef.current.length === 1 && historyIndexRef.current === 0 &&
        historyRef.current[0] === priorTracks && priorTracks.length === tracks.length &&
        tracks.every((track, index) => track === priorTracks[index] ||
          isWaveformOnlyRefresh(priorTracks[index], track))) {
      historyRef.current[0] = tracks;
    }
  }, [tracks]);

  useEffect(() => {
    if (!showWelcome && historyRef.current.length === 0) {
      historyRef.current = [tracks];
      historyIndexRef.current = 0;
      setHistoryIndex(0);
    }
  }, [showWelcome, tracks]);

  const pushToHistory = (newTracks) => {
    // A queued no-op or duplicate callback should not make Undo appear to
    // advance while leaving the timeline unchanged.
    if (historyRef.current[historyIndexRef.current] === newTracks) return;
    let newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    newHistory.push(newTracks);
    if (newHistory.length > 50) {
      newHistory.shift();
    }
    historyRef.current = newHistory;
    historyIndexRef.current = newHistory.length - 1;
    setHistoryIndex(historyIndexRef.current);
  };

  // A journal entry is part of committed React state; interrupted renders
  // cannot publish their abandoned snapshots through refs or timers.
  const consumedHistoryRef = useRef(new WeakSet());
  useLayoutEffect(() => {
    for (const entry of trackState.journal) {
      if (consumedHistoryRef.current.has(entry.key)) continue;
      consumedHistoryRef.current.add(entry.key);
      if (entry.epoch !== historyEpochRef.current) continue;
      if (historyRef.current.length === 0) {
        historyRef.current = [entry.before];
        historyIndexRef.current = 0;
        setHistoryIndex(0);
      }
      pushToHistory(entry.next);
    }
  }, [trackState.journal]);

  const undo = () => { if (historyIndexRef.current > 0) { historyIndexRef.current -= 1; setHistoryIndex(historyIndexRef.current); setTracks(historyRef.current[historyIndexRef.current]); } };
  const redo = () => { if (historyIndexRef.current < historyRef.current.length - 1) { historyIndexRef.current += 1; setHistoryIndex(historyIndexRef.current); setTracks(historyRef.current[historyIndexRef.current]); } };

  const setTracksWithHistory = (updater) => {
    const key = {};
    const epoch = historyEpochRef.current;
    setTrackState(previous => {
      if (epoch !== historyEpochRef.current) return previous;
      const before = previous.tracks;
      const next = typeof updater === 'function' ? updater(before) : updater;
      // A same-reference edit can intentionally commit a prior drag preview.
      return {
        tracks: next,
        journal: [...previous.journal.filter(entry => entry.epoch === epoch).slice(-49), { key, epoch, before, next }]
      };
    });
  };

  const toggleTrackProperty = (id, prop) => {
    setTracksWithHistory(prev => prev.map(t => t.id === id ? { ...t, [prop]: !t[prop] } : t));
  };

  const [draggedTrackId, setDraggedTrackId] = useState(null);
  const laneRefsRef = useRef({}); // dragged lanes moved imperatively, outside React's tree

  const handleTrackDragStart = (start) => {
    setDraggedTrackId(start.draggableId);
  };

  // Move the lane directly — re-rendering the drag-and-drop tree on every pointer move is what breaks React.
  const handleTrackDragUpdate = (update) => {
    const lane = laneRefsRef.current[update.draggableId];
    if (!lane) return;
    lane.style.transform = update.destination && update.delta?.y ? `translateY(${update.delta.y}px)` : '';
  };

  const handleReorderTracks = (result) => {
    setDraggedTrackId(null); Object.values(laneRefsRef.current).forEach((lane) => { if (lane) lane.style.transform = ''; });
    if (!result.destination || result.destination.index === result.source.index) return;
    sounds.click();
    setTracksWithHistory(prev =>
      reorderVisibleStudioClipLanes(prev, result.source.index, result.destination.index));
  };

  const getTransportTracks = (sessionTracks) => {
    const review = playbackReviewRef.current;
    return studioPlaybackTracksForReview(
      sessionTracks,
      review?.epoch === historyEpochRef.current ? review.trackId : null,
    );
  };

  // Smooth playback via RAF - Optimized to bypass React render cycle for award-winning performance
  useEffect(() => {
    let animationFrameId;
    let lastTime = performance.now();
    let lastDriftScan = 0;
    const driftHistory = new Map();
    let driftAttempt = playbackAttemptRef.current;
    
    const updateTime = (time) => {
      if (spectralEnabled && spectralHoldRef.current.pending) {
        lastTime=time;animationFrameId=requestAnimationFrame(updateTime);return;
      }
      // Backgrounded browsers can pause RAF for seconds or minutes. Don't
      // seek playback over that gap; keep real elapsed time for live capture.
      const frameGapSeconds = (time - lastTime) / 1000;
      const delta = studioTransportFrameDelta(time, lastTime, { recording: isRecording });
      lastTime = time;
      // When the tab resumes, use actual media progress if a current clip
      // demonstrably continued playing. Otherwise retain the safe RAF cap.
      const playbackTracks = getTransportTracks(tracksRef.current);
      const reviewedTake = playbackTracks !== tracksRef.current ? playbackTracks[0] : null;
      const singleClock = isPlaying && !isRecording && !spectralEnabled
        ? studioSinglePlaybackClock({
          tracks: playbackTracks, elements: audioElementsRef.current,
          previousTime: currentTimeRef.current, reviewOnly: Boolean(reviewedTake),
        }) : null;
      const mediaAlignedTime = singleClock?.time ?? studioPlaybackTimeAfterStall({
        expectedTime: isRecording && recordingStartTime !== null && recordingStartRealRef.current !== null
          ? Math.max(currentTimeRef.current, recordingStartTime + Math.max(0, (time - recordingStartRealRef.current) / 1000))
          : currentTimeRef.current + delta,
        frameGapSeconds,
        tracks: playbackTracks,
        elements: audioElementsRef.current,
        recording: isRecording,
      });
      const reviewEnd = studioReviewEndPosition(reviewedTake, mediaAlignedTime);
      if (isPlaying && !isRecording && reviewEnd !== null) {
        Object.values(audioElementsRef.current).forEach(audio => audio.pause());
        automationLatchRef.current.clear();
        if (spectralEnabled) resetSpectralTransport();
        updateCurrentTime(reviewEnd);
        setIsPlaying(false);
        return;
      }
      const nextPosition = nextStudioTransportPosition({
        nextTime: mediaAlignedTime,
        recording: isRecording,
        looping: !reviewedTake && loopActiveRef.current,
        selectionStart: selectionStartRef.current,
        selectionEnd: selectionEndRef.current,
        tracks: tracksRef.current,
      });
      const newTime = nextPosition.time;
      const didWrap = nextPosition.wrapped;

      if (didWrap) {
        const held = spectralEnabled && !isRecording && holdSpectralJump();
        if (spectralEnabled && !held) resetSpectralTransport();
        // A transport jump must reposition already-playing audio, not just
        // wait for a paused split clip to start on the next RAF.
        for (const track of tracksRef.current) {
          const audio = audioElementsRef.current[track.id];
          if (!playbackTracks.includes(track)) { audio?.pause(); continue; }
          if (!audio) continue;
          const position = studioPlaybackPosition(track, newTime);
          if (position.active) audio.currentTime = position.sourceTime;
          else if (!audio.paused) audio.pause();
        }
        playbackFailedRef.current.clear();
        playbackStartingRef.current.clear();
        playbackAttemptRef.current += 1;
        if(held){updateCurrentTime(newTime);animationFrameId=requestAnimationFrame(updateTime);return;}
      }

      currentTimeRef.current = newTime;
      if (newTime + 15 > transportHorizonRef.current) {
        transportHorizonRef.current = Math.ceil((newTime + 30) / 60) * 60;
        setTransportHorizon(transportHorizonRef.current);
      }
      
      // Update DOM directly for maximum 60fps performance without React reconciliation
      if (timeDisplayRef.current) timeDisplayRef.current.textContent = formatTime(newTime);
      if (playheadRef.current) playheadRef.current.style.left = `${newTime * 20 * zoom}px`;
      if (headerPlayheadRef.current) headerPlayheadRef.current.style.left = `${newTime * 20 * zoom}px`;

      // Latch keeps the last touched value writing; Write continuously overwrites with the live control value.
      if (automationLatchRef.current.size > 0 || tracksRef.current.some(t => t.automationWriteMode === 'write')) {
        setTracks(prev => prev.map(track => {
          const writeMode = track.automationWriteMode || 'read';
          if (writeMode !== 'latch' && writeMode !== 'write') return track;
          const property = track.automationMode || 'volume';
          const values = { volume: track.volume ?? 75, pan: track.pan ?? 50, send1: track.send1 ?? 0, send2: track.send2 ?? 0, send3: track.send3 ?? 0 };
          const value = writeMode === 'latch' ? automationLatchRef.current.get(`${track.id}:${property}`) : values[property];
          if (value === undefined) return track;
          const keys = { volume: 'automationPoints', pan: 'panAutomationPoints', send1: 'send1AutomationPoints', send2: 'send2AutomationPoints', send3: 'send3AutomationPoints' };
          const key = keys[property];
          if (!key) return track;
          const existing = track[key] || [];
          const last = existing[existing.length - 1];
          if (last && newTime - last.time < 0.08) return track;
          const points = writeMode === 'write'
            ? existing.filter(p => Math.abs(p.time - newTime) > 0.12)
            : existing;
          return { ...track, [key]: [...points, { time: newTime, value }].sort((a, b) => a.time - b.time) };
        }));
      }

      // Drive the full automation frame in one pass for responsive large sessions.
      mixEngineRef.current?.syncAutomationFrame(tracksRef.current, newTime);

      // Transport crossing: an adjacent split clip needs its own audio element
      // started at the source offset when the playhead enters its range.
      // Do not reissue play() every frame while a start promise is pending.
      if (isPlaying || isRecording) {
        if (driftAttempt !== playbackAttemptRef.current) {
          driftHistory.clear();
          driftAttempt = playbackAttemptRef.current;
        }
        const scanDrift = isPlaying && !isRecording && time - lastDriftScan >= 500;
        if (scanDrift) lastDriftScan = time;
        const sessionTracks = tracksRef.current;
        const hasSolo = playbackTracks.some(t => t.solo);
        const reviewOnly = playbackTracks !== sessionTracks;
        for (const track of sessionTracks) {
          const position = studioPlaybackPosition(track, newTime);
          const audio = audioElementsRef.current[track.id];
          const audible = reviewOnly ? playbackTracks.includes(track) :
            (!isRecording || !isStudioArmedLane(track, sessionTracks)) && !track.muted && (!hasSolo || track.solo);
          if (!position.active || !audible || !(track.audioUrl || track.file_url)) {
            if (audio && !audio.paused) audio.pause();
            driftHistory.delete(track.id);
            continue;
          }
          const candidate = audio?.dataset?.srcUrl === track.audioUrl
            ? audio : getTrackAudioRef.current?.(track);
          if (scanDrift && singleClock?.trackId !== track.id) {
            const target = studioPlaybackDriftTarget({audio:candidate,track,position,recording:isRecording});
            const previous = driftHistory.get(track.id);
            if (target === null) {
              // Reset consecutive drift evidence, but keep the cooldown for
              // the same player even while a correction is seeking.
              if (previous?.audio === candidate) {
                driftHistory.set(track.id,{...previous,direction:0});
              } else {
                driftHistory.delete(track.id);
              }
            } else {
              const direction = Math.sign(candidate.currentTime - target);
              const sustained = previous?.audio === candidate && previous.direction === direction;
              const lastCorrection = previous?.audio === candidate ? previous.lastCorrection : -Infinity;
              if (sustained && time - lastCorrection >= 2000 &&
                  !playbackStartingRef.current.has(track.id)) {
                if (spectralEnabled) resetSpectralTransport();
                try { candidate.currentTime = target; } catch {}
                driftHistory.set(track.id,{audio:candidate,direction:0,lastCorrection:time});
              } else {
                driftHistory.set(track.id,{audio:candidate,direction,lastCorrection});
              }
            }
          }
          if (!candidate || !candidate.paused ||
              playbackStartingRef.current.has(track.id) ||
              playbackFailedRef.current.has(track.id)) continue;
          if (!spectralEnabled || mixEngineRef.current?.spectralPlaybackStatus()?.status !== 'ready' || Math.abs(candidate.currentTime-position.sourceTime)>0.05) candidate.currentTime = position.sourceTime;
          const boundaryAttempt = playbackAttemptRef.current;
          const boundaryEpoch = historyEpochRef.current;
          startStudioBoundaryPlayback({
            trackId: track.id,
            audio: candidate,
            starting: playbackStartingRef.current,
            failed: playbackFailedRef.current,
            isCurrent: () => studioMountedRef.current &&
              playbackAttemptRef.current === boundaryAttempt &&
              historyEpochRef.current === boundaryEpoch &&
              audioElementsRef.current[track.id] === candidate,
            onError: error => console.error("Studio clip boundary playback error:", error),
          });
        }
      }
      
      if (isRecording && recordingStartTime !== null) {
        // Use real elapsed time (performance.now) for accurate sync with the actual audio recording
        const realElapsed = recordingStartRealRef.current ? (performance.now() - recordingStartRealRef.current) / 1000 : (newTime - recordingStartTime);
        const currentWidth = Math.max(0, realElapsed) * 20 * zoom;
        Object.values(recordingIndicatorRefs.current).forEach(el => {
          if (el) el.style.width = `${currentWidth}px`;
        });
        
        if (analyserRef.current && dataArrayRef.current) {
          analyserRef.current.getByteTimeDomainData(dataArrayRef.current);
          let peak = 0;
          for (let i = 0; i < dataArrayRef.current.length; i++) {
            peak = Math.max(peak, Math.abs((dataArrayRef.current[i] - 128) / 128));
          }
          liveWaveformRef.current = appendStudioLiveWaveform(liveWaveformRef.current, peak, Math.max(0, realElapsed)); // Preview only; audio is unchanged.
          
          // Preview rendering is best-effort; canvas failures must not
          // interrupt the audio recorder or Studio's transport animation.
          const drawTime = performance.now();
          Object.values(recordingCanvasRefs.current).forEach(canvas => {
            drawStudioLiveWaveform(canvas, liveWaveformRef.current, Math.max(0, realElapsed), currentWidth, drawTime);
          });
        }
      }

      // Pre-roll check: when playhead reaches the pending record start point, begin actual recording
      if (pendingRecordStartRef.current !== null && !isRecording && currentTimeRef.current >= pendingRecordStartRef.current) {
        pendingRecordStartRef.current = null;
        skipPreRollRef.current = true;
        // Count-in already completed before pre-roll. Do not show it again.
        skipCountInRef.current = true;
        toggleRecordRef.current();
      }

      // Post-roll check: when playhead reaches the pending stop point, stop playback
      if (pendingStopAfterRef.current !== null && currentTimeRef.current >= pendingStopAfterRef.current) {
        pendingStopAfterRef.current = null;
        Object.values(audioElementsRef.current).forEach(audio => audio.pause());
        setIsPlaying(false);
      }

      // Punch-in/out: if recording and a selection is active, auto-stop at selection end
      if (isRecording && selectionStartRef.current !== null && selectionEndRef.current !== null && currentTimeRef.current >= selectionEndRef.current) {
        setIsRecording(false);
        stopRecordingProcess();
        Object.values(audioElementsRef.current).forEach(audio => audio.pause());
        setIsPlaying(false);
      }

      animationFrameId = requestAnimationFrame(updateTime);
    };

    if (isPlaying || isRecording) {
      lastTime = performance.now();
      animationFrameId = requestAnimationFrame(updateTime);
    }
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, isRecording, zoom, recordingStartTime]);

  /* ---------------- Mixer / FX realtime plumbing ---------------- */

  // Post-fader gain for a track (mute + solo aware), matching the offline bounce.
  const trackMixGain = (track, allTracks = tracks) => {
    const hasSolo = (allTracks || []).some(t => t.solo);
    const review = playbackReviewRef.current;
    const inReview = review?.epoch === historyEpochRef.current &&
      allTracks.some(item => String(item.id) === String(review.trackId));
    const audible = inReview ? String(track.id) === String(review.trackId) :
      !track.muted && (!hasSolo || track.solo);
    if (!audible) return 0;
    return ((track.volume ?? 75) / 100) * Math.pow(10, (track.clipGain || 0) / 20);
  };

  // Creates (or reuses) the <audio> element for a track and routes it through the
  // FX graph. Falls back to plain element playback if Web Audio routing isn't possible.
  const releaseTrackAudio = (id, expected) => releaseStudioAudioPlayer({
    players: audioElementsRef.current, id, expected,
    starting: playbackStartingRef.current, failed: playbackFailedRef.current,
    engine: mixEngineRef.current,
  });

  const getTrackAudio = (track) => {
    if (!track?.audioUrl) return null;
    let audio = audioElementsRef.current[track.id];
    if (!audio || audio.dataset?.srcUrl !== track.audioUrl) {
      if (audio) {
        releaseTrackAudio(track.id, audio);
      }
      audio = new Audio();
      audio.preload = 'auto';
      if (needsCrossOrigin(track.audioUrl)) audio.crossOrigin = 'anonymous';
      audio.src = track.audioUrl;
      audio.dataset.srcUrl = track.audioUrl;
      audioElementsRef.current[track.id] = audio;

      // Cross-origin media without CORS headers can't be tapped by Web Audio —
      // retry once without the crossOrigin hint and run that track dry.
      audio.addEventListener('error', () => {
        // Ignore a late error from an audio element that has already been
        // replaced or removed by a clip edit, restore, or source change.
        if (audioElementsRef.current[track.id] !== audio ||
            audio.dataset.srcUrl !== track.audioUrl ||
            audio.crossOrigin !== 'anonymous') return;
        releaseTrackAudio(track.id, audio);
        const plain = new Audio();
        plain.preload = 'auto';
        plain.src = track.audioUrl;
        plain.dataset.srcUrl = track.audioUrl;
        plain.dataset.fxBypass = '1';
        plain.volume = trackMixGain(track) * (masterVolume / 100);
        audioElementsRef.current[track.id] = plain;
        if (!fxFallbackNotifiedRef.current) {
          fxFallbackNotifiedRef.current = true;
          toast.warning("Some audio can't be processed in real time (cross-origin file). FX still apply on bounce/export.");
        }
      }, { once: true });
    }

    if (audio.dataset.fxBypass === '1') {
      audio.volume = trackMixGain(track) * (masterVolume / 100);
      return audio;
    }

    mixEngineRef.current?.ensureContext();
    const routed = mixEngineRef.current?.attach(track.id, audio, track);
    if (routed) {
      mixEngineRef.current.syncTrack(track.id, track, { gain: trackMixGain(track) });
      mixEngineRef.current.syncMaster({ masterVolume, masterFx });
    } else {
      audio.dataset.fxBypass = '1';
      audio.volume = trackMixGain(track) * (masterVolume / 100);
    }
    return audio;
  };
  getTrackAudioRef.current = getTrackAudio;

  const updateCurrentTime = (newTime) => {
    if (!Number.isFinite(newTime)) return;
    newTime = Math.max(0, newTime);
    if (spectralEnabled && !(isPlaying && !isRecording && holdSpectralJump())) resetSpectralTransport();
    if (newTime + 15 > transportHorizonRef.current) {
      transportHorizonRef.current = Math.ceil((newTime + 30) / 60) * 60;
      setTransportHorizon(transportHorizonRef.current);
    }
    currentTimeRef.current = newTime;
    if (timeDisplayRef.current) timeDisplayRef.current.textContent = formatTime(newTime);
    if (playheadRef.current) playheadRef.current.style.left = `${newTime * 20 * zoom}px`;
    if (headerPlayheadRef.current) headerPlayheadRef.current.style.left = `${newTime * 20 * zoom}px`;
    // Seeking must use source offsets, not the raw song timeline position.
    // Pause clips outside the new playhead position; the transport restarts
    // whichever clip covers the seek destination on its next frame.
    tracksRef.current.forEach(track => {
      const audio = audioElementsRef.current[track.id];
      if (!audio) return;
      const position = studioPlaybackPosition(track, newTime);
      if (position.active) audio.currentTime = position.sourceTime;
      else audio.pause();
    });
    playbackAttemptRef.current += 1;
    playbackStartingRef.current.clear();
    playbackFailedRef.current.clear();
    // Scrubbing/seeking must immediately audition the automation state at the destination.
    mixEngineRef.current?.syncAutomationFrame(tracksRef.current, newTime);
  };

  const togglePlay = async (reviewTrack) => {
    if (recordingFinalizeInFlightRef.current) return;
    if (spectralStartRef.current !== null) {
      playbackAttemptRef.current += 1;
      resetSpectralTransport();
      return;
    }
    // A user-initiated Play/Pause supersedes any queued record count-in or
    // pre-roll. Otherwise its old punch-in marker can start recording later.
    if (pendingRecordStartRef.current !== null || countInActive) {
      preRollRequestRef.current += 1;
      pendingRecordStartRef.current = null;
      skipPreRollRef.current = false;
      skipCountInRef.current = false;
      setCountInActive(false);
    }
    if (!isPlaying && !isRecording && reviewTrack) {
      const previous = playbackReviewRef.current;
      const epoch = historyEpochRef.current;
      const startTime = Number(reviewTrack.startTime) || 0;
      const insideTake = studioPlaybackPosition(reviewTrack, currentTimeRef.current).active;
      if (previous?.epoch !== epoch || previous?.trackId !== reviewTrack.id || !insideTake) {
        updateCurrentTime(startTime);
      }
      playbackReviewRef.current = { trackId: reviewTrack.id, epoch };
    } else if (!isPlaying && !isRecording) {
      const playbackTracks = getTransportTracks(tracksRef.current);
      if (playbackTracks !== tracksRef.current &&
          studioReviewEndPosition(playbackTracks[0], currentTimeRef.current) !== null) {
        updateCurrentTime(Number(playbackTracks[0].startTime) || 0);
      }
    }
    // Each Play/Pause action invalidates promises from earlier starts.
    const playbackAttempt = ++playbackAttemptRef.current;
    playbackStartingRef.current.clear();
    const playbackEpoch = historyEpochRef.current;
    if (isRecording) {
      setIsRecording(false);
      stopRecordingProcess();
      return;
    }

    if (!isPlaying) {
      playbackFailedRef.current.clear();
      sounds.nav();
      setActivity("Playing the mix ▶️");
      if (spectralEnabled && !isRecording) {
        const allowed = await prepareStudioSpectralStart({
          pending:spectralStartRef,attempt:playbackAttempt,epoch:playbackEpoch,
          currentAttempt:()=>playbackAttemptRef.current,currentEpoch:()=>historyEpochRef.current,
          mounted:()=>studioMountedRef.current,reset:resetSpectralTransport,warn:message=>toast.warning(message),
          prepare:async()=>{
            const allRouted = tracks.filter(t=>t.audioUrl).map(t=>getTrackAudio(t)).every(a=>a && a.dataset.fxBypass!=='1');
            return allRouted ? mixEngineRef.current.prepareSpectralPlayback({allowHybrid:true,priorityIds:selectedTrackIds}) : {status:'unavailable'};
          },
        });
        if (!allowed || playbackAttemptRef.current!==playbackAttempt || historyEpochRef.current!==playbackEpoch || !studioMountedRef.current) return;
      }
      const playPromises = [];
      const playbackTracks = getTransportTracks(tracks);
      const reviewOnly = playbackTracks !== tracks;
      const hasSolo = playbackTracks.some(track => track.solo);
      tracks.forEach(track => {
        const position = studioPlaybackPosition(track, currentTimeRef.current);
        const audible = !track.muted && (!hasSolo || track.solo);
        if (track.audioUrl && (reviewOnly ? playbackTracks.includes(track) : audible) && position.active) {
          const audio = getTrackAudio(track);
          if (!audio) return;
          audio.currentTime = position.sourceTime;
          playPromises.push(
            audio.play().catch(e => { console.error("Audio playback error:", e); return { failed: true }; })
          );
        } else {
          audioElementsRef.current[track.id]?.pause();
        }
      });
      // Surface a visible error if playback couldn't start at all (e.g. browser blocked it) —
      // previously this failed silently, so the transport looked like it was playing with no sound.
      if (playPromises.length > 0) {
        Promise.all(playPromises).then(results => {
          if (playbackAttemptRef.current !== playbackAttempt ||
              historyEpochRef.current !== playbackEpoch) return;
          if (results.every(r => r && r.failed)) {
            toast.error("Playback was blocked by your browser. Click Play again to retry.");
            if (spectralEnabled) resetSpectralTransport();
            setIsPlaying(false);
          }
        });
      }
    } else {
      sounds.click();
      Object.values(audioElementsRef.current).forEach(audio => {
        audio.pause();
      });
      automationLatchRef.current.clear();
      if (spectralEnabled) resetSpectralTransport();
    }
    
    setIsPlaying(!isPlaying);
  };

  const cueMobileTake = (id) => {
    const track = tracksRef.current.find(item => String(item.id) === String(id));
    if (!track || isRecording || recordingFinalizeInFlightRef.current) return;
    if (isPlaying || spectralStartRef.current !== null) void togglePlay();
    playbackReviewRef.current = { trackId: track.id, epoch: historyEpochRef.current };
    updateCurrentTime(Number(track.startTime) || 0);
    setMobileReviewedTakeId(track.id);
    setSelectedTrackIds([track.id]);
  };

  useEffect(() => {
    studioMountedRef.current = true;
    return () => {
      studioMountedRef.current = false;
      playbackAttemptRef.current += 1;
      playbackStartingRef.current.clear();
      // A pending getUserMedia permission result can arrive after this
      // component has left the page. Mark it stale before it resolves.
      microphoneStartupRef.current.token += 1;
      microphoneStartupRef.current.pending = false;
      midiSustainRef.current.clear();
      midiActiveNotesRef.current.clear();
      midiRecordingRef.current = false;
      preRollRequestRef.current += 1;
      pendingRecordStartRef.current = null;
      recordingCheckpointRef.current?.stop();
      recordingCheckpointRef.current = null;
      clearSpectralMonitor();
      mediaRecorderRef.current?.dispose?.();
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close();
      }
      Object.entries(audioElementsRef.current).forEach(([id, audio]) => releaseTrackAudio(id, audio));
      mixEngineRef.current?.dispose();
    };
  }, []);

  // Reconcile media elements after edits, Undo/Redo and whole-project restore.
  // Otherwise removed clips can keep sounding, or old players can survive a
  // source replacement until the next user interaction.
  useEffect(() => {
    const byId = new Map(tracks.map(track => [String(track.id), track]));
    for (const [id, audio] of Object.entries(audioElementsRef.current)) {
      const track = byId.get(id);
      if (track && track.audioUrl && audio.dataset?.srcUrl === track.audioUrl) continue;
      releaseTrackAudio(id, audio);
    }
  }, [tracks]);

  // Sync mixer state (fader, mute/solo, pan, inserts, sends, master FX) into the live graph
  useEffect(() => {
    const engine = mixEngineRef.current;
    engine?.syncMaster({ masterVolume, masterFx });
    tracks.forEach(track => {
      const audio = audioElementsRef.current[track.id];
      if (!audio) return;
      if (audio.dataset?.fxBypass === '1' || !engine?.isRouted(track.id)) {
        audio.volume = Math.max(0, Math.min(1, trackMixGain(track) * (masterVolume / 100)));
        return;
      }
      engine.syncTrack(track.id, track, { gain: trackMixGain(track, tracks) });
    });
  }, [tracks, masterVolume, masterFx]);

  // Hardware Detection - Refined and Optimized
  useEffect(() => {
    let mounted = true;
    let midiAccess = null;
    let midiAccessRequest = null;
    let latestHardwareScan = 0;
    const midiInputsBound = new Set();

    const bindMidiInputs = () => {
      if (!mounted || !midiAccess) return;
      midiAccess.inputs.forEach(input => {
        if (midiInputsBound.has(input)) return;
        midiInputsBound.add(input);
              input.onmidimessage = (event) => {
                if (!mounted || !midiRecordingRef.current) return;
                const eventSessionEpoch = historyEpochRef.current;
                // Events queued by a previous project must not write into
                // newly loaded tracks, even when their IDs are reused.
                const updateMidiTrack = (trackId, updater) => setTracks(prev => {
                  if (!mounted || historyEpochRef.current !== eventSessionEpoch) return prev;
                  return prev.map(t => String(t.id) === String(trackId) ? updater(t) : t);
                });
                const [status, note, velocity] = event.data || [];
                const command = status & 0xf0;
                const channel = (status & 0x0f) + 1;
                const armedMidi = tracksRef.current.filter(t => t.armed && ['midi', 'instrument'].includes(t.type) && Number(t.midiChannel || 1) === channel);
                if (!armedMidi.length) return;
                const beatNow = currentTimeRef.current * (bpmRef.current / 60);
                armedMidi.forEach(track => {
                  const inputId = input.id ?? '';
                  const key = studioMidiNoteKey(track.id, channel, note, inputId);
                  const appendEvent = (eventKey, eventData) =>
                    updateMidiTrack(track.id, t => ({ ...t, [eventKey]: [...(t[eventKey] || []), eventData] }));
                  if (command === 0x90 && velocity > 0) {
                    const retriggered = retriggerStudioMidiNote(
                      midiActiveNotesRef.current, key,
                      { trackId: track.id, channel, note, velocity, inputId }, beatNow,
                    );
                    if (retriggered) {
                      const recorded = finalizeStudioMidiNote(retriggered, beatNow, () => crypto.randomUUID());
                      updateMidiTrack(retriggered.trackId, t => ({
                        ...t, midiNotes: [...(t.midiNotes || []), recorded].sort((a, b) => a.startBeat - b.startBeat),
                      }));
                    }
                  } else if (command === 0x80 || (command === 0x90 && velocity === 0)) {
                    const active = midiActiveNotesRef.current.get(key);
                    if (!active) return;
                    if (midiSustainRef.current.get(studioMidiSustainKey(track.id, channel, inputId))) {
                      midiActiveNotesRef.current.set(key, { ...active, released: true });
                      return;
                    }
                    midiActiveNotesRef.current.delete(key);
                    const durationBeats = Math.max(.25, Math.round((beatNow - active.startBeat) * 4) / 4);
                    const recorded = { id: crypto.randomUUID(), note: active.note, startBeat: Math.round(active.startBeat * 4) / 4, durationBeats, velocity: active.velocity };
                    updateMidiTrack(active.trackId, t => ({
                      ...t, midiNotes: [...(t.midiNotes || []), recorded].sort((a, b) => a.startBeat - b.startBeat),
                    }));
                  } else if (command === 0xb0) {
                    const controller = note;
                    const value = velocity;
                    appendEvent('midiCC', { id: crypto.randomUUID(), beat: Math.round(beatNow * 1000) / 1000, controller, value, channel });
                    if (controller === 64) {
                      const sustainKey = studioMidiSustainKey(track.id, channel, inputId);
                      const down = value >= 64;
                      midiSustainRef.current.set(sustainKey, down);
                      if (!down) {
                        const released = releasedStudioMidiSustainNotes(midiActiveNotesRef.current, track.id, channel, inputId);
                        released.forEach(([activeKey, active]) => {
                          midiActiveNotesRef.current.delete(activeKey);
                          const durationBeats = Math.max(.25, Math.round((beatNow - active.startBeat) * 4) / 4);
                          const recorded = { id: crypto.randomUUID(), note: active.note, startBeat: Math.round(active.startBeat * 4) / 4, durationBeats, velocity: active.velocity };
                          updateMidiTrack(active.trackId, t => ({
                      ...t, midiNotes: [...(t.midiNotes || []), recorded].sort((a, b) => a.startBeat - b.startBeat),
                    }));
                        });
                      }
                    }
                  } else if (command === 0xe0) {
                    const bend14 = (velocity << 7) | note;
                    appendEvent('midiPitchBend', { id: crypto.randomUUID(), beat: Math.round(beatNow * 1000) / 1000, value: bend14 - 8192, channel });
                  }
                });
              };
      });
    };

    const checkDevices = async () => {
      if (!mounted) return;
      const hardwareScan = ++latestHardwareScan;
      let hasMic = false;
      let hasInterface = false;
      let hasOutput = false;

      // Web MIDI is independent from microphone enumeration. Browsers that
      // cannot enumerate audio hardware can still support MIDI controllers.
      try {
        const devices = navigator.mediaDevices?.enumerateDevices
          ? await navigator.mediaDevices.enumerateDevices()
          : [];
        if (!isCurrentStudioHardwareScan(hardwareScan, latestHardwareScan, mounted)) return;
        for (const device of devices) {
          if (device.kind === 'audioinput') {
            hasMic = true;
            const label = device.label.toLowerCase();
            if (label && (label.includes('usb') || label.includes('interface') || label.includes('focusrite') || label.includes('steinberg') || label.includes('behringer') || label.includes('universal'))) {
              hasInterface = true;
            }
          }
          if (device.kind === 'audiooutput') {
            hasOutput = true;
          }
        }

      } catch (err) {
        console.warn("Audio hardware enumeration failed; MIDI detection will still run", err);
      }

      if (!isCurrentStudioHardwareScan(hardwareScan, latestHardwareScan, mounted)) return;
      let hasMidi = false;
      if (navigator.requestMIDIAccess) {
          try {
            if (!midiAccess) {
              midiAccessRequest ||= navigator.requestMIDIAccess({ sysex: false });
              midiAccess = await midiAccessRequest;
              if (!mounted) return;
              midiAccessRef.current = midiAccess;
              midiAccess.onstatechange = (e) => {
                if (!mounted) return;
                if (e.port?.type === 'input' && e.port.state === 'disconnected') {
                  const disconnectedId = e.port.id ?? '';
                  const inputEpoch = historyEpochRef.current;
                  const stopBeat = currentTimeRef.current * (bpmRef.current / 60);
                  const strandedNotes = drainStudioDisconnectedMidiNotes(
                    midiActiveNotesRef.current, midiSustainRef.current, disconnectedId,
                  );
                  if (midiInputsBound.has(e.port)) {
                    e.port.onmidimessage = null;
                    midiInputsBound.delete(e.port);
                  }
                  if (midiRecordingRef.current && strandedNotes.length) {
                    // Preserve the notes up to disconnect; never apply them to
                    // a newer project or a subsequent recording session.
                    const stoppedMidiTracks = new Set(tracksRef.current
                      .filter(t => t.armed && ['midi', 'instrument'].includes(t.type))
                      .map(t => String(t.id)));
                    const finalized = strandedNotes.map(note => ({
                      trackId: String(note.trackId),
                      recorded: finalizeStudioMidiNote(note, stopBeat, () => crypto.randomUUID()),
                    }));
                    setTracks(prev => {
                      if (!mounted || historyEpochRef.current !== inputEpoch) return prev;
                      return prev.map(track => {
                        if (!stoppedMidiTracks.has(String(track.id))) return track;
                        const additions = finalized.filter(item => item.trackId === String(track.id))
                          .map(item => item.recorded);
                        if (!additions.length) return track;
                        return { ...track, midiNotes: [...(track.midiNotes || []), ...additions]
                          .sort((a, b) => a.startBeat - b.startBeat) };
                      });
                    });
                  }
                }
                bindMidiInputs();
                setHardware(prev => ({ ...prev, midi: e.currentTarget.inputs.size > 0 }));
              };
            }
            hasMidi = midiAccess.inputs.size > 0;
            bindMidiInputs();
          } catch (e) {
            // A failed permission request must not poison later retries.
            midiAccessRequest = null;
            console.warn("MIDI access denied or unsupported", e);
          }
      }

      if (isCurrentStudioHardwareScan(hardwareScan, latestHardwareScan, mounted)) {
        setHardware({
          mic: hasMic,
          interface: hasInterface,
          output: hasOutput,
          midi: midiAccess ? midiAccess.inputs.size > 0 : hasMidi,
        });
      }
    };

    const onAudioDeviceChange = () => {
      audioRouteEpochRef.current += 1;
      checkDevices();
    };
    checkDevices();
    if (navigator.mediaDevices) {
      navigator.mediaDevices.addEventListener('devicechange', onAudioDeviceChange);
    }
    
    return () => {
      mounted = false;
      latestHardwareScan += 1;
      if (navigator.mediaDevices) {
        navigator.mediaDevices.removeEventListener('devicechange', onAudioDeviceChange);
      }
      if (midiAccess) {
        midiAccess.onstatechange = null;
        midiInputsBound.forEach(input => { input.onmidimessage = null; });
        midiInputsBound.clear();
        if (midiAccessRef.current === midiAccess) midiAccessRef.current = null;
      }
    };
  }, []);

  const stopRecordingProcess = (keepPlaying = false, recorderAlreadyStopped = false, originalStartTime = null) => {
    clearSpectralMonitor();monitorRequestedRef.current=false;setMonitorRequested(false);
    if (midiRecordingRef.current && (!mediaRecorderRef.current ||
        (mediaRecorderRef.current.state === 'inactive' && !recorderAlreadyStopped))) {
      midiRecordingRef.current = false;
      const stoppedMidiEpoch = historyEpochRef.current;
      const stoppedMidiArmedIds = new Set(tracksRef.current
        .filter(t => t.armed && ['midi', 'instrument'].includes(t.type))
        .map(t => String(t.id)));
      const stopBeat = currentTimeRef.current * (bpmRef.current / 60);
      const heldNotes = [...midiActiveNotesRef.current.values()];
      midiActiveNotesRef.current.clear();
      midiSustainRef.current.clear();
      setTracksWithHistory(prev => {
        // A queued MIDI-only stop must not mutate a different project,
        // even if new tracks reuse the same IDs.
        if (historyEpochRef.current !== stoppedMidiEpoch) return prev;
        return prev.map(t => {
          if (!stoppedMidiArmedIds.has(String(t.id)) || !['midi', 'instrument'].includes(t.type)) return t;
          const finalized = heldNotes.filter(note => String(note.trackId) === String(t.id)).map(note => ({
            id: crypto.randomUUID(),
            note: note.note,
            startBeat: Math.round(note.startBeat * 4) / 4,
            durationBeats: Math.max(.25, Math.round((stopBeat - note.startBeat) * 4) / 4),
            velocity: note.velocity,
          }));
          return { ...t, armed: false, midiNotes: [...(t.midiNotes || []), ...finalized].sort((a, b) => a.startBeat - b.startBeat) };
        });
      });
      setRecordingStartTime(null);
      if (!keepPlaying) Object.values(audioElementsRef.current).forEach(audio => audio.pause());
      sounds.recStop();
      toast.success('MIDI recording stopped');
      return;
    }
    if (mediaRecorderRef.current && (mediaRecorderRef.current.state !== 'inactive' || recorderAlreadyStopped)) {
      // Keep one unfinished capture per editor. A second Stop must not
      // overwrite the first callback while its bytes are being finalized.
      if (recordingFinalizeInFlightRef.current) return;
      recordingFinalizeInFlightRef.current = true;
      setMobileTakeFinalizing(true);
      // Capture this take's source and destination before any asynchronous
      // browser callback. A later take must not replace its chunks or targets.
      const stoppedRecorder = mediaRecorderRef.current;
      const stoppedCheckpoint = recordingCheckpointRef.current;
      recordingCheckpointRef.current = null;
      stoppedCheckpoint?.stop();
      const stoppedChunks = audioChunksRef.current;
      const stoppedArmedIds = new Set(tracksRef.current.filter(t => t.armed).map(t => String(t.id)));
      const stoppedOverdub = { ...recordingOverdubRef.current, playbackLatencyEnd:mixEngineRef.current?.playbackLatencySnapshot() };
      const stoppedRouteUnchanged = stoppedOverdub.routeEpoch === audioRouteEpochRef.current;
      const stoppedStartTime = originalStartTime !== null ? originalStartTime :
        (recordingStartTime !== null ? recordingStartTime : currentTimeRef.current);
      const stoppedEndTime = currentTimeRef.current;
      const stoppedSessionEpoch = historyEpochRef.current;
      const stoppedMidiEnabled = midiRecordingRef.current;
      const trainingOwner = user?.id || null;
      const trainingOptedInAtStart = trainMyVoice;
      const captureHadMicTrack = tracksRef.current.some(track => track.armed && !['midi', 'instrument'].includes(track.type));
      const stoppedMidiNotes = stoppedMidiEnabled ? [...midiActiveNotesRef.current.values()] : [];
      const stoppedBpm = bpmRef.current;
      // Freeze the MIDI take at Stop, not after asynchronous audio decoding.
      midiRecordingRef.current = false;
      midiActiveNotesRef.current.clear();
      midiSustainRef.current.clear();
      stoppedRecorder.onstop = async () => {
        let transientRecordedUrl = null;
        let recordedUrlTransferred = false;
        let durableRecoverySaved = false;
        try {
        if (historyEpochRef.current !== stoppedSessionEpoch) return;
        const recordingMimeType =
          stoppedRecorder.mimeType ||
          stoppedChunks.find((chunk) => chunk?.type)?.type ||
          'audio/webm';
        const blob = new Blob(stoppedChunks, { type: recordingMimeType });
        if (blob.size === 0) {
          // Empty microphone captures preserve the independently captured MIDI
          // notes, but must not erase any previously recorded audio clip.
          setTracksWithHistory(prev => {
            if (historyEpochRef.current !== stoppedSessionEpoch) return prev;
            const stopBeat = stoppedEndTime * (stoppedBpm / 60);
            return prev.map(t => {
              if (!stoppedArmedIds.has(String(t.id))) return t;
              if (!['midi', 'instrument'].includes(t.type) || !stoppedMidiEnabled) {
                return { ...t, armed: false };
              }
              const finalized = stoppedMidiNotes.filter(note => String(note.trackId) === String(t.id)).map(note => ({
                id: crypto.randomUUID(), note: note.note,
                startBeat: Math.round(note.startBeat * 4) / 4,
                durationBeats: Math.max(.25, Math.round((stopBeat - note.startBeat) * 4) / 4),
                velocity: note.velocity,
              }));
              return { ...t, armed: false, midiNotes: [...(t.midiNotes || []), ...finalized].sort((a, b) => a.startBeat - b.startBeat) };
            });
          });
          if (historyEpochRef.current === stoppedSessionEpoch) {
            setRecordingStartTime(null);
            if (captureHadMicTrack) trackProductEvent("studio_capture_failed", { user_id: trainingOwner || "", source: "studio", reason: "empty_capture" });
            toast.error("No audio was captured. Please check your microphone and try again.");
          }
          return;
        }
        const audioUrl = URL.createObjectURL(blob);
        transientRecordedUrl = audioUrl;
        // Commit the complete audio bytes to device-local IndexedDB *before*
        // asynchronous waveform decoding. A reload can destroy blob: URLs,
        // but a completed take remains recoverable on this device when the
        // browser grants storage. Never upload or train from this backup.
        if (isMobile && trainingOwner && captureHadMicTrack) {
          try {
            await stoppedCheckpoint?.wait();
            await saveStudioRecoveryTake({
              ownerId: trainingOwner, scope: studioRecoveryScope(roomId),
              ...(stoppedCheckpoint ? { id: stoppedCheckpoint.id, replaceExisting: true } : {}),
              audio: blob, duration: Math.max(0, stoppedEndTime - stoppedStartTime),
              startTime: stoppedStartTime, name: tracksRef.current.find(t => stoppedArmedIds.has(String(t.id)) &&
                !['midi', 'instrument'].includes(t.type))?.name || 'Mobile vocal',
            });
            durableRecoverySaved = true;
            window.dispatchEvent(new Event('nalichat:mobile-take-recovered'));
          } catch (error) {
            console.warn('Device-only Studio take backup unavailable:', error?.message);
            toast.warning('Take captured, but device recovery backup is unavailable. Save your Studio project to keep it.');
          }
        }

        let realWaveform = [];
        let recordedDuration = null;
        let captureQuality = null;
        let waveformUnavailable = false;
        let waveformAudioCtx = null;
        try {
          if (stoppedRecorder.incrementalStorage) {
            // Native mono PCM WAV needs no full-file decoding or resampling.
            const measured = await analyzeStudioPcmWav(blob, WAVEFORM_POINTS);
            recordedDuration = measured.duration;
            realWaveform = measured.waveform;
            captureQuality = measured.captureQuality;
          } else {
            const arrayBuffer = await blob.arrayBuffer();
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass) throw new Error("Web Audio is not supported");
            waveformAudioCtx = new AudioContextClass();
            const audioBuffer = await waveformAudioCtx.decodeAudioData(arrayBuffer);
            recordedDuration = audioBuffer.duration;
            realWaveform = studioRecordedWaveform(audioBuffer, WAVEFORM_POINTS);
            captureQuality = analyzeStudioCaptureQuality(audioBuffer);
          }
        } catch (e) {
          waveformUnavailable = true;
          console.error("Unable to decode recorded waveform; keeping original captured audio", e);
        } finally {
          if (waveformAudioCtx && waveformAudioCtx.state !== 'closed') {
            void waveformAudioCtx.close().catch(() => {});
          }
        }
        
        if (historyEpochRef.current !== stoppedSessionEpoch) return;
        const stopBeat = stoppedEndTime * (stoppedBpm / 60);
        const heldMidiNotes = stoppedMidiNotes;
        // Once a take is queued for track ownership, its blob URL is kept
        // until the editor's normal track/Undo cleanup no longer retains it.
        setTracksWithHistory(prev => {
          if (historyEpochRef.current !== stoppedSessionEpoch) {
            URL.revokeObjectURL(audioUrl);
            return prev;
          }
          const midiFinalized = prev.map(t => {
            if (!stoppedArmedIds.has(String(t.id)) || !['midi', 'instrument'].includes(t.type)) return t;
            const finalized = heldMidiNotes.filter(note => String(note.trackId) === String(t.id)).map(note => ({
              id: crypto.randomUUID(), note: note.note,
              startBeat: Math.round(note.startBeat * 4) / 4,
              durationBeats: Math.max(.25, Math.round((stopBeat - note.startBeat) * 4) / 4),
              velocity: note.velocity,
            }));
            return { ...t, armed: false, midiNotes: [...(t.midiNotes || []), ...finalized].sort((a, b) => a.startBeat - b.startBeat) };
          });
          return applyStudioRecordedTake(
            midiFinalized.map((t, index) => ({
              ...t,
              armed: stoppedArmedIds.has(String(prev[index].id)) &&
                !['midi', 'instrument'].includes(t.type),
            })),
            {
              audioUrl, waveform: realWaveform, captureQuality,
              latencyCorrectionSeconds: stoppedRouteUnchanged ? safeNaliOverdubCompensation(stoppedOverdub.latencyProfile, {
                ...stoppedOverdub, duration: recordedDuration || Math.max(1, stoppedEndTime - stoppedStartTime),
              }) : 0,
              startTime: stoppedStartTime,
              duration: recordedDuration || Math.max(1, stoppedEndTime - stoppedStartTime),
              nextId: nextTrackId(prev),
            },
          );
        });
        recordedUrlTransferred = true;
        // A normal recording finish leaves the cursor beyond the playable take.
        // Preserve an explicit seek or Stop, and let configured post-roll finish.
        if (!keepPlaying && currentTimeRef.current === stoppedEndTime) {
          updateCurrentTime(stoppedStartTime);
        }
        if (captureHadMicTrack) trackFirstStudioRecording(trainingOwner);
        // Explicitly opted-in voice training only. Never train other customers'
        // recordings or share model weights across accounts. Recording save is
        // already complete, so training errors cannot destroy the captured take.
        if (shouldTrainNaliVoiceTake({
          optedIn: trainingOptedInAtStart,
          owner: trainingOwner, recordingBytes: blob.size, hadMicrophoneTrack: captureHadMicTrack,
        })) {
          void trainPrivateNaliVoiceFromRecording(trainingOwner, blob).then(result => {
            if (result?.trained && user?.id === trainingOwner && historyEpochRef.current === stoppedSessionEpoch) {
              toast.success('Private NaliVoice learned from your new recording.');
            }
          }).catch(error => {
            console.warn('Local voice training unavailable:', error?.message || 'unknown');
            if (user?.id === trainingOwner && historyEpochRef.current === stoppedSessionEpoch) {
              toast.warning('Recording saved, but private NaliVoice training could not finish.');
            }
          });
        }
        if (historyEpochRef.current === stoppedSessionEpoch) {
          setRecordingStartTime(null);
          if (waveformUnavailable) {
            toast.warning("Recording captured, but its waveform could not be decoded. The original audio was kept.");
          } else if (captureQuality && ['clipping', 'quiet', 'silent'].includes(captureQuality.status)) {
            toast.warning(`Recording saved. ${captureQuality.note}`);
          } else {
            toast.success("Recording saved! Audio level looks healthy.");
          }
        }
        } catch (error) {
          console.error("Studio recording finalization failed", error);
          // A failed take must not leave stale record-arm indicators, but
          // must never clear audio or controls belonging to a newer session.
          if (historyEpochRef.current === stoppedSessionEpoch) {
            setTracksWithHistory(prev => {
              if (historyEpochRef.current !== stoppedSessionEpoch) return prev;
              return studioRecoverMidiOnAudioFailure(prev, {
                armedIds: stoppedArmedIds, heldNotes: stoppedMidiNotes,
                stoppedMidiEnabled, stopBeat: stoppedEndTime * (stoppedBpm / 60),
                nextId: () => crypto.randomUUID(),
              });
            });
            setRecordingStartTime(null);
            if (captureHadMicTrack) trackProductEvent("studio_capture_failed", { user_id: trainingOwner || "", source: "studio", reason: "finalization_failed" });
            toast.error("Recording could not be finalized. Your existing tracks were preserved.");
          }
        } finally {
          // Only remove incremental PCM after the complete device backup commits.
          // Always release the session lock, even on early return or save failure.
          try {
            await stoppedRecorder.settleRecoveryStorage?.(durableRecoverySaved);
          } catch (error) {
            console.warn('PCM recovery cleanup unavailable:', error?.message);
          }
          if (studioMountedRef.current) window.dispatchEvent(new Event('nalichat:mobile-take-recovered'));
          // If finalization failed before ownership passed to a track, do
          // not retain a temporary blob URL that no player can reference.
          if (transientRecordedUrl && !recordedUrlTransferred) {
            URL.revokeObjectURL(transientRecordedUrl);
          }
          // Drop only this finished recorder. A later capture must not be
          // disconnected by an older callback.
          if (mediaRecorderRef.current === stoppedRecorder) {
            mediaRecorderRef.current = null;
          }
          recordingFinalizeInFlightRef.current = false;
          if (studioMountedRef.current) setMobileTakeFinalizing(false);
        }
      };
      try {
        // Browser-initiated stops already delivered their final dataavailable
        // event. Reuse the same completion path without calling stop() twice.
        if (recorderAlreadyStopped) void stoppedRecorder.onstop();
        else stoppedRecorder.stop();
      } catch (error) {
        console.error("Studio MediaRecorder stop failed", error);
        stoppedRecorder.onstop = null;
        stoppedRecorder.dispose?.();
        void stoppedRecorder.settleRecoveryStorage?.(false)?.catch(() => {});
        if (mediaRecorderRef.current === stoppedRecorder) {
          mediaRecorderRef.current = null;
        }
        recordingFinalizeInFlightRef.current = false;
        if (studioMountedRef.current) setMobileTakeFinalizing(false);
        if (historyEpochRef.current === stoppedSessionEpoch) {
          setTracksWithHistory(prev => {
            if (historyEpochRef.current !== stoppedSessionEpoch) return prev;
            return studioRecoverMidiOnAudioFailure(prev, {
                armedIds: stoppedArmedIds, heldNotes: stoppedMidiNotes,
                stoppedMidiEnabled, stopBeat: stoppedEndTime * (stoppedBpm / 60),
                nextId: () => crypto.randomUUID(),
              });
          });
          setRecordingStartTime(null);
          toast.error("Recording could not stop safely. Your existing tracks were preserved.");
        }
      }
    } else {
      setTracksWithHistory(prev => prev.map(t => {
        if (t.armed) {
          // Cancel recording without modifying an existing clip's waveform.
          return { ...t, armed: false };
        }
        return t;
      }));
      setRecordingStartTime(null);
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    recordingStartRealRef.current = null;
    // Stop overdub playback when recording ends — unless post-roll is keeping it alive
    if (!keepPlaying) {
      Object.values(audioElementsRef.current).forEach(audio => audio.pause());
    }
    sounds.recStop();
  };

  const toggleRecord = async () => {
    if (!isRecording) playbackReviewRef.current = null;
    if (spectralEnabled && !isRecording) { playbackAttemptRef.current += 1; resetSpectralTransport(); }
    if (!isRecording && recordingFinalizeInFlightRef.current) {
      toast.error("The previous recording is still being saved. Finish that take before recording again.");
      return;
    }
    if (!isRecording && microphoneStartupRef.current.pending) {
      toast.error("Microphone access is already being requested. Press Stop to cancel.");
      return;
    }
    if (!isRecording && !tracks.some(t => t.armed)) {
      toast.error("Please arm at least one track to record (click the circle icon on a track)");
      return;
    }
    if (!isRecording && tracks.length + studioNewRecordingLaneCount(tracks) > maxTracks) {
      toast.error("Not enough room for a new take. Free up a track before recording.");
      return;
    }
    // Pro Tools count-in: if metronome is on and starting a fresh recording,
    // show a 1-bar count-in overlay first. The onComplete callback re-invokes us.
    if (!isRecording && metronomeEnabled && !skipCountInRef.current) {
      setCountInActive(true);
      return;
    }
    skipCountInRef.current = false;

    // Pre-roll: use only the real timeline before punch-in. At 0:00 there
    // is no lead-in to hear, so begin recording without a transport round trip.
    const preRollWindow = studioPreRollWindow(currentTimeRef.current, preRoll);
    if (!isRecording && preRollWindow.enabled && !skipPreRollRef.current) {
      // A pending pre-roll must not be queued twice while playback starts.
      if (pendingRecordStartRef.current !== null) return;
      const preRollRequest = ++preRollRequestRef.current;
      const preRollEpoch = historyEpochRef.current;
      const recordStartPos = currentTimeRef.current;
      pendingRecordStartRef.current = recordStartPos;
      updateCurrentTime(preRollWindow.startTime);
      sounds.nav();
      setActivity(`Pre-roll ${preRollWindow.duration.toFixed(2)}s → recording 🎙️`);
      // Start playback of existing (non-armed) tracks for context.
      const preRollPlayPromises = [];
      const preRollAudio = [];
      tracks.forEach(track => {
        const position = studioPlaybackPosition(track, currentTimeRef.current);
        if (!isStudioArmedLane(track, tracks) && track.audioUrl && !track.muted &&
            (!tracks.some(t => t.solo) || track.solo) && position.active) {
          const audio = getTrackAudio(track);
          if (!audio) return;
          audio.currentTime = position.sourceTime;
          preRollAudio.push(audio);
          preRollPlayPromises.push(
            audio.play().then(() => true).catch((error) => {
              console.error("Pre-roll playback error:", error);
              return false;
            })
          );
        }
      });
      if (preRollPlayPromises.length > 0) {
        const started = await Promise.all(preRollPlayPromises);
        if (preRollRequestRef.current !== preRollRequest ||
            historyEpochRef.current !== preRollEpoch ||
            pendingRecordStartRef.current !== recordStartPos) {
          // Playback can resolve AFTER Stop. Pause only media still attached
          // to this pre-roll, not players from a replacement project.
          preRollAudio.forEach(audio => {
            if (Object.values(audioElementsRef.current).includes(audio)) audio.pause();
          });
          return;
        }
        if (!started.some(Boolean)) {
          pendingRecordStartRef.current = null;
          preRollAudio.forEach(audio => audio.pause());
          updateCurrentTime(recordStartPos);
          toast.error("Pre-roll audio couldn't start. Click Record again to retry.");
          return;
        }
      }
      if (preRollRequestRef.current !== preRollRequest ||
          historyEpochRef.current !== preRollEpoch ||
          pendingRecordStartRef.current !== recordStartPos) return;
      setIsPlaying(true);
      return; // RAF loop will call toggleRecord when playhead reaches recordStartPos
    }
    // One-shot bypass when pre-roll playback reaches its punch-in position.
    skipPreRollRef.current = false;

    if (isPlaying) {
      playbackAttemptRef.current += 1;
      setIsPlaying(false);
    }

    if (!isRecording) {
      const armedMidiOnly = tracks.some(t => t.armed && ['midi', 'instrument'].includes(t.type)) && !tracks.some(t => t.armed && !['midi', 'instrument'].includes(t.type));
      if (armedMidiOnly) {
        if (!midiAccessRef.current || midiAccessRef.current.inputs.size === 0) {
          toast.error('No MIDI input detected. Connect a MIDI controller and refresh MIDI devices.');
          return;
        }
        midiActiveNotesRef.current.clear();
        midiSustainRef.current.clear();
        midiRecordingRef.current = true;
        setIsRecording(true);
        setRecordingStartTime(currentTimeRef.current);
        setActivity('Recording MIDI 🎹');
        toast.success('MIDI recording started');
        sounds.recStart();
        return;
      }
      const startupToken = ++microphoneStartupRef.current.token;
      const startupEpoch = historyEpochRef.current;
      microphoneStartupRef.current.pending = true;
      const captureAnalytics = { user_id: user?.id || "", source: "studio", device_type: isMobile ? "mobile" : "desktop" };
      trackProductEvent("studio_mic_requested", captureAnalytics);
      let startupStream = null;
      let startupContext = null;
      let startupRecorder = null;
      let startupMonitor = null;
      try {
        const stream = await openStudioMicrophone(navigator.mediaDevices);
        startupStream = stream;
        // Stop, project restore or a newer attempt may have happened while
        // the browser permission prompt was open. Never start a stale capture.
        if (!studioMountedRef.current ||
            microphoneStartupRef.current.token !== startupToken ||
            historyEpochRef.current !== startupEpoch) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        mediaStreamRef.current = stream;
        recordingOverdubRef.current = {
          routeEpoch: audioRouteEpochRef.current,
          latencyProfile: readStudioLatencyProfile(),
          micDeviceId: stream.getAudioTracks?.()[0]?.getSettings?.().deviceId || null,
          hasBackingTrack: tracks.some(track => !isStudioArmedLane(track, tracks) && track.audioUrl &&
            !track.muted && (!tracks.some(t => t.solo) || track.solo) &&
            studioPlaybackPosition(track, currentTimeRef.current).active),
        };
        const micSettings = inspectSharedStudioCaptureSettings(stream.getAudioTracks?.()[0]?.getSettings?.());
        if (micSettings.warning) toast.warning(micSettings.warning);

        const audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
        startupContext = audioCtx;
        audioContextRef.current = audioCtx;
        recordingOverdubRef.current.outputLatencyMs = Number.isFinite(audioCtx.outputLatency)
          ? Math.round(audioCtx.outputLatency * 1000 * 10) / 10 : null;
        const source = audioCtx.createMediaStreamSource(stream);
        
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;
        dataArrayRef.current = new Uint8Array(analyser.fftSize);
        liveWaveformRef.current = [];

        // Monitor audio with reduced volume to prevent loud feedback
        const gainNode = audioCtx.createGain();
        gainNode.gain.value = 0.0; // Disabled by default to prevent nasty feedback loops
        source.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        // Start actual recording with frequent chunks for memory efficiency
        // Opt-in during browser validation. Unsupported storage falls back to RAM PCM.
        let incrementalOptIn = false;
        try { incrementalOptIn = window.localStorage.getItem('nalichat:incremental-pcm') === '1'; } catch {}
        const createPcmSpool = incrementalOptIn && isMobile && user?.id
          ? sampleRate => openStudioPcmSpool(crypto.randomUUID(), {
              ownerId:user.id, scope:studioRecoveryScope(roomId), sampleRate,
            })
          : null;
        const { recorder: mediaRecorder, lossless } = await createPreferredStudioRecorder(stream, {
          MediaRecorderType: globalThis.MediaRecorder, createPcmSpool,
        });
        // Lossless AudioWorklet initialization is asynchronous on some phones.
        // Never start a capture belonging to a canceled or replaced session.
        if (!studioMountedRef.current ||
            microphoneStartupRef.current.token !== startupToken ||
            historyEpochRef.current !== startupEpoch) {
          mediaRecorder.dispose?.();
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        startupRecorder = mediaRecorder;
        if (spectralEnabled) {
          // Prepare backing audio before capture starts. Strict recording mode
          // avoids mixing variable-delay legacy tracks into a calibrated take.
          const backing=tracksRef.current.filter(t=>t.audioUrl && !isStudioArmedLane(t,tracksRef.current));
          if(backing.length){
            Object.values(audioElementsRef.current).forEach(a=>a.pause());
            const routed=backing.map(t=>getTrackAudio(t)).every(a=>a && a.dataset.fxBypass!=='1');
            const result=routed?await mixEngineRef.current.prepareSpectralPlayback({recording:true,allowHybrid:false,reserve:monitorRequestedRef.current ? .8 : .65}):{status:'unavailable'};
            if(!studioMountedRef.current || microphoneStartupRef.current.token!==startupToken || historyEpochRef.current!==startupEpoch){
              mediaRecorder.dispose?.();stream.getTracks().forEach(t=>t.stop());
              if(audioContextRef.current===audioCtx)audioContextRef.current=null;
              if(audioCtx.state!=='closed')await audioCtx.close();
              return;
            }
            if(result.status!=='ready')toast.info('Recording with the existing low-overhead VoxShift engine.');
          }
        }
        if(spectralEnabled && monitorRequestedRef.current){
          const armed=tracksRef.current.find(t=>t.armed && !['midi','instrument'].includes(t.type));
          const fx=armed?getTrackEffects(armed).voxshift:null;
          const ratio=fx && fx.enabled!==false?voxPitchRatio(fx.params):1;
          try{
            startupMonitor=await createStudioSpectralMonitor(audioCtx,source,{enabled:true,ratio});
            if(!studioMountedRef.current || microphoneStartupRef.current.token!==startupToken || historyEpochRef.current!==startupEpoch){
              startupMonitor.dispose();mediaRecorder.dispose?.();stream.getTracks().forEach(t=>t.stop());
              if(audioContextRef.current===audioCtx)audioContextRef.current=null;
              if(audioCtx.state!=='closed')await audioCtx.close();return;
            }
            if(monitorRequestedRef.current){spectralMonitorRef.current=startupMonitor;}
            else startupMonitor.dispose();
          }catch(error){
            console.warn('Headphone monitor unavailable:',error);
            if(studioMountedRef.current && microphoneStartupRef.current.token===startupToken && historyEpochRef.current===startupEpoch){
              monitorRequestedRef.current=false;setMonitorRequested(false);
            }
          }
        }
        // A rejected monitor initialization can also arrive after cancellation.
        if(!studioMountedRef.current || microphoneStartupRef.current.token!==startupToken || historyEpochRef.current!==startupEpoch){
          throw new Error('Recording startup superseded');
        }
        if (lossless) toast.info('Recording lossless WAV on this device.');
        mediaRecorderRef.current = mediaRecorder;
        const captureChunks = [];
        // The spontaneous onstop handler captures this value before React
        // updates recordingStartTime; it must not place the take at error time.
        const captureStartTime = currentTimeRef.current;
        audioChunksRef.current = captureChunks;
        mediaRecorder.ondataavailable = (e) => {
          if (e.data?.size > 0) captureChunks.push(e.data);
        };
        // A browser encoder can fail without ending the microphone track.
        // Try to finish the bytes already captured, exactly once. Some PCM
        // recorders emit error after turning inactive, then still emit onstop;
        // in that case let normal finalization process their last WAV chunk.
        mediaRecorder.onerror = event => {
          if (!studioMountedRef.current || mediaRecorderRef.current !== mediaRecorder ||
              recordingFinalizeInFlightRef.current) return;
          console.warn('Studio recorder error:', event?.error?.message || 'Capture encoder interrupted');
          if (mediaRecorder.state !== 'recording') return;
          toast.warning('Audio capture was interrupted. Finishing the recorded audio available so far.');
          setIsRecording(false);
          stopRecordingProcess();
        };
        // Native MediaRecorder errors may set state=inactive before onerror,
        // then deliver the last chunk and a spontaneous onstop. Finalize that
        // take here instead of discarding the already collected audio.
        mediaRecorder.onstop = () => {
          if (!studioMountedRef.current || mediaRecorderRef.current !== mediaRecorder ||
              recordingFinalizeInFlightRef.current) return;
          toast.warning('Recording stopped unexpectedly. Recovering the captured take.');
          setIsRecording(false);
          stopRecordingProcess(false, true, captureStartTime);
        };
        // Do not advance the backing track during asynchronous recorder setup.
        // Start the transport only after the microphone recorder is ready.
        recordingStartRealRef.current = performance.now();
        mediaRecorder.start(200);
        if(startupMonitor && spectralMonitorRef.current===startupMonitor && monitorRequestedRef.current)startupMonitor.setLevel(.15);
        recordingOverdubRef.current.hasBackingTrack = false;
        const playbackLatencyStart=mixEngineRef.current?.playbackLatencySnapshot();
        recordingOverdubRef.current.playbackLatencyStart=playbackLatencyStart;
        // Compare the actual backing output context, not the microphone monitor.
        recordingOverdubRef.current.outputLatencyMs=playbackLatencyStart?.outputLatencyMs ?? null;
        tracks.forEach(track => {
          const position = studioPlaybackPosition(track, captureStartTime);
          if (isStudioArmedLane(track, tracks) || !track.audioUrl || track.muted ||
              (tracks.some(t => t.solo) && !track.solo) || !position.active) return;
          try {
            const audio = getTrackAudio(track);
            if (!audio) return;
            audio.currentTime = position.sourceTime;
            const playback = audio.play();
            Promise.resolve(playback).then(() => {
              if (mediaRecorderRef.current === mediaRecorder && mediaRecorder.state === 'recording' && !audio.paused) {
                recordingOverdubRef.current.hasBackingTrack = true;
              }
            }).catch(error => console.warn('Overdub playback unavailable:', error));
          } catch (error) { console.warn('Overdub playback unavailable:', error); }
        });
        mobileCaptureAutoFinishRef.current = false;
        if (isMobile) setMobileCaptureProgress({elapsedSeconds:0,checkpointSeconds:0,capturedBytes:0,
          pcm:typeof mediaRecorder.snapshot === 'function',incremental:Boolean(mediaRecorder.incrementalStorage),checkpointError:false});
        // On supported PCM recorders, periodically persist complete WAV
        // snapshots locally. A force-closed browser may recover its last
        // successful checkpoint, not necessarily the final few seconds.
        recordingCheckpointRef.current?.stop();
        recordingCheckpointRef.current = isMobile && user?.id && !mediaRecorder.incrementalStorage
          ? (typeof mediaRecorder.snapshot === 'function'
            ? startMobileRecordingCheckpoints
            : startCompressedRecordingCheckpoints)({
              recorder: mediaRecorder, chunks: captureChunks, ownerId: user.id,
              scope: studioRecoveryScope(roomId), id: crypto.randomUUID(),
              name: tracks.find(track => track.armed && !['midi','instrument'].includes(track.type))?.name || 'Mobile vocal',
              startTime: currentTimeRef.current,
              onSaved: duration => {
                if (mediaRecorderRef.current === mediaRecorder && studioMountedRef.current) {
                  setMobileCaptureProgress(prev => ({...prev,checkpointSeconds:Math.max(prev.checkpointSeconds,duration),checkpointError:false}));
                }
                window.dispatchEvent(new Event('nalichat:mobile-take-recovered'));
              },
              onError: error => {
                console.warn('Mobile recording checkpoint unavailable:', error?.message);
                if (mediaRecorderRef.current === mediaRecorder && studioMountedRef.current)
                  setMobileCaptureProgress(prev => ({...prev,checkpointError:true}));
              },
            })
          : null;
        // OS device routing can end a microphone track while a user is
        // recording (Bluetooth disconnect, permission revocation, or call).
        // Finalize the bytes already captured rather than waiting forever
        // for the user's next tap. Never touch a subsequent recording.
        const micAudioTrack = stream.getAudioTracks?.()[0];
        if (micAudioTrack) micAudioTrack.onended = () => {
          if (!studioMountedRef.current || mediaRecorderRef.current !== mediaRecorder ||
              mediaRecorder.state !== 'recording' || recordingFinalizeInFlightRef.current) return;
          toast.warning('Your microphone disconnected. Finishing the audio captured so far.');
          setIsRecording(false);
          stopRecordingProcess();
        };

        const hasArmedMidi = tracks.some(t => t.armed && ['midi', 'instrument'].includes(t.type));
        if (hasArmedMidi && midiAccessRef.current?.inputs?.size > 0) {
          midiActiveNotesRef.current.clear();
          midiSustainRef.current.clear();
          midiRecordingRef.current = true;
        }
        
        microphoneStartupRef.current.pending = false;
        setIsRecording(true);
        setRecordingStartTime(captureStartTime);
        setActivity(hasArmedMidi && midiRecordingRef.current ? "Recording Audio + MIDI 🎙️🎹" : "Recording 🎙️");
        trackProductEvent("studio_mic_started", captureAnalytics);
        toast.success(hasArmedMidi && midiRecordingRef.current ? "Audio + MIDI recording started" : "Recording started (Mic active)");
        sounds.recStart();
      } catch (err) {
        // Permission may have succeeded before MediaRecorder or Web Audio
        // initialization failed. Release every resource acquired for THIS
        // startup without touching a newer capture.
        if (startupRecorder) {
          startupRecorder.onstop = null;
          startupRecorder.onerror = null;
          startupRecorder.ondataavailable = null;
          startupRecorder.dispose?.();
          if (startupRecorder.state !== 'inactive') {
            try { startupRecorder.stop(); } catch { /* invalid recorder state */ }
          }
          if (mediaRecorderRef.current === startupRecorder) mediaRecorderRef.current = null;
        }
        if(startupMonitor){try{startupMonitor.dispose();}catch{/* closed */}if(spectralMonitorRef.current===startupMonitor)spectralMonitorRef.current=null;}
        if (startupContext) {
          if (audioContextRef.current === startupContext) audioContextRef.current = null;
          if (startupContext.state !== 'closed') {
            try { await startupContext.close(); } catch { /* already closed */ }
          }
        }
        if (startupStream) {
          startupStream.getTracks().forEach(track => track.stop());
          if (mediaStreamRef.current === startupStream) mediaStreamRef.current = null;
        }
        // An old permission response cannot reset a newer project's UI.
        if (studioMountedRef.current &&
            microphoneStartupRef.current.token === startupToken &&
            historyEpochRef.current === startupEpoch) {
          Object.values(audioElementsRef.current).forEach(audio => audio.pause());
          analyserRef.current = null;
          dataArrayRef.current = null;
          recordingStartRealRef.current = null;
          setIsRecording(false);
          setRecordingStartTime(null);
          const reason = startupStream ? "recorder_initialization" : ["NotAllowedError", "PermissionDeniedError", "SecurityError"].includes(err?.name) ? "permission_denied" : ["NotFoundError", "DevicesNotFoundError"].includes(err?.name) ? "no_microphone" : err?.name === "NotSupportedError" ? "unsupported" : "device_unavailable";
          trackProductEvent("studio_mic_failed", { ...captureAnalytics, reason });
          console.error("Studio recording startup failed", err);
          toast.error(startupStream
            ? "Recording couldn't start. Your microphone was released; please try again."
            : studioMicrophoneErrorMessage(err));
        }
      } finally {
        if (microphoneStartupRef.current.token === startupToken) {
          microphoneStartupRef.current.pending = false;
        }
      }
    } else {
      setIsRecording(false);
      const hasPostRoll = postRoll > 0;
      stopRecordingProcess(hasPostRoll);
      if (hasPostRoll) {
        // Post-roll: keep playback running for postRoll seconds after recording stops
        pendingStopAfterRef.current = currentTimeRef.current + postRoll;
        setActivity(`Post-roll ${postRoll}s → stopping ⏹️`);
      }
    }
  };

  // Keep ref in sync so the RAF loop can invoke the latest toggleRecord for pre-roll
  toggleRecordRef.current = toggleRecord;

  const stop = () => {
    playbackReviewRef.current = null;
    clearSpectralMonitor();monitorRequestedRef.current=false;setMonitorRequested(false);
    playbackAttemptRef.current += 1;
    playbackStartingRef.current.clear();
    // Invalidate an in-flight permission request before it resolves.
    microphoneStartupRef.current.token += 1;
    microphoneStartupRef.current.pending = false;
    setIsPlaying(false);
    setCountInActive(false);
    skipCountInRef.current = false;
    skipPreRollRef.current = false;
    preRollRequestRef.current += 1;
    pendingRecordStartRef.current = null;
    pendingStopAfterRef.current = null;
    if (isRecording) { setIsRecording(false); stopRecordingProcess(); } else { sounds.recStop(); }
    Object.values(audioElementsRef.current).forEach(a => a.pause());
    if (spectralEnabled) resetSpectralTransport();
    // Stop must reset the playhead immediately: a delayed reset can fire
    // after a rapid Stop -> Play and unexpectedly seek the new playback.
    updateCurrentTime(0);
    playbackFailedRef.current.clear();
  };

  // Called when the count-in overlay finishes its 1-bar count → start actual recording
  const handleCountInComplete = () => {
    // An already-canceled count-in must never restart a recording.
    if (!countInActive) return;
    setCountInActive(false);
    skipCountInRef.current = true;
    toggleRecord();
  };

  // Studio shortcuts; deps are read after every render, so never stale.
  useStudioKeyboard(() => ({
    undo, redo, togglePlay, toggleRecord, stop, selectedTrackIds, setSelectedTrackIds, deleteSelectedTracks,
    duplicateSelectedTracks, splitSelectedTracks, toggleTrackProperty, addTrack, addVcaTrack, addFolderTrack,
    setEditMode, toggleSolo, toggleMute, setShowFadePresets, setActiveTool, activeTool, updateCurrentTime,
    setSelectionStart, setSelectionEnd, selectionStart, selectionEnd, tracks, setLoopActive, loopActive,
    setMetronomeEnabled, metronomeEnabled, handleHealSplit, handleToggleGroup, handleRepeatClip,
    handleSeparateStems, handleGenerateMelody, setShowBeatDetective, setTracksWithHistory, setShowBigCounter,
    showBigCounter, setShowAudioSuite, handleConsolidateClips, tabToClip, nudgeValue, zoom, currentTimeRef,
    sounds, requestSave: handleSave,
  }));

  const toggleMute = (trackId) => {
    sounds.click();
    setTracks(prev => {
      const target = prev.find(t => t.id === trackId);
      if (!target) return prev;
      const laneId = getStudioClipLaneId(target);
      const muted = !target.muted;
      // Muting a lane mutes every split piece, including after reload.
      return prev.map(t => getStudioClipLaneId(t) === laneId
        ? { ...t, muted, solo: muted ? false : t.solo } : t);
    });
  };

  const toggleSolo = (trackId) => {
    sounds.click();
    setTracks(prev => {
      const target = prev.find(t => t.id === trackId);
      if (!target) return prev;
      const laneId = getStudioClipLaneId(target);
      const solo = !target.solo;
      return prev.map(t => getStudioClipLaneId(t) === laneId
        ? { ...t, solo, muted: solo ? false : t.muted } : t);
    });
  };

  const toggleArm = (trackId) => {
    sounds.click();
    setTracks(prev => prev.map(t => t.id === trackId ? { ...t, armed: !t.armed } : t));
  };

  const updateVolume = (trackId, val) => {
    const value = val[0];
    setTracks(prev => {
      const target = prev.find(t => t.id === trackId);
      if (!target) return prev;
      const laneId = getStudioClipLaneId(target);
      return prev.map(t => {
      if (getStudioClipLaneId(t) !== laneId) return t;
      const mode = t.automationWriteMode || 'read';
      if (!isPlaying || mode === 'read' || t.automationMode !== 'volume') return { ...t, volume: value };
      const time = currentTimeRef.current;
      if (mode === 'latch') automationLatchRef.current.set(`${t.id}:volume`, value);
      const points = [...(t.automationPoints || [])];
      const windowSeconds = mode === 'write' ? 0.12 : 0.08;
      const filtered = points.filter(p => Math.abs(p.time - time) > windowSeconds);
      filtered.push({ time, value });
      filtered.sort((a, b) => a.time - b.time);
      return { ...t, volume: value, automationPoints: filtered };
      });
    });
  };

  const updateAutomatableTrack = (trackId, data) => {
    setTracks(prev => {
      const target = prev.find(t => t.id === trackId);
      if (!target) return prev;
      const laneId = getStudioClipLaneId(target);
      return prev.map(t => {
      if (getStudioClipLaneId(t) !== laneId) return t;
      const next = { ...t, ...data };
      const mode = t.automationWriteMode || 'read';
      if (!isPlaying || mode === 'read') return next;
      const keys = { pan: 'panAutomationPoints', send1: 'send1AutomationPoints', send2: 'send2AutomationPoints', send3: 'send3AutomationPoints' };
      const property = Object.keys(data).find(key => keys[key] && t.automationMode === key);
      if (!property) return next;
      const time = currentTimeRef.current;
      if (mode === 'latch') automationLatchRef.current.set(`${t.id}:${property}`, data[property]);
      const points = [...(t[keys[property]] || [])].filter(p => Math.abs(p.time - time) > (mode === 'write' ? 0.12 : 0.08));
      points.push({ time, value: data[property] });
      points.sort((a, b) => a.time - b.time);
      next[keys[property]] = points;
      return next;
      });
    });
  };

  const handleTrackClick = (e, trackId) => {
    if (e.ctrlKey || e.metaKey) {
      if (selectedTrackIds.includes(trackId)) {
        setSelectedTrackIds(selectedTrackIds.filter(id => id !== trackId));
      } else {
        setSelectedTrackIds([...selectedTrackIds, trackId]);
      }
    } else {
      setSelectedTrackIds([trackId]);
    }
  };

  const deleteSelectedTracks = () => {
    if (selectedTrackIds.length === 0) return;
    const hasRange = selectionStart !== null && selectionEnd !== null && Math.abs(selectionEnd - selectionStart) > 0.001;
    if (hasRange) {
      const rangeStart = Math.min(selectionStart, selectionEnd);
      const rangeEnd = Math.max(selectionStart, selectionEnd);
      const rangeDuration = rangeEnd - rangeStart;
      let nextId = nextTrackId(tracks);
      let changed = false;
      const nextTracks = [];
      tracks.forEach(t => {
        if (!selectedTrackIds.includes(t.id) || !t.waveform?.length) { nextTracks.push(t); return; }
        const start = t.startTime || 0;
        const duration = t.duration || 40;
        const end = start + duration;
        const cutStart = Math.max(start, rangeStart);
        const cutEnd = Math.min(end, rangeEnd);
        if (cutEnd <= cutStart) { nextTracks.push(t); return; }
        changed = true;
        const lineage = t.splitFrom || t.id;
        const leftDuration = cutStart - start;
        const rightDuration = end - cutEnd;
        if (leftDuration > 0.001) nextTracks.push({ ...t, duration: leftDuration, fullDuration: t.fullDuration || duration, splitFrom: lineage });
        if (rightDuration > 0.001) nextTracks.push({ ...t, id: nextId++, name: `${t.name} (After Clear)`, startTime: editMode === 'shuffle' ? cutStart : cutEnd, duration: rightDuration, fullDuration: t.fullDuration || duration, clipStart: (t.clipStart || 0) + (cutEnd - start), splitFrom: lineage });
      });
      if (!changed) { toast.error("The selection does not overlap a selected clip"); return; }
      const editedTracks = editMode === 'shuffle'
        ? nextTracks.map(t => {
          const start = t.startTime || 0;
          return !selectedTrackIds.includes(t.id) && start >= rangeEnd
            ? { ...t, startTime: Math.max(0, start - rangeDuration) }
            : t;
        })
        : nextTracks;
      setTracksWithHistory(editedTracks);
      setSelectedTrackIds([]);
      setSelectionStart(null);
      setSelectionEnd(null);
      toast.success(editMode === 'shuffle' ? "Selection cleared and gap closed" : "Selection cleared");
      sounds.error();
      return;
    }
    // In the Edit window, Delete/Clear should remove the selected clip(s) from
    // the timeline without revoking their underlying source media.
    sounds.error();
    selectedTrackIds.forEach(id => {
      if (audioElementsRef.current[id]) {
        releaseTrackAudio(id);
      }
    });
    const clearedClips = tracks.filter(t => selectedTrackIds.includes(t.id));
    const remaining = tracks.filter(t => !selectedTrackIds.includes(t.id));
    const nextTracks = editMode === 'shuffle'
      ? remaining.map(t => {
          const laneKey = t.splitFrom || t.id;
          const shiftLeft = clearedClips.reduce((sum, clip) => {
            const clipLaneKey = clip.splitFrom || clip.id;
            return clipLaneKey === laneKey && (clip.startTime || 0) < (t.startTime || 0)
              ? sum + (clip.duration || 0)
              : sum;
          }, 0);
          return shiftLeft > 0 ? { ...t, startTime: Math.max(0, (t.startTime || 0) - shiftLeft) } : t;
        })
      : remaining;
    setTracksWithHistory(nextTracks);
    setSelectedTrackIds([]);
    toast.success(editMode === 'shuffle' ? "Selected clips cleared — later clips shuffled left" : "Selected clips cleared");
  };

  const duplicateSelectedTracks = () => {
    if (selectedTrackIds.length === 0) return;
    sounds.success();

    if (tracks.length + selectedTrackIds.length > maxTracks) {
      toast.error(`Track limit reached (${maxTracks}). You have reached the current studio limit.`);
      return;
    }

    const newTracks = [];
    let nextId = nextTrackId(tracks);

    tracks.forEach(t => {
      if (selectedTrackIds.includes(t.id)) {
        const duration = t.duration || 40;
        newTracks.push({
          ...t,
          id: nextId++,
          name: `${t.name} (Copy)`,
          // Pro Tools Duplicate places the new clip directly after the source
          // instead of stacking a second clip at the same timeline position.
          startTime: (t.startTime || 0) + duration,
          armed: false,
          splitFrom: t.splitFrom || t.id,
        });
      }
    });

    setTracksWithHistory([...tracks, ...newTracks]);
    setSelectedTrackIds(newTracks.map(t => t.id));
    toast.success(`Duplicated ${newTracks.length} clip${newTracks.length === 1 ? '' : 's'}`);
  };

  const deleteTrack = (trackId) => {
    if (audioElementsRef.current[trackId]) {
      // Undo must create and route a fresh player for the restored clip.
      releaseTrackAudio(trackId);
    }
    playbackStartingRef.current.delete(trackId);
    playbackFailedRef.current.delete(trackId);
    // Do not revoke track.audioUrl here: split siblings and Undo history
    // may still reference the same temporary source.
    setTracksWithHistory(prev => prev.filter(t => t.id !== trackId));
    setSelectedTrackIds(prev => prev.filter(id => id !== trackId));
    toast.success("Track deleted");
  };
  const duplicateTrack = (track) => {
    if (tracks.length >= maxTracks) return toast.error(`Track limit reached (${maxTracks}). You have reached the current studio limit.`);
    const nextId = nextTrackId(tracks);
    setTracksWithHistory(prev => [...prev, { ...track, id: nextId, name: `${track.name} (Copy)` }]); toast.success("Track duplicated");
  };

  // Take playlists keep alternate performances on the same track.
  const createTakePlaylist = (track) => {
    // Resolve the playlist inside the state updater so rapid consecutive
    // clicks cannot replace a take created by the preceding update.
    setTracksWithHistory(prev => prev.map(current => {
      if (current.id !== track.id) return current;
      const playlists = Array.isArray(current.playlists) ? current.playlists : [];
      const usedTakeIds = new Set(playlists.map(item => String(item?.id)));
      const takeIdBase = `take-${Date.now()}`;
      let takeId = takeIdBase;
      let takeSuffix = 2;
      while (usedTakeIds.has(takeId)) takeId = `${takeIdBase}-${takeSuffix++}`;
      const take = {
        id: takeId,
        name: `${current.name}.${String(playlists.length + 1).padStart(2, '0')}`,
        audioUrl: current.audioUrl || null,
        file_url: current.file_url || current.audioUrl || null,
        waveform: compactStudioWaveform(current.waveform),
        startTime: current.startTime || 0,
        duration: current.duration || 0,
        clipStart: current.clipStart || 0,
        fullDuration: Math.max(current.fullDuration || 0, (current.clipStart || 0) + (current.duration || 0)),
        waveformVersion: current.waveformVersion,
        clipGain: current.clipGain || 0,
        fadeIn: current.fadeIn || 0,
        fadeOut: current.fadeOut || 0,
      };
      return { ...current, playlists: [...playlists, take], activePlaylistId: take.id };
    }));
    toast.success("Saved take to Take Playlists");
  };

  const recallTakePlaylist = (track, playlistId) => {
    // Resolve the take from current state, not the potentially stale track
    // object captured when the playlist menu was rendered.
    const currentTrack = tracks.find(item => item.id === track.id);
    const take = currentTrack?.playlists?.find(item => item.id === playlistId);
    if (!take) {
      toast.error("That take is no longer available.");
      return;
    }
    setTracksWithHistory(prev => prev.map(current => {
      if (current.id !== track.id) return current;
      const currentTake = current.playlists?.find(item => item.id === playlistId);
      if (!currentTake) return current;
      return {
        ...current, activePlaylistId: currentTake.id,
        audioUrl: currentTake.audioUrl, file_url: currentTake.file_url || currentTake.audioUrl,
        waveform: currentTake.waveform || [], startTime: currentTake.startTime || 0,
        duration: currentTake.duration || 0, clipGain: currentTake.clipGain || 0,
        clipStart: currentTake.clipStart || 0,
        fullDuration: Math.max(currentTake.fullDuration || 0, (currentTake.clipStart || 0) + (currentTake.duration || 0)),
        waveformVersion: currentTake.waveformVersion,
        fadeIn: currentTake.fadeIn || 0, fadeOut: currentTake.fadeOut || 0,
      };
    }));
    toast.success(`Recalled ${take.name}`);
  };

  // Pro Tools-style Heal Split: rejoin two clips that were split from the same source.
  // Finds the "other half" (same splitFrom parent) and merges them back into one clip.
  const handleHealSplit = (track) => {
    if (!track.splitFrom) {
      toast.error("This clip wasn't split — nothing to heal.");
      return;
    }
    const lineage = tracks
      .filter(t => t.splitFrom === track.splitFrom)
      .sort((a, b) => (a.startTime || 0) - (b.startTime || 0));
    const index = lineage.findIndex(t => t.id === track.id);
    const candidates = [lineage[index - 1], lineage[index + 1]].filter(Boolean);
    const sibling = candidates.find(candidate => {
      const [left, right] = (track.startTime || 0) <= (candidate.startTime || 0) ? [track, candidate] : [candidate, track];
      const timelineContiguous = Math.abs(((left.startTime || 0) + (left.duration || 0)) - (right.startTime || 0)) < 0.002;
      const sourceContiguous = Math.abs(((left.clipStart || 0) + (left.duration || 0)) - (right.clipStart || 0)) < 0.002;
      return timelineContiguous && sourceContiguous && !!left.audioUrl && left.audioUrl === right.audioUrl;
    });
    if (!sibling) {
      toast.error("Heal requires adjacent clips from the same original source.");
      return;
    }
    const [left, right] = (track.startTime || 0) <= (sibling.startTime || 0) ? [track, sibling] : [sibling, track];
    const mergedDuration = (left.duration || 0) + (right.duration || 0);
    const remainingInLineage = lineage.filter(t => t.id !== left.id && t.id !== right.id);
    setTracksWithHistory(prev => prev
      .map(t => t.id === left.id ? { ...t, duration: mergedDuration, splitFrom: remainingInLineage.length ? track.splitFrom : undefined, clipStart: left.clipStart || 0, fullDuration: Math.max(left.fullDuration || 0, right.fullDuration || 0, (left.clipStart || 0) + mergedDuration) } : t)
      .filter(t => t.id !== right.id)
    );
    setSelectedTrackIds([left.id]);
    toast.success("Adjacent split healed.");
    sounds.nav();
  };

  // Pro Tools-style Repeat Clip: duplicate a clip N times to the right, end-to-end.
  const handleRepeatClip = (track, count) => {
    if (tracks.length + count - 1 > maxTracks) {
      toast.error(`Track limit reached (${maxTracks}). You have reached the current studio limit.`);
      return;
    }
    const clipDur = track.duration || 40;
    const clipStart = track.startTime || 0;
    let nextId = nextTrackId(tracks);
    const newClips = [];
    for (let i = 1; i <= count; i++) {
      newClips.push({
        ...track,
        id: nextId++,
        name: `${track.name} (Repeat ${i})`,
        startTime: clipStart + clipDur * i,
        splitFrom: track.id,
        armed: false,
      });
    }
    setTracksWithHistory(prev => [...prev, ...newClips]);
    toast.success(`Clip repeated ${count}×`);
    sounds.success();
  };

  // Pro Tools-style Consolidate Clips: render selected clips to new audio files
  const handleConsolidateClips = async () => {
    const selected = tracks.filter(t => selectedTrackIds.includes(t.id) && t.audioUrl);
    if (selected.length === 0) {
      toast.error("Select at least one clip with audio to consolidate.");
      return;
    }
    setIsDownloading(true);
    toast.info(`Consolidating ${selected.length} clip${selected.length > 1 ? 's' : ''}...`);
    try {
      for (const track of selected) {
        let audioCtx = null;
        try {
          const response = await fetch(track.audioUrl);
          if (!response.ok) throw new Error(`Failed to load ${track.name || "clip"}: ${response.status}`);
          const arrayBuffer = await response.arrayBuffer();
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) throw new Error("Web Audio is not supported");
          audioCtx = new AudioContextClass();
          const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

          // Apply clip start offset and duration trimming.
          const clipStart = Math.max(0, track.clipStart || 0);
          const clipDuration = track.duration || Math.max(0, audioBuffer.duration - clipStart);
          const startSample = Math.min(audioBuffer.length, Math.floor(clipStart * audioBuffer.sampleRate));
          const endSample = Math.min(
            audioBuffer.length,
            startSample + Math.floor(clipDuration * audioBuffer.sampleRate),
          );
          if (endSample <= startSample) throw new Error("Selected clip has no audio to consolidate");

          const trimmedBuffer = audioCtx.createBuffer(
            audioBuffer.numberOfChannels,
            endSample - startSample,
            audioBuffer.sampleRate,
          );
          for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
            const sourceChannel = audioBuffer.getChannelData(ch);
            const destinationChannel = trimmedBuffer.getChannelData(ch);
            destinationChannel.set(sourceChannel.subarray(startSample, endSample));
          }

          // Encode the actual trimmed buffer. The previous path decoded/truncated
          // the clip but then exported the original track again.
          const wavBlob = audioBufferToWav(trimmedBuffer);
          const url = URL.createObjectURL(wavBlob);
          try {
            const a = document.createElement('a');
            a.href = url;
            a.download = `${track.name.replace(/[^a-z0-9]/gi, '_')}_consolidated.wav`;
            document.body.appendChild(a);
            a.click();
            a.remove();
          } finally {
            URL.revokeObjectURL(url);
          }
        } finally {
          if (audioCtx && audioCtx.state !== 'closed') {
            await audioCtx.close().catch(() => {});
          }
        }
      }
      toast.success(`${selected.length} clip${selected.length > 1 ? 's' : ''} consolidated!`);
    } catch (e) {
      console.error('Consolidate failed:', e);
      toast.error("Consolidation failed.");
    } finally {
      setIsDownloading(false);
    }
  };

  // Pro Tools-style Tab to Next/Prev Clip: navigate between clip boundaries
  const tabToClip = (forward) => {
    const curr = currentTimeRef.current;
    const clipBoundaries = [];
    tracks.forEach(t => {
      if (!t.waveform || t.waveform.length === 0) return;
      const start = t.startTime || 0;
      const end = start + (t.duration || 40);
      clipBoundaries.push(start, end);
    });
    clipBoundaries.sort((a, b) => a - b);
    if (forward) {
      const next = clipBoundaries.find(b => b > curr + 0.01);
      if (next !== undefined) { updateCurrentTime(next); sounds.nav(); }
    } else {
      const prev = [...clipBoundaries].reverse().find(b => b < curr - 0.01);
      if (prev !== undefined) { updateCurrentTime(prev); sounds.nav(); }
    }
  };

  // Pro Tools-style Track Groups: link selected tracks for synchronized editing.
  const handleToggleGroup = (track) => {
    if (track.groupId) {
      // Ungroup: clear groupId on all tracks in this group
      setTracksWithHistory(prev => prev.map(t => t.groupId === track.groupId ? { ...t, groupId: undefined } : t));
      toast.success("Track ungrouped.");
    } else {
      // Group: assign a new groupId to all selected tracks (or just this one if none selected)
      const groupTargets = selectedTrackIds.length > 0 ? selectedTrackIds : [track.id];
      const newGroupId = `grp_${Date.now()}`;
      setTracksWithHistory(prev => prev.map(t => groupTargets.includes(t.id) ? { ...t, groupId: newGroupId } : t));
      toast.success(`${groupTargets.length} track${groupTargets.length > 1 ? 's' : ''} grouped.`);
    }
    sounds.click();
  };

  const splitSelectedTracks = () => {
    if (selectedTrackIds.length === 0) return;
    sounds.click();
    
    const hasRange = selectionStart !== null && selectionEnd !== null && Math.abs(selectionEnd - selectionStart) > 0.001;
    const maximumNewClips = selectedTrackIds.length * (hasRange ? 2 : 1);
    if (tracks.length + maximumNewClips > maxTracks) {
      toast.error(`Track limit reached (${maxTracks}). You have reached the current studio limit.`);
      return;
    }

    const cutPoints = hasRange ? [Math.min(selectionStart, selectionEnd), Math.max(selectionStart, selectionEnd)] : [currentTimeRef.current];
    let nextId = nextTrackId(tracks);
    let splitCount = 0;
    const newTracksList = [];

    let updatedTracks = tracks.map(t => ({ ...t }));
    const eligibleIds = new Set(selectedTrackIds);
    cutPoints.forEach(curr => {
      const additions = [];
      updatedTracks = updatedTracks.map(t => {
        if (!eligibleIds.has(t.id) || !t.waveform?.length) return t;
        const clipStart = t.startTime !== undefined ? t.startTime : 0;
        const clipDuration = t.duration !== undefined ? t.duration : 40;
        const clipEnd = clipStart + clipDuration;
        if (curr <= clipStart || curr >= clipEnd) return t;
        const splitDuration = curr - clipStart;
        const lineage = t.splitFrom || t.id;
        const right = {
          ...t,
          id: nextId++,
          name: `${t.name} (Cut)`,
          startTime: curr,
          duration: clipDuration - splitDuration,
          fullDuration: Math.max(t.fullDuration || 0, (t.clipStart || 0) + clipDuration),
          clipStart: (t.clipStart || 0) + splitDuration,
          splitFrom: lineage
        };
        additions.push(right);
        newTracksList.push(right);
        eligibleIds.add(right.id);
        splitCount++;
        return { ...t, duration: splitDuration, fullDuration: Math.max(t.fullDuration || 0, (t.clipStart || 0) + clipDuration), splitFrom: lineage };
      });
      updatedTracks = [...updatedTracks, ...additions];
    });

    if (splitCount > 0) {
      setTracksWithHistory(updatedTracks);
      if (hasRange) {
        const rangeStart = Math.min(selectionStart, selectionEnd);
        const rangeEnd = Math.max(selectionStart, selectionEnd);
        setSelectedTrackIds(updatedTracks.filter(t => eligibleIds.has(t.id) && (t.startTime || 0) >= rangeStart - 0.001 && ((t.startTime || 0) + (t.duration || 0)) <= rangeEnd + 0.001).map(t => t.id));
      } else {
        setSelectedTrackIds(newTracksList.map(t => t.id));
      }
      toast.success(hasRange ? "Selection separated at both boundaries" : `${splitCount} clip${splitCount === 1 ? '' : 's'} separated at playhead`);
    } else {
      toast.error("Playhead is not positioned over the selected clip");
    }
  };

  const addTrack = () => {
    sounds.click();
    setActivity("Adding a track ➕");
    if (tracks.length >= maxTracks) {
      toast.error(`Track limit reached (${maxTracks}). You have reached the current studio limit.`);
      return;
    }
    const newId = nextTrackId(tracks);
    setNewTrackName(`New Track ${newId}`);
    setNewTrackType('audio');
    setNewTrackCount(1);
    setCreatingTrack(true);
  };
  // Phone-first shortcut: one tap creates and arms a vocal lane, avoiding
  // the desktop's multi-field track dialog before a quick mobile take.
  const addMobileVocalTrack = () => {
    if (!canEditProject || isRecording) return;
    if (tracks.length >= maxTracks) return toast.error(`Track limit reached (${maxTracks}).`);
    const id = nextTrackId(tracks);
    const track = { ...createArmedVocalTrack(id), name: `Vocal ${id}` };
    setTracksWithHistory([...tracks, track]);
    setSelectedTrackIds([id]);
    toast.success('Vocal track armed. Press Record to capture your voice.');
  };
  const handleCreateTrackConfirm = () => {
    if (!newTrackName.trim()) return;
    const count = Math.max(1, Math.min(64, Number(newTrackCount) || 1));
    const available = Math.max(0, maxTracks - tracks.length);
    if (available < count) return toast.error(`Only ${available} more track${available === 1 ? '' : 's'} can be added to this session.`);
    const isInstrument = newTrackType === 'midi' || newTrackType === 'instrument';
    let nextId = nextTrackId(tracks);
    const createdTracks = Array.from({ length: count }, (_, index) => {
      const id = nextId++;
      return {
        id,
        name: count === 1 ? newTrackName.trim() : `${newTrackName.trim()} ${index + 1}`,
        type: newTrackType,
        color: ["bg-green-500", "bg-blue-500", "bg-purple-500", "bg-yellow-500", "bg-pink-500"][id % 5],
        volume: 75, pan: 50, muted: false, solo: false, armed: false, waveform: [], startTime: 0, duration: 0,
        ...(isInstrument ? { instrument: newTrackInstrument, midiChannel: newTrackMidiChannel, midiNotes: [] } : {}),
      };
    });
    setTracksWithHistory([...tracks, ...createdTracks]);
    setCreatingTrack(false);
    setSelectedTrackIds(createdTracks.map(track => track.id));
    toast.success(count > 1 ? `${count} tracks added` : isInstrument
      ? `${getInstrument(newTrackInstrument).name} track added — press Render to generate audio`
      : "Track added");
  };

  // Render a phrase for a Software Instrument / MIDI track using the session's
  // key and tempo, turning the instrument choice into real, mixable audio.
  const renderInstrumentTrack = async (trackId) => {
    const track = tracksRef.current.find(t => t.id === trackId);
    if (!track) return;
    const instrumentId = track.instrument || 'default';
    if (!isSynthesizable(instrumentId)) {
      toast.error("External MIDI routes to outboard gear — record its audio input instead.");
      return;
    }
    setIsProcessing('instrument');
    const toastId = toast.loading(`Rendering ${getInstrument(instrumentId).name}...`);
    try {
      const { url, waveform, duration } = await renderInstrumentPhrase({
        instrument: instrumentId,
        bpm,
        songKey,
        bars: 4,
        midiNotes: track.midiNotes || [],
      });
      setTracksWithHistory(prev => prev.map(t => {
        if (t.id !== trackId) return t;
        // Preserve old audio for split siblings and Undo/Redo history.
        return { ...t, audioUrl: url, waveform, duration, fullDuration: duration, clipStart: 0 };
      }));
      toast.success(`${getInstrument(instrumentId).name} rendered`, { id: toastId });
      sounds.success();
    } catch (e) {
      console.error('Instrument render failed', e);
      toast.error(e.message || "Couldn't render this instrument.", { id: toastId });
    } finally {
      setIsProcessing(null);
    }
  };

  // Pro Tools-style VCA Master Track: controls volume of assigned member tracks
  const addVcaTrack = () => {
    sounds.click();
    const newId = nextTrackId(tracks);
    setTracksWithHistory([...tracks, { id: newId, name: `VCA Master ${newId}`, trackType: 'vca', color: 'bg-accent', volume: 100, vcaMembers: [], muted: false, solo: false, armed: false, waveform: [], startTime: 0, duration: 0 }]);
    toast.success("VCA Master track added");
  };

  // Pro Tools-style Folder Track: collapsible container for grouping tracks
  const addFolderTrack = () => {
    sounds.click();
    const newId = nextTrackId(tracks);
    setTracksWithHistory([...tracks, { id: newId, name: `Folder ${newId}`, trackType: 'folder', color: 'bg-primary', collapsed: false, folderMembers: [], muted: false, solo: false, armed: false, waveform: [], startTime: 0, duration: 0 }]);
    toast.success("Folder track added");
  };

  const toggleFolderCollapse = (folderId) => {
    sounds.click();
    setTracksWithHistory(prev => prev.map(t => t.id === folderId ? { ...t, collapsed: !t.collapsed } : t));
  };

  const handleSeparateStems = async () => {
    if (selectedTrackIds.length === 0) {
      toast.error("Please select a track to separate");
      return;
    }
    const track = tracks.find(t => t.id === selectedTrackIds[0]);
    if (!track || !track.audioUrl) {
      toast.error("Selected track has no audio. Record or import audio first.");
      return;
    }
    if (tracks.length + 2 > maxTracks) {
      toast.error(`Track limit reached (${maxTracks}). You have reached the current studio limit.`);
      return;
    }
    setIsProcessing('separate');
    const toastId = toast.loading("Analyzing and separating audio stems...");
    
    if (track.audioUrl.includes('actions.google.com')) {
      toast.error("Demo tracks are not suitable for stem separation. Please import your own audio files.", { id: toastId });
      setIsProcessing(null);
      return;
    }

    try {
      const { vocals, instrumental } = await separateStems(track.audioUrl);
      const nextId = nextTrackId(tracks);
      setTracksWithHistory(prev => [...prev,
        { ...track, id: nextId, name: `${track.name} (Vocals/Highs)`, color: "bg-green-500", audioUrl: vocals.url, waveform: vocals.waveform, duration: vocals.duration, fullDuration: vocals.duration, clipStart: 0, splitFrom: undefined, startTime: track.startTime || 0, segments: undefined, effects: undefined },
        { ...track, id: nextId + 1, name: `${track.name} (Instrumental/Lows)`, color: "bg-green-500", audioUrl: instrumental.url, waveform: instrumental.waveform, duration: instrumental.duration, fullDuration: instrumental.duration, clipStart: 0, splitFrom: undefined, startTime: track.startTime || 0, segments: undefined, effects: undefined }
      ]);
      toast.success("Stems separated successfully!", { id: toastId });
    } catch (e) {
      console.error("Stem separation error:", e);
      toast.error(
        <div className="flex flex-col gap-1.5">
          <span className="font-semibold text-red-500">Stem Separation Failed</span>
          <span className="text-xs opacity-90">We couldn't process this track. Ensure it's a valid WAV or MP3 file and try again.</span>
          {e.message && <span className="text-[10px] bg-black/20 p-1.5 rounded font-mono mt-1 overflow-x-auto text-red-400">{e.message}</span>}
        </div>, 
        { id: toastId, duration: 8000 }
      );
    } finally {
      setIsProcessing(null);
    }
  };

  const handleGenerateMelody = async () => {
    if (tracks.length >= maxTracks) {
      toast.error(`Track limit reached (${maxTracks}). You have reached the current studio limit.`);
      return;
    }
    setIsProcessing('generate');
    toast.info("Generating melody...");
    try {
      const { url, waveform, duration } = await generateMelody({ seconds: 8, bpm: 120 });
      const newId = nextTrackId(tracks);
      const colors = ["bg-green-500"];
      setTracksWithHistory(prev => [...prev, {
        id: newId,
        name: "Generated Melody",
        color: colors[newId % colors.length],
        volume: 75, pan: 50, muted: false, solo: false, armed: false,
        waveform, startTime: 0, duration, audioUrl: url,
        locked: false, grouped: false, showAutomation: false, elasticAudio: false, fadeIn: 0, fadeOut: 0
      }]);
      toast.success("Melody generated!");
    } catch (e) {
      console.error(e);
      toast.error("Failed to generate melody.");
    } finally {
      setIsProcessing(null);
    }
  };

  const handleSave = async () => {
    // Mobile transport, Tools, exit, and desktop Save all share this path.
    // Never persist a pre-finalization snapshot that omits the take whose
    // recorder has stopped but whose WAV decoding is still in progress.
    if (isRecording || microphoneStartupRef.current.pending || recordingFinalizeInFlightRef.current || mobileTakeFinalizing) {
      toast.warning('Finish recording and wait for the take to appear before saving your Studio session.');
      return false;
    }
    if (studioDeviceExportInFlightRef.current) {
      toast.error("Finish the Studio device backup before saving.");
      return false;
    }
    if (studioRestoreInFlightRef.current) {
      toast.error("Finish restoring the Studio backup before saving.");
      return false;
    }
    if (studioSaveInFlightRef.current) {
      toast.error("Studio is already saving. Finish the current save before trying again.");
      return false;
    }
    if (roomId && !canEditProject) {
      toast.error("This Jam Room invite is view-only. Your changes cannot be saved to the shared project.");
      return false;
    }

    const saveRevision = { tracks, projectName, bpm, songKey, timeSignature, masterFx, roomId, userId: user?.id };
    const saveSessionEpoch = historyEpochRef.current;
    studioSaveInFlightRef.current = true;
    setStudioCloudSaving(true);
    const toastId = toast.loading("Saving Studio project...");
    const saveOwnerId = user?.id;
    const hasAudio = tracks.some(track => track?.audioUrl || track?.file_url || (Array.isArray(track?.playlists) && track.playlists.some(take => take?.audioUrl || take?.file_url)));
    const recordSaveEvent = (event, reason) => {
      if (!saveOwnerId || !hasAudio) return;
      try { trackProductEvent(event, { user_id: saveOwnerId, source: "studio", ...(reason ? { reason } : {}) }); } catch {}
    };
    let saveStage = "track_validation";
    recordSaveEvent("studio_audio_save_attempted");
    try {
      // The completed upload is reconciled by IDs, so reject ambiguous
      // identities before uploading any media or creating a project.
      const trackIds = new Set();
      for (const track of tracks) {
        if (!track || (typeof track.id !== "string" && typeof track.id !== "number") || !String(track.id).trim()) {
          throw new Error("Cannot save: a Studio track has no valid ID.");
        }
        const trackId = String(track.id);
        if (trackIds.has(trackId)) throw new Error("Cannot save: duplicate Studio track IDs.");
        trackIds.add(trackId);
        const takeIds = new Set();
        for (const take of (Array.isArray(track.playlists) ? track.playlists : [])) {
          if (!take || (typeof take.id !== "string" && typeof take.id !== "number") || !String(take.id).trim()) {
            throw new Error("Cannot save: a take playlist has no valid ID.");
          }
          const takeId = String(take.id);
          if (takeIds.has(takeId)) throw new Error("Cannot save: duplicate take playlist IDs.");
          takeIds.add(takeId);
        }
      }
      saveStage = "audio_upload";
      const portableTracks = [];
      // Take playlists can reference old performances independently of the
      // active waveform. Upload every transient source before persisting.
      const uploadedAudioUrls = new Map();
      const persistAudioUrl = async (source, label) => {
        if (typeof source !== "string" || !source.startsWith("blob:")) return source || "";
        if (uploadedAudioUrls.has(source)) return uploadedAudioUrls.get(source);
        const response = await fetch(source);
        if (!response.ok) throw new Error(`Could not read audio for ${label}.`);
        const blob = await response.blob();
        const extension = studioAudioExtension({
          mimeType: blob.type,
          filename: label,
          sourceUrl: source,
        });
        if (!extension) throw new Error(`${label}: unsupported audio format. Export to WAV or MP3 before saving.`);
        const safeName = label.replace(/[^a-z0-9_-]+/gi, "_");
        const file = new File([blob], `${safeName}.${extension}`, {
          type: studioAudioMimeForExtension(extension),
        });
        const validation = validateUpload(file, { accept: "audio" });
        if (!validation.ok) throw new Error(`${label}: ${validation.error}`);
        const uploaded = await secureUploadFile({ file });
        const uploadedUrl = uploaded?.file_url;
        if (typeof uploadedUrl !== "string" ||
            !/^https:\/\//i.test(uploadedUrl)) {
          throw new Error(`${label}: audio upload did not return a valid secure file URL.`);
        }
        uploadedAudioUrls.set(source, uploadedUrl);
        return uploadedUrl;
      };
      for (const track of tracks) {
        const audioUrl = await persistAudioUrl(track.audioUrl || track.file_url || "", track.name || "track");
        const playlists = Array.isArray(track.playlists) ? track.playlists : [];
        const savedPlaylists = [];
        for (const take of playlists) {
          if (!take || typeof take !== "object" || Array.isArray(take)) {
            throw new Error("Invalid take playlist metadata.");
          }
          const takeUrl = await persistAudioUrl(take.audioUrl || take.file_url || "", take.name || track.name || "take");
          savedPlaylists.push({ ...take, audioUrl: takeUrl, file_url: takeUrl });
        }
        portableTracks.push({
          ...portableTrackState(track, audioUrl),
          playlists: savedPlaylists,
        });
      }

      saveStage = "project_create";
      const studioState = {
        version: 1,
        saved_at: new Date().toISOString(),
        tracks: portableTracks,
        masterVolume,
        timeSignature,
      };

      // Confirm the project write before replacing the local recovery snapshot.
      // LocalStorage is best-effort: it must not prevent a valid cloud save.
      let localPersistenceFailed = false;
      let targetProjectId = roomId;
      let createdNewProject = false;
      const pendingProject = pendingStudioProjectRef.current;
      if (!targetProjectId && pendingProject?.owner === user?.id && pendingProject?.epoch === saveSessionEpoch) {
        targetProjectId = pendingProject.id;
        createdNewProject = true;
      }
      if (!targetProjectId) {
        if (!user?.id) throw new Error("Sign in to save this Studio session to your session library.");
        const requestedTitle = projectName.trim() || "Untitled Project";
        const created = await base44.functions.invoke("createProject", {
          title: requestedTitle,
          description: "Studio session",
        });
        if (created?.data?.error) throw new Error(created.data.error);
        const project = created?.data?.project;
        if (
          created?.data?.success !== true ||
          created?.data?.action !== "create_project" ||
          created?.data?.userId !== user.id ||
          created?.data?.projectId !== project?.id ||
          project?.owner_id !== user.id ||
          project?.title !== requestedTitle
        ) throw new Error("Studio session project was not created.");
        targetProjectId = project.id;
        createdNewProject = true;
        pendingStudioProjectRef.current = { id: project.id, owner: user.id, epoch: saveSessionEpoch };
      }

      saveStage = "project_write";
      if (targetProjectId) {
        const saved = await base44.functions.invoke("mutateProject", {
          projectId: targetProjectId,
          data: {
            title: projectName.trim() || "Untitled Project",
            bpm,
            key: songKey,
            master_fx: masterFx || {},
            studio_state: studioState,
          },
        });
        if (saved?.data?.error) throw new Error(saved.data.error);
        const expectedUpdatedFields = ["bpm", "key", "master_fx", "studio_state", "title"];
        if (
          saved?.data?.success !== true ||
          saved?.data?.action !== "update_project" ||
          saved?.data?.userId !== user?.id ||
          saved?.data?.projectId !== targetProjectId ||
          saved?.data?.project?.id !== targetProjectId ||
          !Array.isArray(saved?.data?.updatedFields) ||
          !expectedUpdatedFields.every((field) => saved.data.updatedFields.includes(field))
        ) throw new Error("Project save was not confirmed.");
      }

      saveStage = "save_confirmation";
      // This save persists the snapshot captured when the user clicked Save.
      // If they kept editing during the upload, never overwrite a newer local
      // recovery with that older snapshot (including deleting it for a
      // zero-track save). Let the regular durable-only autosave handle edits.
      const editsDuringSave = tracksRef.current !== tracks;
      const settingsChangedDuringSave = hasStudioSaveRevisionChanged(saveRevision, studioSaveRevisionRef.current);
      const saveBecameStale = editsDuringSave || settingsChangedDuringSave;
      try {
        // Existing cloud rooms must never update another draft's local slot.
        if (autosaveStorageKey && !roomId && !saveBecameStale) {
          // A successfully created cloud project is no longer an unsaved
          // standalone draft. Leave the draft recovery alone if newer edits
          // appeared during the save, so they are not discarded.
          if (createdNewProject || portableTracks.length === 0) {
            localStorage.removeItem(autosaveStorageKey);
            setHasAutosave(false);
          } else {
            localStorage.setItem(autosaveStorageKey, JSON.stringify(portableTracks));
            setHasAutosave(true);
          }
        }
        if (masterFxStorageKey) {
          localStorage.setItem(masterFxStorageKey, JSON.stringify(masterFx || {}));
        }
      } catch (storageError) {
        console.error("Studio local persistence failed", storageError);
        localPersistenceFailed = true;
      }

      if (createdNewProject && targetProjectId) {
        pendingStudioProjectRef.current = null;
        newlyCreatedProjectHandoffRef.current = targetProjectId;
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set("room", targetProjectId);
        nextParams.delete("invite");
        setSearchParams(nextParams, { replace: true });
        setCanEditProject(true);
        setJamRoomActive(false);
      }

      // Uploads are asynchronous: tracks and takes may be edited or reordered
      // while the request is in flight. Match by identity and only replace URLs
      // if the original audio source is still present; preserve newer edits.
      const savedTracksById = new Map(portableTracks.map((track) => [String(track.id), track]));
      const originalTracksById = new Map(tracks.map((track) => [String(track.id), track]));
      setTracks((prev) => prev.map((track) => {
        const id = String(track.id);
        const saved = savedTracksById.get(id);
        const original = originalTracksById.get(id);
        if (!saved || !original) return track;
        const sourceUnchanged = (track.audioUrl || track.file_url || "") ===
          (original.audioUrl || original.file_url || "");
        const originalTakes = Array.isArray(original.playlists) ? original.playlists : [];
        const savedTakes = Array.isArray(saved.playlists) ? saved.playlists : [];
        const savedTakesById = new Map(savedTakes.map((take) => [String(take.id), take]));
        const originalTakesById = new Map(originalTakes.map((take) => [String(take.id), take]));
        const currentTakes = Array.isArray(track.playlists) ? track.playlists : [];
        const playlists = currentTakes.map((take) => {
          const takeId = String(take.id);
          const originalTake = originalTakesById.get(takeId);
          const savedTake = savedTakesById.get(takeId);
          if (!originalTake || !savedTake ||
              (take.audioUrl || take.file_url || "") !== (originalTake.audioUrl || originalTake.file_url || "")) {
            return take;
          }
          return { ...take, audioUrl: savedTake.audioUrl, file_url: savedTake.file_url };
        });
        return {
          ...track,
          ...(sourceUnchanged ? { audioUrl: saved.audioUrl, file_url: saved.file_url } : {}),
          playlists,
        };
      }));

      lastSavedStudioProjectRef.current = targetProjectId;
      if (saveBecameStale) {
        // The prior snapshot was committed, but its PC link must not be
        // advertised as containing edits made during the upload. This also
        // prevents Exit Studio from navigating away with unsaved changes.
        recordSaveEvent("studio_audio_save_incomplete", "newer_edits");
        toast.warning('Saved the earlier Studio snapshot. Newer edits are not yet saved to My Sessions; save again before leaving or continuing on PC.', { id: toastId, duration: 9000 });
        return false;
      }
      recordSaveEvent("studio_audio_session_saved");
      toast.success(
        localPersistenceFailed
          ? "Studio project saved to My Sessions. Local autosave is unavailable on this device."
          : createdNewProject
            ? "Studio session saved to My Sessions!"
            : "Project saved successfully!",
        { id: toastId },
      );
      return true;
    } catch (e) {
      recordSaveEvent("studio_audio_save_failed", saveStage);
      console.error("Studio save failed", e);
      const reason = typeof e?.message === "string" && e.message.trim()
        ? e.message.trim().slice(0, 240)
        : "Please try again or export a device backup.";
      toast.error(`Could not save Studio project: ${reason}`, { id: toastId, duration: 9000 });
      return false;
    } finally {
      studioSaveInFlightRef.current = false;
      setStudioCloudSaving(false);
    }
  };

  const saveMobileForDesktop = async () => {
    if (mobileHandoffSaving) return;
    if (isRecording || microphoneStartupRef.current.pending || recordingFinalizeInFlightRef.current) {
      toast.warning('Finish the recording and let it save before moving the session to your PC.');
      return;
    }
    if (!user?.id) return toast.error('Sign in to save a session for your PC.');
    setMobileHandoffSaving(true);
    setMobileDesktopHandoffUrl(null);
    try {
      const saved = await handleSave();
      if (!saved) return;
      const savedId = lastSavedStudioProjectRef.current;
      if (!savedId) throw new Error('The cloud save did not provide a project link.');
      const link = studioDesktopHandoffUrl(savedId);
      setMobileDesktopHandoffUrl(link);
      const copied = await copyToClipboard(link);
      if (copied) toast.success('PC Studio link copied. Sign in with this same NaliChat account on your computer.');
      else toast.info('Project saved to My Sessions. Your PC link is shown below.');
    } catch (error) {
      toast.error(error?.message || 'Unable to prepare the PC handoff.');
    } finally {
      setMobileHandoffSaving(false);
    }
  };

  const restoreMobileTake = async (record) => {
    if (isRecording || recordingFinalizeInFlightRef.current || studioSaveInFlightRef.current ||
        studioRestoreInFlightRef.current || microphoneStartupRef.current.pending) {
      throw new Error('Finish recording and saving before restoring a device backup.');
    }
    if (!canEditProject && roomId) throw new Error('This shared project is read-only.');
    if (!record?.audio || !record.audio.size) throw new Error('Recovery audio is missing.');
    if (tracksRef.current.length >= maxTracks) throw new Error('Track limit reached. Make room before restoring.');
    const audioUrl = URL.createObjectURL(record.audio);
    const restoreEpoch = historyEpochRef.current;
    studioRestoreInFlightRef.current = true;
    try {
      const duration = await readStudioRecoveryDuration(audioUrl, record.duration);
      if (!studioMountedRef.current || historyEpochRef.current !== restoreEpoch ||
          microphoneStartupRef.current.pending || recordingFinalizeInFlightRef.current ||
          mediaRecorderRef.current?.state === 'recording') {
        throw new Error('Studio changed while the backup was opening. Restore it again in the current session.');
      }
      if (tracksRef.current.length >= maxTracks) throw new Error('Track limit reached. Make room before restoring.');
      const id = nextTrackId(tracksRef.current);
      const track = {
        id, name: `${record.name || 'Mobile Vocal'} (Recovered)`,
        type: 'audio', color: 'bg-purple-500', volume:75, pan:50,
        muted:false, solo:false, armed:false, waveform:[],
        startTime:record.startTime || 0, duration,
        fullDuration:duration, clipStart:0,
        audioUrl, file_url:audioUrl, recordedFromMicrophone:true,
      };
      // Never replace a cloud track; the recovered take is appended.
      setTracksWithHistory(prev => [...prev,track]);
      setSelectedTrackIds([id]);
      setShowWelcome(false);
      setMobileStudioTab('record');
    } catch (error) {
      URL.revokeObjectURL(audioUrl);
      throw error;
    } finally {
      studioRestoreInFlightRef.current = false;
    }
  };

  const prepareMobileRetake = (track) => {
    if (!canEditProject || isRecording || mobileTakeFinalizing || recordingFinalizeInFlightRef.current) return;
    if (!track) return;
    const target = tracksRef.current.find(t => String(t.id) === String(track.id));
    if (!target || ['midi','instrument'].includes(target.type) || ['folder','vca'].includes(target.trackType)) return;
    if (tracksRef.current.length + studioNewRecordingLaneCount(tracksRef.current.map(t=>({ ...t,armed:String(t.id)===String(target.id) }))) > maxTracks) {
      toast.warning('No room for another take. Save your current session and free a track first.');
      return;
    }
    setTracks(prev => prev.map(t=>({ ...t,armed:String(t.id)===String(target.id) })));
    setSelectedTrackIds([target.id]);
    setMobileStudioTab('record');
    toast.info('Original audio preserved. Press Record to capture another take.');
  };

  const pitchCorrectionRef = useRef(false);
  const [isTuningVocal, setIsTuningVocal] = useState(false);

  const handleTuneVocal = async () => {
    const take = selectedPluginTrack;
    if (!take?.audioUrl || pitchCorrectionRef.current || isPlaying || isRecording) return;
    const epoch = historyEpochRef.current;
    pitchCorrectionRef.current = true;
    setIsTuningVocal(true);
    try {
      const tuned = await renderTunedVocal(take, songKey);
      if (epoch !== historyEpochRef.current) return;
      if (!tuned) {
        toast.info("No clear notes needed correction. Try an isolated lead vocal.");
        return;
      }
      const latest = tracksRef.current;
      if (!latest.some(track => track === take) || latest.length >= maxTracks) {
        toast.error("The clip changed or the track limit was reached. Try again.");
        return;
      }
      const id = nextTrackId(latest);
      const audioUrl = URL.createObjectURL(tuned.blob);
      setTracksWithHistory(prev => [...prev, {
        id, name: `${take.name} (Tuned)`, color: "bg-violet-500",
        volume: 75, pan: 50, muted: false, solo: false, armed: false,
        startTime: take.startTime ?? 0, clipStart: 0, fullDuration: tuned.duration,
        duration: tuned.duration, waveform: tuned.waveform, audioUrl,
      }]);
      setSelectedTrackIds([id]);
      setFxTarget(id);
      toast.success("Tuned take added. Solo it to audition the result.");
    } catch (error) {
      if (epoch === historyEpochRef.current) toast.error(error.message || "Could not tune the vocal.");
    } finally {
      pitchCorrectionRef.current = false;
      setIsTuningVocal(false);
    }
  };

  const [voiceMatch, setVoiceMatch] = useState(null);
  const openVoiceMatch = () => {
    if (!user?.id) {
      toast.info("Sign in to use VoxShift Voice Match.");
      return;
    }
    setVoiceMatch({ owner: user.id, take: selectedPluginTrack, epoch: historyEpochRef.current });
  };

  const openGenerativeReconstruction = () => {
    if (!user?.id) return toast.info('Sign in to reconstruct a vocal.');
    if (isRecording) return toast.info('Stop recording before reconstructing a vocal.');
    const take = selectReconstructionTrack(tracks, selectedTrackIds);
    if (!take) return toast.error('Choose a clip with audio in Studio first. AI Reconstruction works even if the track has a generic name.');
    setVoiceMatch({ owner: user.id, take, epoch: historyEpochRef.current, initialMode: 'nali-voice' });
  };

  const addVoiceMatchTrack = (result) => {
    if (voiceMatch?.owner !== user?.id || voiceMatch?.epoch !== historyEpochRef.current) {
      toast.error("The Studio session changed. Open Voice Match again.");
      return false;
    }
    if (isRecording || tracksRef.current.length >= maxTracks) {
      toast.error("Stop recording or free a track slot before adding the vocal.");
      return false;
    }
    const id = nextTrackId(tracksRef.current);
    const audioUrl = URL.createObjectURL(result.blob);
    setTracksWithHistory(prev => [...prev, {
      id, name: result.name, color: "bg-violet-500",
      volume: 75, pan: 50, muted: false, solo: false, armed: false,
      startTime: result.startTime ?? 0, clipStart: 0, fullDuration: result.duration,
      duration: result.duration, waveform: result.waveform, audioUrl,
    }]);
    setSelectedTrackIds([id]);
    setFxTarget(id);
    toast.success("Voice Match added to a new track.");
    return true;
  };

  const handleImportClick = () => {
    setShowImportDialog(true);
  };

  const decodeWaveform = async (file) => {
    let audioCtx;
    try {
      const arrayBuffer = await file.arrayBuffer();
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      if (!Number.isFinite(audioBuffer.duration) || audioBuffer.duration <= 0) throw new Error("Invalid audio duration");
      return { waveform: studioRecordedWaveform(audioBuffer, WAVEFORM_POINTS), duration: audioBuffer.duration };
    } catch (err) {
      console.error("Failed to decode audio file", err);
      return null;
    } finally {
      if (audioCtx && audioCtx.state !== 'closed') await audioCtx.close().catch(() => {});
    }
  };

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) {
      const validFiles = files.filter((file) => {
        const validation = validateUpload(file, { accept: "audio" });
        if (!validation.ok) toast.error(`${file.name}: ${validation.error}`);
        return validation.ok;
      });
      const available = Math.max(0, maxTracks - tracks.length);
      const filesToImport = validFiles.slice(0, available);
      if (!filesToImport.length) {
        if (available === 0) toast.error(`Track limit reached (${maxTracks}). You have reached the current studio limit.`);
        e.target.value = null;
        return;
      }
      if (validFiles.length > available) toast.error(`Only the first ${available} selected files can fit in this session.`);
      toast.info(`Importing ${filesToImport.length} track${filesToImport.length === 1 ? '' : 's'}...`);
      let nextId = nextTrackId(tracks);
      const imported = [];
      for (const file of filesToImport) {
        const decoded = await decodeWaveform(file);
        if (!decoded) {
          toast.error(`${file.name}: Audio could not be decoded. Try converting it to WAV or another supported format.`);
          continue;
        }
        const { waveform, duration } = decoded;
        const fileUrl = URL.createObjectURL(file);
        imported.push({
          id: nextId++, name: file.name, color: "bg-green-500", volume: 75, pan: 50,
          muted: false, solo: false, armed: false, waveform, startTime: 0,
          duration, audioUrl: fileUrl, locked: false, grouped: false,
          showAutomation: false, elasticAudio: false, fadeIn: 0, fadeOut: 0
        });
        trackProductEvent("studio_audio_import", { file_type: file.type || "unknown", duration_seconds: Math.round(duration) });
      }
      if (!imported.length) {
        e.target.value = null;
        return;
      }
      setTracksWithHistory([...tracks, ...imported]);
      setSelectedTrackIds(imported.map(track => track.id));
      toast.success(`Imported ${imported.length} track${imported.length === 1 ? '' : 's'}`);
      const file = filesToImport.find(candidate => candidate.name === imported[0].name) || filesToImport[0];
      try {
        const key = `nali_activation_first_upload:${user?.id || "unknown"}`;
        if (localStorage.getItem(key) !== "1") {
          localStorage.setItem(key, "1");
          trackProductEvent("first_upload", {
            user_id: user?.id || "",
            source: "studio_import",
            file_type: file.type || "unknown",
          });
          markActivationComplete(user?.id, "first_upload", {
            file_type: file.type || "unknown",
          });
        }
      } catch {}
      e.target.value = null;
    }
  };

  // An explicit Open in Studio click from a voice message carries only its ID.
  // The recording is fetched through the same membership/entitlement check as
  // message downloads; merely receiving a voice note never trains models.
  useEffect(() => {
    if (!voiceMessageId || !user?.id || roomId || projectLoading) return;
    const key = `${user.id}:${voiceMessageId}`;
    if (voiceMessageImportRef.current === key) return;
    voiceMessageImportRef.current = key;
    let cancelled = false;
    (async () => {
      try {
        const file = await fetchAuthorizedStudioVoiceMessage(voiceMessageId, user.id, {
          invoke: (name, payload) => base44.functions.invoke(name, payload),
        });
        if (cancelled) return;
        await handleFileChange({ target: { files: [file], value: null } });
        if (!cancelled) setShowWelcome(false);
      } catch (error) {
        if (!cancelled) toast.error(error?.message || 'Could not bring this voice message into Studio.');
      } finally {
        if (!cancelled) setSearchParams(previous => {
          const next = new URLSearchParams(previous);
          next.delete('voiceMessage');
          return next;
        }, { replace: true });
      }
    })();
    return () => {
      cancelled = true;
      // A cancelled navigation or development StrictMode remount must not
      // permanently block a legitimate retry of this authorized import.
      if (voiceMessageImportRef.current === key) voiceMessageImportRef.current = null;
    };
  }, [voiceMessageId, user?.id, roomId, projectLoading]);

  // Export a portable archive: never save ephemeral blob: URLs in device backups.
  const handleSaveSessionToDevice = async () => {
    if (studioSaveInFlightRef.current || studioRestoreInFlightRef.current || studioDeviceExportInFlightRef.current) {
      toast.error("Finish the current Studio save, backup, or restore first.");
      return;
    }
    if (isPlaying || isRecording || microphoneStartupRef.current.pending || recordingFinalizeInFlightRef.current) {
      toast.error("Finish recording, take finalization, and playback before backing up the session.");
      return;
    }
    studioDeviceExportInFlightRef.current = true;
    let toastId;
    try {
      // Capture track and project metadata before any asynchronous audio fetch.
      // Keep this inside try/finally so even snapshot failures release the lock.
      const exportTracks = tracks.map(track => {
        if (track?.playlists != null && !Array.isArray(track.playlists)) {
          throw new Error("Cannot back up: invalid take playlist metadata.");
        }
        return {
          ...track,
          playlists: Array.isArray(track?.playlists) ? track.playlists.map(take => ({ ...take })) : [],
        };
      });
      const exportMetadata = {
        title: projectName.trim() || "Untitled Project", bpm, key: songKey,
        timeSignature, masterVolume, masterFx: { ...(masterFx || {}) },
        audioSettings: { ...(audioSettings || {}) },
      };
      toastId = toast.loading("Packaging Studio session and audio...");
      const zip = new JSZip();
      const portableTracks = [];
      if (exportTracks.length > MAX_TRACKS) {
        throw new Error("Too many tracks for a restorable Studio backup.");
      }
      const totalMediaCount = exportTracks.reduce(
        (count, track) => count + 1 + (Array.isArray(track.playlists) ? track.playlists.length : 0), 0
      );
      if (totalMediaCount > 10000) throw new Error("Too many tracks and takes for a portable backup.");
      // Match the cloud-save ID requirements before producing a backup.
      // Otherwise this ZIP could restore but be impossible to save to My Sessions.
      const backupTrackIds = new Set();
      for (const track of exportTracks) {
        if (!track || (typeof track.id !== "string" && typeof track.id !== "number") || !String(track.id).trim()) {
          throw new Error("Cannot back up: a Studio track has no valid ID.");
        }
        const trackId = String(track.id);
        if (backupTrackIds.has(trackId)) throw new Error("Cannot back up: duplicate Studio track IDs.");
        backupTrackIds.add(trackId);
        const takeIds = new Set();
        for (const take of (Array.isArray(track.playlists) ? track.playlists : [])) {
          if (!take || (typeof take.id !== "string" && typeof take.id !== "number") || !String(take.id).trim()) {
            throw new Error("Cannot back up: a take playlist has no valid ID.");
          }
          const takeId = String(take.id);
          if (takeIds.has(takeId)) throw new Error("Cannot back up: duplicate take playlist IDs.");
          takeIds.add(takeId);
        }
      }
      let totalAudioBytes = 0;
      const addAudioToArchive = async (source, pathPrefix, label) => {
        if (!source) return "";
        const response = await fetch(source);
        if (!response.ok) throw new Error(`Could not read audio for ${label}.`);
        const audio = await response.blob();
        if (!audio.size) throw new Error(`Audio is empty for ${label}.`);
        totalAudioBytes += audio.size;
        if (audio.size > 512 * 1024 * 1024 || totalAudioBytes > 1024 * 1024 * 1024) {
          throw new Error("Session audio exceeds the portable backup size limit.");
        }
        const extension = studioAudioExtension({
          mimeType: audio.type,
          filename: label,
          sourceUrl: source,
        });
        if (!extension) throw new Error(`Unsupported audio format for ${label}. Export a WAV or MP3 first.`);
        const mediaPath = `${pathPrefix}.${extension}`;
        zip.file(mediaPath, audio);
        return mediaPath;
      };
      for (const [index, track] of exportTracks.entries()) {
        const source = track.audioUrl || track.file_url || "";
        const savedAudioPath = await addAudioToArchive(source, `audio/track_${index + 1}`, track.name || `Track ${index + 1}`);
        const playlists = Array.isArray(track.playlists) ? track.playlists : [];
        const savedPlaylists = [];
        for (const [takeIndex, take] of playlists.entries()) {
          if (!take || typeof take !== "object") throw new Error("Invalid take playlist metadata.");
          const takeSource = take.audioUrl || take.file_url || "";
          const takePath = await addAudioToArchive(
            takeSource,
            `audio/track_${index + 1}_take_${takeIndex + 1}`,
            take.name || `Track ${index + 1} take ${takeIndex + 1}`
          );
          savedPlaylists.push({ ...take, audioUrl: takePath, file_url: takePath });
        }
        portableTracks.push({
          ...portableTrackState(track, savedAudioPath),
          playlists: savedPlaylists,
        });
      }
      const payload = {
        format: "nalichat-studio-session",
        version: 2,
        saved_at: new Date().toISOString(),
        project: {
          ...exportMetadata,
          tracks: portableTracks,
        },
      };
      const manifestText = JSON.stringify(payload, null, 2);
      const manifestBytes = new TextEncoder().encode(manifestText).byteLength;
      if (manifestBytes > 2 * 1024 * 1024) {
        throw new Error("Studio session metadata exceeds the 2 MB restore limit.");
      }
      if (totalAudioBytes + manifestBytes > 1024 * 1024 * 1024) {
        throw new Error("Session backup exceeds the 1 GB expanded-size restore limit.");
      }
      zip.file("session.json", manifestText);
      const archive = await zip.generateAsync({ type: "blob" });
      if (!archive.size) throw new Error("Session archive is empty.");
      if (archive.size > 1024 * 1024 * 1024) {
        throw new Error("Studio session ZIP exceeds the 1 GB restore limit.");
      }
      const url = URL.createObjectURL(archive);
      let link;
      let downloadTriggered = false;
      try {
        link = document.createElement("a");
        const safeName = exportMetadata.title.replace(/[^a-z0-9_-]+/gi, "_");
        link.href = url;
        link.download = `${safeName}.nalistudio.zip`;
        document.body.appendChild(link);
        link.click();
        downloadTriggered = true;
      } finally {
        link?.remove();
        // Give browsers time to begin a successful download, but immediately
        // dispose of the object URL if triggering the download failed.
        if (downloadTriggered) setTimeout(() => URL.revokeObjectURL(url), 60_000);
        else URL.revokeObjectURL(url);
      }
      toast.success("Portable Studio session and audio packaged.", { id: toastId });
    } catch (error) {
      console.error("Device session save failed", error);
      toast.error(error.message || "Could not save this Studio session to your device.", { id: toastId });
    } finally {
      studioDeviceExportInFlightRef.current = false;
    }
  };

  const sessionImportRef = useRef(null);
  const handleSessionImport = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (studioSaveInFlightRef.current || studioRestoreInFlightRef.current || studioDeviceExportInFlightRef.current) {
      toast.error("Finish the current Studio save or restore before importing another backup.");
      return;
    }
    if (file.name.toLowerCase().endsWith(".nalistudio.json")) {
      toast.error("This older session file contains links rather than bundled audio. Importing it could lose recorded tracks. Open the original project in Studio and create a new ZIP backup instead.");
      return;
    }
    if (roomId) {
      toast.error("Leave the shared Jam Room before restoring a device session.");
      return;
    }
    if (isRecording || isPlaying || microphoneStartupRef.current.pending || recordingFinalizeInFlightRef.current) {
      toast.error("Finish recording, take finalization, and playback before restoring a Studio backup.");
      return;
    }
    if (tracks.length > 0 && !window.confirm("Restoring a backup will replace the tracks currently open in Studio. Save your current session first. Continue?")) {
      return;
    }
    if (file.size > 1024 * 1024 * 1024) {
      toast.error("Session backup is too large to restore in the browser.");
      return;
    }
    studioRestoreInFlightRef.current = true;
    let toastId;
    try {
      toastId = toast.loading("Restoring Studio session...");
      const archive = await JSZip.loadAsync(file);
      // JSZip also lists directory entries such as "audio/" in archive.files.
      // Count actual files only so a full 999-track backup remains restorable.
      const archiveEntries = Object.values(archive.files).filter((entry) => !entry.dir);
      if (archiveEntries.length > 10001) {
        throw new Error("Session archive contains too many files.");
      }
      // JSZip 3.10 exposes the declared expanded size on loaded compressed
      // entries. Never interpret missing metadata as a harmless zero-byte file.
      const expandedSize = (entry) => {
        const size = entry?._data?.uncompressedSize;
        if (!Number.isSafeInteger(size) || size < 0) {
          throw new Error("Studio ZIP contains invalid or unknown expanded file sizes.");
        }
        return size;
      };
      // Protect against ZIP bombs before expanding the manifest or any media.
      const totalUncompressedBytes = archiveEntries.reduce(
        (sum, entry) => sum + expandedSize(entry), 0
      );
      if (!Number.isSafeInteger(totalUncompressedBytes) || totalUncompressedBytes > 1024 * 1024 * 1024) {
        throw new Error("Uncompressed session contents exceed the 1 GB safety limit.");
      }
      const manifest = archive.file("session.json");
      if (!manifest) throw new Error("This archive has no Studio session manifest.");
      if (expandedSize(manifest) > 2 * 1024 * 1024) {
        throw new Error("Studio session manifest is too large.");
      }
      const payload = JSON.parse(await manifest.async("string"));
      if (payload?.format !== "nalichat-studio-session" || payload.version !== 2 ||
          !payload.project || !Array.isArray(payload.project.tracks) ||
          payload.project.tracks.length > MAX_TRACKS) {
        throw new Error("Unsupported or invalid Studio session archive.");
      }
      // A malformed playlist must never be silently dropped during restore.
      // Reject it before allocating temporary object URLs.
      for (const track of payload.project.tracks) {
        if (track?.playlists != null && !Array.isArray(track.playlists)) {
          throw new Error("Session has invalid take playlist metadata.");
        }
      }
      const savedTakeCount = payload.project.tracks.reduce(
        (count, track) => count + (Array.isArray(track?.playlists) ? track.playlists.length : 0), 0
      );
      if (savedTakeCount > 10000 - payload.project.tracks.length) {
        throw new Error("Session has too many take playlists to restore safely.");
      }
      if (archiveEntries.length > payload.project.tracks.length + savedTakeCount + 1) {
        throw new Error("Session archive contains unexpected files.");
      }
      const restoredTracks = [];
      const temporaryUrls = [];
      const restoredIds = new Set();
      const restoredAudioPaths = new Set();
      const restoreAudioUrl = async (audioPath, expectedPrefix) => {
        if (!audioPath) return "";
        const safePath = /^audio[/]track_[0-9]+(?:_take_[0-9]+)?[.](wav|mp3|webm|ogg|m4a|aac|flac|aiff)$/.test(audioPath);
        const expectedPath = audioPath.startsWith(`${expectedPrefix}.`) &&
          studioAudioMimeForExtension(audioPath.slice(expectedPrefix.length + 1));
        if (!safePath || !expectedPath) {
          throw new Error("Session contains an invalid audio reference.");
        }
        if (restoredAudioPaths.has(audioPath)) throw new Error("Session contains duplicate audio references.");
        restoredAudioPaths.add(audioPath);
        const entry = archive.file(audioPath);
        if (!entry) throw new Error(`Session audio file missing: ${audioPath}`);
        if (expandedSize(entry) > 512 * 1024 * 1024) {
          throw new Error(`Session audio exceeds the per-track size limit: ${audioPath}`);
        }
        const bytes = await entry.async("uint8array");
        if (bytes.byteLength > 512 * 1024 * 1024) {
          throw new Error(`Session audio exceeds the per-track size limit: ${audioPath}`);
        }
        const ext = audioPath.split(".").pop();
        const mime = studioAudioMimeForExtension(ext);
        if (!mime) throw new Error(`Unsupported audio format in session: ${audioPath}`);
        const audio = new Blob([bytes], { type: mime });
        if (!audio.size) throw new Error(`Session audio file is empty: ${audioPath}`);
        const objectUrl = URL.createObjectURL(audio);
        temporaryUrls.push(objectUrl);
        return objectUrl;
      };
      try {
      for (const [trackIndex, track] of payload.project.tracks.entries()) {
        if (!track || typeof track !== "object" || Array.isArray(track)) {
          throw new Error("Session has invalid track metadata.");
        }
        if ((typeof track.id !== "string" && typeof track.id !== "number") || !String(track.id).trim()) {
          throw new Error("Session contains a track with an invalid ID.");
        }
        const trackId = String(track.id);
        if (restoredIds.has(trackId)) throw new Error("Session contains duplicate track IDs.");
        restoredIds.add(trackId);
        if (track.audioUrl && track.file_url && track.audioUrl !== track.file_url) {
          throw new Error("Session contains conflicting track audio references.");
        }
        const audioPath = track.audioUrl || track.file_url || "";
        const audioUrl = await restoreAudioUrl(audioPath, `audio/track_${trackIndex + 1}`);
        const savedPlaylists = Array.isArray(track.playlists) ? track.playlists : [];
        const restoredPlaylists = [];
        const restoredTakeIds = new Set();
        for (const [takeIndex, take] of savedPlaylists.entries()) {
          if (!take || typeof take !== "object" || Array.isArray(take)) {
            throw new Error("Session has invalid take playlist metadata.");
          }
          if ((typeof take.id !== "string" && typeof take.id !== "number") || !String(take.id).trim()) {
            throw new Error("Session contains a take with an invalid ID.");
          }
          const takeId = String(take.id);
          if (restoredTakeIds.has(takeId)) throw new Error("Session contains duplicate take IDs.");
          restoredTakeIds.add(takeId);
          if (take.audioUrl && take.file_url && take.audioUrl !== take.file_url) {
            throw new Error("Session contains conflicting take audio references.");
          }
          const takeAudioPath = take.audioUrl || take.file_url || "";
          const takeUrl = await restoreAudioUrl(
            takeAudioPath, `audio/track_${trackIndex + 1}_take_${takeIndex + 1}`
          );
          restoredPlaylists.push({ ...take, audioUrl: takeUrl, file_url: takeUrl });
        }
        restoredTracks.push({ ...track, audioUrl, file_url: audioUrl, playlists: restoredPlaylists });
      }
      // The manifest must account for every archived media file. Do not accept
      // attachments that are unrelated to an active track or alternate take.
      if (archiveEntries.some((entry) => entry.name !== "session.json" && !restoredAudioPaths.has(entry.name))) {
        throw new Error("Session archive includes unreferenced media files.");
      }
      } catch (restoreError) {
        temporaryUrls.forEach((url) => URL.revokeObjectURL(url));
        throw restoreError;
      }
      // A restored backup replaces the current session. Do not let Undo
      // resurrect tracks from the previous session or redo into its edits.
      if (spectralEnabled) resetSpectralTransport();
    historyEpochRef.current += 1;
      historyRef.current = [restoredTracks];
      historyIndexRef.current = 0;
      setHistoryIndex(0);
      setSelectedTrackIds([]);
      setFxTarget(null);
      setTracks(restoredTracks);
      setProjectName(payload.project.title || "Restored Project");
      if (Number.isFinite(Number(payload.project.bpm))) setBpm(Number(payload.project.bpm));
      if (typeof payload.project.key === "string") setSongKey(payload.project.key);
      if (payload.project.timeSignature) setTimeSignature(payload.project.timeSignature);
      if (Number.isFinite(Number(payload.project.masterVolume))) setMasterVolume(Number(payload.project.masterVolume));
      if (payload.project.masterFx && typeof payload.project.masterFx === "object") setMasterFx(payload.project.masterFx);
      if (payload.project.audioSettings && typeof payload.project.audioSettings === "object") setAudioSettings(payload.project.audioSettings);
      setShowWelcome(false);
      toast.success(`Restored ${restoredTracks.length} Studio tracks. Save to My Sessions or keep your ZIP backup before leaving.`, { id: toastId, duration: 9000 });
    } catch (error) {
      console.error("Device session import failed", error);
      toast.error(error.message || "Could not restore Studio session.", { id: toastId });
    } finally {
      studioRestoreInFlightRef.current = false;
    }
  };

  const [isDownloading, setIsDownloading] = useState(false);
  const stemExportInFlightRef = useRef(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState('wav');

  // Render each audible track and package the stems in one browser download.
  // Multiple programmatic downloads can be blocked by mobile/desktop browsers.
  const handleExportStems = async () => {
    if (stemExportInFlightRef.current) return;
    const audioLanes = groupStudioClipLanes(
      tracks.filter(t => (t.audioUrl || t.file_url) && !t.muted),
    );
    if (audioLanes.length === 0) {
      toast.error("No audio tracks to export as stems.");
      return;
    }
    stemExportInFlightRef.current = true;
    setIsDownloading(true);
    const stemToast = toast.loading(`Exporting 0 of ${audioLanes.length} stems...`);
    try {
      const zip = new JSZip();
      const usedNames = new Set();
      for (const [index, lane] of audioLanes.entries()) {
        // One stem per visible lane, mixing every split region in that lane.
        const track = lane.primary;
        const blob = await renderMixToWav(lane.clips.map(clip => ({
          ...clip, audioUrl: clip.audioUrl || clip.file_url,
        })), {spectralPitch:spectralEnabled});
        if (!(blob instanceof Blob) || blob.size === 0) {
          throw new Error(`Could not render stem: ${track.name || index + 1}`);
        }
        const stemName = (track.name || `track_${index + 1}`)
          .replace(/[^a-z0-9_-]+/gi, "_").replace(/^_+|_+$/g, "") || `track_${index + 1}`;
        let filename = `${stemName}_stem.wav`;
        let suffix = 2;
        while (usedNames.has(filename.toLowerCase())) {
          filename = `${stemName}_stem_${suffix++}.wav`;
        }
        usedNames.add(filename.toLowerCase());
        zip.file(filename, blob);
        toast.loading(`Exporting ${index + 1} of ${audioLanes.length} stems...`, { id: stemToast });
      }
      if (Object.keys(zip.files).length !== audioLanes.length) {
        throw new Error("Stem archive is missing one or more tracks.");
      }
      const archive = await zip.generateAsync({ type: "blob" });
      if (!archive.size) throw new Error("Stem archive is empty.");
      const url = URL.createObjectURL(archive);
      const a = document.createElement("a");
      a.href = url;
      a.download = "NaliStudio_stems.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Keep the URL alive while the browser's download manager accepts it.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      sounds.success();
      toast.success(`${audioLanes.length} stems packaged into one ZIP download.`, { id: stemToast });
    } catch (e) {
      console.error("Stem export failed", e);
      toast.error("Failed to export all stems. No complete archive was created.", { id: stemToast });
    } finally {
      stemExportInFlightRef.current = false;
      setIsDownloading(false);
    }
  };


  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    let frame = null;
    const update = () => {
      frame = null;
      const header = workspace.querySelector('.nali-studio-track-headers')?.getBoundingClientRect().width || 0;
      const left = workspace.scrollLeft;
      const width = workspace.clientWidth - header;
      const top = workspace.scrollTop, height = workspace.clientHeight;
      setRulerViewport(previous => previous?.left === left && previous?.width === width &&
        previous?.top === top && previous?.height === height ? previous : {left,width,top,height});
    };
    const schedule = () => { if (frame === null) frame = requestAnimationFrame(update); };
    update();
    workspace.addEventListener('scroll', schedule, {passive:true});
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    observer?.observe(workspace);
    window.addEventListener('resize', schedule);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      observer?.disconnect();
      workspace.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [projectLoading, projectLoadError, mobileStudioTab, isMobile]);
  const timelineWidth = timelineSeconds * 20 * zoom;
  const rulerBeatsPerBar = parseInt(timeSignature.split('/')[0]) || 4;
  const rulerBeatCount = Math.ceil(timelineSeconds * bpm / 60) + 1;
  const rulerStride = rulerBeatCount > 2000
    ? Math.ceil(rulerBeatCount / (2000 * rulerBeatsPerBar)) * rulerBeatsPerBar
    : (zoom > 1.5 ? 1 : rulerBeatsPerBar);
  if (roomId && projectLoading) return (
    <div className="flex h-screen h-[100dvh] items-center justify-center bg-background text-foreground">
      <div className="text-center" aria-live="polite">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
        <p className="mt-3 text-sm text-muted-foreground">Loading Studio project…</p>
      </div>
    </div>
  );

  if (roomId && projectLoadError) return (
    <div className="flex h-screen h-[100dvh] items-center justify-center bg-background px-6 text-foreground">
      <div className="max-w-sm text-center" role="alert">
        <h2 className="font-heading text-xl font-bold">Studio project unavailable</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          We couldn't load this shared project, so the app won't open a blank session in its place.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" onClick={() => setProjectLoadRetryKey((key) => key + 1)}>
            Retry
          </Button>
          <Button variant="ghost" onClick={() => navigate("/")}>
            Leave Studio
          </Button>
        </div>
      </div>
    </div>
  );

  if (showWelcome) return (
    <>
      <StudioWelcome hasAutosave={hasAutosave} handleStartBlank={handleStartBlank} handleLoadAutosave={handleLoadAutosave} handleLoadDemo={handleLoadDemo} handleSessionImport={handleSessionImport} navigate={navigate}
        recoveryPanel={isMobile && user?.id ? <MobileStudioRecoveries ownerId={user.id} scope={studioRecoveryScope(roomId)} onRestore={restoreMobileTake} disabled={isRecording || mobileTakeFinalizing || mobileHandoffSaving || !canEditProject} /> : null} />
      <StudioVideoHelp />
    </>
  );

  return (
    <div className={cn("flex flex-col h-screen h-[100dvh] bg-background text-foreground overflow-hidden relative",isMobile&&"studio-mobile-workspace studio-mobile-premium",isLandscapePhone&&"studio-mobile-landscape")}>
      <StudioVideoHelp />
      {/* Ambient stage glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        <div className="absolute -top-40 left-1/4 w-[36rem] h-[36rem] rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute -bottom-40 right-1/4 w-[32rem] h-[32rem] rounded-full bg-accent/10 blur-3xl" />
      </div>

      <StudioStatusBanners
        isViewOnly={Boolean(roomId) && !projectLoading && !canEditProject}
        showUpgradeBanner={!subscriptionLoading && !hasPaidAccess}
        onUpgradeClick={() => {
          trackProductEvent("upgrade_click", { source: "studio_upgrade", upgrade_feature: "studio.creator_workflow" });
          navigate('/pricing?source=studio_upgrade&feature=studio.creator_workflow');
        }}
      />

      {/* Top Toolbar */}
      <div className="studio-mobile-topbar min-h-[4rem] py-2 mx-2 sm:mx-3 mt-2 sm:mt-3 rounded-2xl border border-foreground/10 bg-foreground/[0.04] backdrop-blur-xl shadow-[0_8px_32px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_0_rgba(255,255,255,0.06)] flex flex-wrap items-center justify-between gap-2 pl-2 sm:pl-4 pr-2 shrink-0 relative z-10">
        <div className="flex items-center gap-4 shrink-0">
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={async () => { if (await handleSave()) navigate('/'); }} className="h-8 w-8 text-muted-foreground hover:text-foreground">
                  <ChevronLeft className="w-5 h-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">Exit Studio</TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <div className="font-heading font-black text-base sm:text-xl tracking-tight flex items-center gap-2">
            <Mic className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
            <span className="text-gradient-animate hidden xs:inline sm:inline">NaliStudio</span>
          </div>
          <div className="hidden sm:flex items-center gap-2 px-3 border-l border-border/50 text-sm group">
            <input type="text" value={projectName} onChange={(e) => setProjectName(e.target.value)} onFocus={(e) => e.target.select()} className="bg-transparent border-none focus:outline-none focus:ring-0 text-foreground font-medium w-48 truncate placeholder:text-muted-foreground group-hover:bg-secondary/50 rounded px-1 transition-colors" placeholder="Project Name..." />
            <Edit2 className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </div>

        {/* Transport Controls */}
        <div className="hidden md:flex items-center gap-1 sm:gap-2 bg-background/50 p-1 sm:p-1.5 rounded-xl border border-border/50 shadow-inner shrink-0" style={isMobile ? {display:"none"} : undefined}>
          <TooltipProvider delayDuration={200}>
            <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" title="Return to Zero (Home)" aria-label="Return to Zero (Home)" aria-keyshortcuts="Home" onClick={(e) => { updateCurrentTime(0); e.currentTarget.blur(); }} className="hidden sm:flex w-10 h-10 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"><Rewind className="w-5 h-5" /></Button></TooltipTrigger><TooltipContent side="bottom" className="text-xs flex items-center gap-1">Return to Zero <kbd className="bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">Home</kbd></TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" title="Stop" aria-label="Stop" onClick={(e) => { stop(); e.currentTarget.blur(); }} className="w-10 h-10 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"><Square className="w-5 h-5" /></Button></TooltipTrigger><TooltipContent side="bottom" className="text-xs flex items-center gap-1">Stop <kbd className="bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">Numpad 0</kbd></TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" title="Play/Pause (Space)" aria-label="Play/Pause (Space)" aria-keyshortcuts="Space" aria-pressed={isPlaying} disabled={mobileTakeFinalizing} onClick={(e) => { togglePlay(); e.currentTarget.blur(); }} className={cn("w-12 h-12 rounded-lg transition-all", isPlaying ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-secondary")}>{isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-1 fill-current" />}</Button></TooltipTrigger><TooltipContent side="bottom" className="text-xs flex items-center gap-1">{isPlaying ? "Pause" : "Play"} <kbd className="bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">Space</kbd></TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" title="Record (R)" aria-label="Record (R)" aria-keyshortcuts="R" onClick={toggleRecord} className={cn("w-12 h-12 rounded-lg transition-all relative overflow-hidden", isRecording ? "bg-red-500/20 text-red-500 hover:bg-red-500/30 hover:text-red-400" : "text-muted-foreground hover:text-red-400 hover:bg-red-500/10")}>{isRecording && <span className="absolute inset-0 bg-red-500/20 animate-ping rounded-lg" />}<Circle className={cn("w-5 h-5", isRecording ? "fill-current" : "fill-current")} /></Button></TooltipTrigger><TooltipContent side="bottom" className="text-xs flex items-center gap-1">Record <kbd className="bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">R</kbd></TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" title="Toggle Loop Region" aria-label="Loop" onClick={(e) => { setLoopActive(!loopActive); e.currentTarget.blur(); }} className={cn("w-10 h-10 rounded-lg transition-all", loopActive ? "bg-blue-500/20 text-blue-500" : "text-muted-foreground hover:text-foreground hover:bg-secondary")}><RefreshCw className="w-5 h-5" /></Button></TooltipTrigger><TooltipContent side="bottom" className="text-xs flex items-center gap-1">Toggle Loop <kbd className="bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">Ctrl+L</kbd></TooltipContent></Tooltip>
            {selectionStart !== null && selectionEnd !== null && (
              <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" title="Capture Selection as Loop" aria-label="Capture to Loop" onClick={(e) => { setLoopActive(true); e.currentTarget.blur(); }} className="w-10 h-10 rounded-lg text-blue-400 hover:text-blue-300 hover:bg-blue-500/10"><Crosshair className="w-5 h-5" /></Button></TooltipTrigger><TooltipContent side="bottom" className="text-xs">Capture Selection → Loop</TooltipContent></Tooltip>
            )}
            <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" title="Fast-forward" aria-label="Fast-forward" onClick={(e) => { updateCurrentTime(Math.min(100, currentTimeRef.current + 5)); e.currentTarget.blur(); }} className="hidden sm:flex w-10 h-10 rounded-lg text-muted-foreground hover:text-foreground"><FastForward className="w-5 h-5" /></Button></TooltipTrigger><TooltipContent side="bottom" className="text-xs flex items-center gap-1">Fast-forward <kbd className="bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">→</kbd></TooltipContent></Tooltip>
           </TooltipProvider>
           <Metronome isPlaying={isPlaying} bpm={bpm} timeSignature={timeSignature} enabled={metronomeEnabled} onToggle={setMetronomeEnabled} />
           </div>

           {/* Pro Tools-style Pre-roll / Post-roll */}
           <div className="hidden md:block" style={isMobile ? {display:"none"} : undefined}><PreRollPostRoll preRoll={preRoll} setPreRoll={setPreRoll} postRoll={postRoll} setPostRoll={setPostRoll} /></div>

        {/* Right Tools - Hardware & Export */}
        <div className="hidden md:flex flex-wrap items-center justify-end gap-2 min-w-0" style={isMobile ? {display:"none"} : undefined}>
          {/* Live Collaborators */}
          <LivePresenceBar peers={livePeers} />

          {/* Jam Room */}
          <div className="hidden lg:flex items-center gap-1 mr-2 border-r border-border/50 pr-3">
             <Button variant={jamRoomActive ? "default" : "ghost"} size="sm" onClick={() => setJamRoomActive(!jamRoomActive)} className={cn("gap-2 rounded-xl transition-colors", jamRoomActive ? "bg-primary hover:bg-primary/90 text-primary-foreground border-transparent" : "text-muted-foreground hover:text-foreground hover:bg-secondary")}>
               <Users className="w-4 h-4" />
               {jamRoomActive ? "Jam Room Active" : "Start Jam Room"}
             </Button>
             {jamRoomActive && (
               <TooltipProvider delayDuration={200}>
                 <Tooltip>
                   <TooltipTrigger asChild>
                     <Button variant="ghost" size="icon" title={jamVideoActive ? "Turn Video Off" : "Turn Video On"} onClick={() => setJamVideoActive(!jamVideoActive)} className="w-8 h-8 rounded-lg hover:bg-secondary">
                       {jamVideoActive ? <Video className="w-4 h-4 text-primary" /> : <VideoOff className="w-4 h-4 text-muted-foreground" />}
                     </Button>
                   </TooltipTrigger>
                   <TooltipContent side="bottom" className="text-xs">{jamVideoActive ? "Turn Video Off" : "Turn Video On"}</TooltipContent>
                 </Tooltip>
               </TooltipProvider>
             )}
          </div>

          {/* Quality, Shortcuts & Hardware Config */}
          <div className="hidden lg:flex items-center gap-1 mr-2 border-r border-border/50 pr-3">
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors">
                  <Activity className="w-4 h-4" /> Quality
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-[280px] bg-card border-border">
                <div className="px-2 py-1.5 text-[10px] uppercase font-bold text-muted-foreground">Audio Quality Settings</div>
                {[
                  { sr: "44.1 kHz", bd: "16-bit", desc: "Standard CD Quality (Low CPU)" },
                  { sr: "44.1 kHz", bd: "24-bit", desc: "Studio Standard (Moderate CPU)" },
                  { sr: "48 kHz", bd: "24-bit", desc: "Video Standard (Moderate CPU)" },
                  { sr: "88.2 kHz", bd: "24-bit", desc: "High Res (High CPU)" },
                  { sr: "96 kHz", bd: "24-bit", desc: "High Res / Video (High CPU)" },
                  { sr: "96 kHz", bd: "32-bit float", desc: "Float High Res (Very High CPU/Storage)" },
                  { sr: "192 kHz", bd: "32-bit float", desc: "Audiophile (Extreme CPU/Storage)" }
                ].map((s, i) => {
                  const isActive = audioSettings.sampleRate === s.sr && audioSettings.bitDepth === s.bd;
                  return (
                    <DropdownMenuItem key={i} onClick={() => setAudioSettings({ ...audioSettings, sampleRate: s.sr, bitDepth: s.bd })} className={cn("cursor-pointer flex-col items-start gap-1 py-1.5", isActive && "bg-primary/10 focus:bg-primary/20")}>
                      <div className="flex items-center justify-between w-full text-xs">
                        <span className={cn(isActive ? "font-bold text-primary" : "font-medium")}>{s.sr} / {s.bd}</span>
                        {isActive && <Check className="w-3 h-3 text-primary" />}
                      </div>
                      <span className="text-[10px] text-muted-foreground">{s.desc}</span>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="ghost" size="sm" onClick={() => setShowShortcutsDialog(true)} className={cn("gap-2 rounded-lg transition-colors", showShortcutsDialog ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>
              <Keyboard className="w-4 h-4" /> Shortcuts
            </Button>
            <Button variant="ghost" size="sm" title="Hardware Preferences" onClick={() => { stop(); setShowPreferencesDialog(true); }} className="gap-2 rounded-lg hover:bg-secondary transition-colors text-muted-foreground">
              <Settings2 className="w-4 h-4" /> Hardware
            </Button>
          </div>

          {/* Pro Tools-style Big Counter toggle */}
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={() => setShowBigCounter(!showBigCounter)} className={cn("w-8 h-8 rounded-lg", showBigCounter ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-secondary")} title="Big Counter (Ctrl+=)">
                  <Maximize2 className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">Big Counter <kbd className="bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">Ctrl+=</kbd></TooltipContent>
            </Tooltip>
          </TooltipProvider>
          {/* Pro Tools-style transport counter with switchable time formats */}
          <TransportCounter currentTimeRef={currentTimeRef} isRecording={isRecording} bpm={bpm} sampleRate={audioSettings.sampleRate} />
          {/* Sample rate / bit depth badge — Pro Tools shows this prominently in the transport */}
          <div className="hidden md:flex flex-col items-center justify-center px-2 py-1 rounded-lg bg-black/30 border border-border/50 shrink-0" title="Audio Quality">
            <span className="text-[9px] font-mono font-bold text-muted-foreground">{audioSettings.sampleRate}</span>
            <span className="text-[8px] text-muted-foreground/70">{audioSettings.bitDepth}</span>
          </div>


          <div className="flex flex-wrap items-center justify-end gap-2 pl-2 min-w-0">
            <Button id="milestones-btn" onClick={() => setShowMilestones(true)} variant="outline" size="sm" className="gap-2 rounded-xl border-border/50 hover:bg-secondary transition-colors">
              <ListTodo className="w-4 h-4" /> Milestones
            </Button>
            <NaliLatencyControl disabled={isRecording || recordingFinalizeInFlightRef.current} />
            {spectralEnabled && <Button type="button" variant={monitorRequested?'default':'outline'} size="sm" aria-pressed={monitorRequested} disabled={!monitorRequested && (isRecording || microphoneStartupRef.current.pending)} onClick={toggleSpectralMonitor} title="Headphones only. Monitor the first armed audio track’s pitch without changing the recording." className="gap-2 rounded-xl"><Volume2 className="w-4 h-4"/> Headphone Monitor {monitorRequested?'ON':'OFF'}</Button>}
            <Button type="button" onClick={toggleAutoPolishVocals} aria-pressed={autoPolishVocals} aria-label="Auto Polish all vocal tracks" title="Automatically polish all vocal tracks during playback and export, including new vocals" variant={autoPolishVocals ? 'default' : 'outline'} size="sm" className={cn('gap-2 rounded-xl', autoPolishVocals ? 'bg-primary text-primary-foreground' : 'border-primary/50')}>
              <Wand2 className="w-4 h-4" /> Auto Polish {autoPolishVocals ? 'ON' : 'OFF'}
            </Button>
            <Button type="button" onClick={togglePrivateVoiceTraining} aria-pressed={trainMyVoice} aria-label="Train my private NaliVoice from future microphone takes" title="Opt in to train your private NaliVoice model saved under your account on NaliChat; OFF by default" variant={trainMyVoice ? 'default' : 'outline'} size="sm" className="gap-2 rounded-xl border-violet-500/50">
              <Mic className="w-4 h-4" /> Voice Learning {trainMyVoice ? 'ON' : 'OFF'}
            </Button>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="sm" aria-label="Voice learning privacy settings" title="Voice learning privacy" className="rounded-xl text-muted-foreground"><Settings2 className="w-4 h-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <div className="px-2 py-1.5 text-xs text-muted-foreground">Voice learning is private and optional. Recordings stay on your device; your learned model syncs with your account.</div>
                <DropdownMenuItem onSelect={() => { void erasePrivateVoiceModel(); }} className="text-destructive cursor-pointer">Delete my trained voice model</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button type="button" variant="outline" size="sm" className="gap-2 rounded-xl border-violet-500/50 text-violet-400 hover:bg-violet-500/10" onClick={openGenerativeReconstruction} title="Open NaliVoice's automatic local neural restoration prototype (experimental; not yet generative singing)" aria-label="Generative AI Vocal Reconstruction">
              <AudioLines className="w-4 h-4" /> AI Reconstruct <span className="text-[10px]">Beta</span>
            </Button>
            <Button onClick={() => setShowQuickMemo(true)} variant="outline" size="sm" className="gap-2 rounded-xl border-primary/50 text-primary hover:bg-primary/10 transition-colors">
               <Mic className="w-4 h-4" /> Quick Memo
            </Button>
            <Button variant="outline" className="gap-2 rounded-xl border-border/50" onClick={handleImportClick}>
              <Upload className="w-4 h-4" /> Upload Files
            </Button>
            <Button variant="outline" className="gap-2 rounded-xl border-primary/30 bg-primary/5 text-primary hover:bg-primary/10" onClick={() => navigate('/files')}>
              <FolderOpen className="w-4 h-4" /> File Hub
            </Button>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="gap-2 rounded-xl border-border/50">
                  <Save className="w-4 h-4" /> Save
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={handleSave} className="cursor-pointer py-2">
                  <Save className="w-4 h-4 mr-2" /> Save to My Sessions
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleSaveSessionToDevice} className="cursor-pointer py-2">
                  <Download className="w-4 h-4 mr-2" /> Save Session to Device
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => sessionImportRef.current?.click()} className="cursor-pointer py-2">
                  <FolderOpen className="w-4 h-4 mr-2" /> Restore Device Session (.zip)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" className="gap-2 rounded-xl border-border/50" onClick={() => {
              const selected = tracks.find(t => selectedTrackIds.includes(t.id));
              if (!selected || !['midi','instrument'].includes(selected.type)) return toast.error('Select a MIDI or Software Instrument track first');
              setPianoRollTrackId(selected.id);
            }}>
              <Keyboard className="w-4 h-4" /> Piano Roll
            </Button>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild><Button className="gap-2 rounded-xl bg-gradient-to-r from-primary to-accent hover:opacity-90 glow-primary"><Download className="w-4 h-4" /> Export</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={() => { setExportFormat('wav'); setExportDialogOpen(true); }} className="cursor-pointer py-2"><Download className="w-4 h-4 mr-2" /> Download Mix (WAV)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => { setExportFormat('mp3'); setExportDialogOpen(true); }} className="cursor-pointer py-2"><Download className="w-4 h-4 mr-2" /> Download Mix (MP3)</DropdownMenuItem>
                <DropdownMenuItem disabled={isDownloading} onClick={() => handleExportStems()} className="cursor-pointer py-2"><Layers className="w-4 h-4 mr-2" /> {isDownloading ? "Exporting stems..." : "Export Stems (Each Track)"}</DropdownMenuItem>
                <DropdownMenuItem onClick={handleConsolidateClips} className="cursor-pointer py-2"><Layers className="w-4 h-4 mr-2" /> Consolidate Clips <kbd className="ml-auto bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">Ctrl+K</kbd></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { if (selectedTrackIds.length > 0) setShowAudioSuite(true); else toast.error("Select a track first"); }} className="cursor-pointer py-2"><Wand2 className="w-4 h-4 mr-2" /> AudioSuite (Offline FX) <kbd className="ml-auto bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">Ctrl+U</kbd></DropdownMenuItem>
                <DropdownMenuItem onClick={() => { if (selectedTrackIds.length > 0) setShowFadePresets(true); else toast.error("Select clips first"); }} className="cursor-pointer py-2"><SlidersHorizontal className="w-4 h-4 mr-2" /> Fade Presets <kbd className="ml-auto bg-secondary px-1 py-0.5 rounded text-[9px] text-muted-foreground">Ctrl+Shift+F</kbd></DropdownMenuItem>
                <DropdownMenuItem onClick={() => {
                  if (!canEditProject) return toast.error("Viewer access cannot publish this shared project.");
                  setBounceRedirect('explore');
                  setBounceOpen(true);
                }} className="cursor-pointer py-2"><Download className="w-4 h-4 mr-2" /> Export & Publish</DropdownMenuItem>
                <DropdownMenuItem onClick={() => {
                  if (!canEditProject) return toast.error("Viewer access cannot publish this shared project.");
                  setBounceRedirect('cover-art');
                  setBounceOpen(true);
                }} className="cursor-pointer py-2"><ImageIcon className="w-4 h-4 mr-2" /> Export to Cover Creator</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <BounceDialog
              open={bounceOpen}
              onOpenChange={setBounceOpen}
              projectTitle={projectName}
              project={{ id: roomId, genre: "", bpm }}
              canPublish={canEditProject}
              tracks={tracks}
              redirectAfter={bounceRedirect}
              mixOptions={{ masterVolume, masterFx, spectralPitch:spectralEnabled }}
            />
            <div className="border-l border-border/50 h-6 mx-1"></div>
            <button
              onClick={() => window.dispatchEvent(new Event('open-ai-assistant'))}
              title="NALI.ai Assistant"
              className="h-11 w-11 shrink-0 rounded-xl flex items-center justify-center text-primary-foreground bg-gradient-to-r from-primary to-accent hover:opacity-90 shadow-lg shadow-primary/20 transition-all active:scale-95"
            >
              <AudioLines className="w-4 h-4 animate-pulse" />
            </button>
          </div>
        </div>
      </div>

      {isLowEnd && <StudioPerformanceNotice />}

      {/* Inputs stay mounted outside hidden desktop toolbars for iOS file picking. */}
      <input type="file" ref={fileInputRef} className="sr-only" tabIndex={-1} multiple accept="audio/*,.wav,.wave,.mp3,.mid,.midi,.flac,.ogg,.m4a,.aac,.wma,.aiff,.aif" onChange={handleFileChange} aria-label="Import Studio audio" />
      <input type="file" ref={sessionImportRef} className="sr-only" tabIndex={-1} accept=".zip,.nalistudio.zip" onChange={handleSessionImport} aria-label="Restore Studio session backup" />
      {/* Desktop precision editing remains available on PC. */}
      <div className="hidden md:block" style={isMobile ? {display:"none"} : undefined}>
      <StudioToolbar2
        addTrack={addTrack} addVcaTrack={addVcaTrack} addFolderTrack={addFolderTrack} selectedTrackIds={selectedTrackIds} tracks={tracks}
        handleSeparateStems={handleSeparateStems} isProcessing={isProcessing} handleGenerateMelody={handleGenerateMelody}
        undo={undo} redo={redo} historyIndex={historyIndex} historyLength={historyRef.current.length}
        bpm={bpm} setBpm={setBpm} bpmInput={bpmInput} setBpmInput={setBpmInput} timeSignature={timeSignature} setTimeSignature={setTimeSignature}
        songKey={songKey} setSongKey={setSongKey}
        editMode={editMode} setEditMode={setEditMode} activeTool={activeTool} setActiveTool={setActiveTool}
        toggleTrackProperty={toggleTrackProperty} splitSelectedTracks={splitSelectedTracks} duplicateSelectedTracks={duplicateSelectedTracks}
        deleteSelectedTracks={deleteSelectedTracks} zoom={zoom} setZoom={setZoom} maxTimelineZoom={maxTimelineZoom}
        gridSize={gridSize} setGridSize={setGridSize}
      />
      </div>
      {/* setEditingTrack prop removed — Wave Editor was merged into this inline timeline */}

      {/* Markers Bar — Pro Tools-style memory locations */}
      <div className={cn("hidden md:block", mobileStudioTab === "timeline" && "max-md:block")} style={isMobile ? {display:mobileStudioTab==="timeline"?"block":"none"} : undefined}>
      <MarkersBar
        projectId={roomId || 'local_studio'}
        currentTime={() => currentTimeRef.current}
        onSeek={updateCurrentTime}
        zoom={zoom}
      />
      </div>

      {/* Honest mobile capture status: temporary takes are not cloud saves. */}
      <div className={cn("studio-mobile-status md:hidden mx-2 mt-2 shrink-0 rounded-xl border border-foreground/10 bg-studio-raised px-3 py-2",isRecording&&"studio-mobile-active-status")} style={{display:isMobile?"block":"none"}} role="status" aria-live="polite">
        {(() => {
          const status = getMobileStudioRecordingStatus({
            recording: isRecording, micPending: microphoneStartupRef.current.pending,
            finalizing: mobileTakeFinalizing, saving: mobileHandoffSaving,
            tracks, visible: mobilePageVisible,
          });
          return <><div className="flex items-center gap-2 text-sm font-semibold">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", status.level === "recording" ? "bg-red-500 animate-pulse" : status.level === "warning" ? "bg-amber-400" : status.level === "working" ? "bg-blue-400" : "bg-emerald-400")}/>
            {status.label}
          </div>{isRecording && <span className="studio-landscape-live text-[11px] tabular-nums text-foreground">
            {Math.floor(mobileCaptureProgress.elapsedSeconds/60).toString().padStart(2,"0")}:{Math.floor(mobileCaptureProgress.elapsedSeconds%60).toString().padStart(2,"0")}
            {mobileMicLevel ? ` · Peak ${mobileMicLevel.peakDb} dBFS` : ""}
          </span>}<p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{status.detail}</p></>;
        })()}
      </div>
      {isRecording && isMobile && (() => {
        const progress = studioCaptureHealth(mobileCaptureProgress);
        return <div className="studio-mobile-recording-extended studio-mobile-capture-progress mx-2 mt-1 shrink-0 rounded-xl border border-foreground/10 bg-studio-raised px-3 py-2 text-xs" aria-live="polite" aria-label="Mobile recording progress">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold tabular-nums">Recording {progress.elapsedLabel}</span>
            <span className="text-muted-foreground tabular-nums">{progress.checkpointLabel ? `Protected through ${progress.checkpointLabel}` : 'No checkpoint yet'}</span>
          </div>
          <p className={cn('mt-1 leading-4', progress.memoryWarning || mobileCaptureProgress.checkpointError ? 'text-amber-300' : 'text-muted-foreground')}>
            {progress.detail}
          </p>
          {progress.memoryPercent !== null && <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-foreground/10" role="progressbar" aria-label="Local recording memory use" aria-valuenow={progress.memoryPercent} aria-valuemin={0} aria-valuemax={100}>
            <div className={cn('h-full rounded-full',progress.memoryWarning?'bg-amber-400':'bg-primary')} style={{width:`${progress.memoryPercent}%`}} />
          </div>}
        </div>;
      })()}
      {isRecording && isMobile && mobileMicLevel && (() => {
        const guidance = mobileMicLevelMessage(mobileMicLevel);
        return <div className="studio-mobile-recording-extended studio-mobile-meter-panel mx-2 mt-1 shrink-0 rounded-xl border border-foreground/10 bg-studio-raised px-3 py-2" aria-label="Live microphone input meter">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
            <span>Live microphone input</span>
            <span className="tabular-nums text-muted-foreground">Peak {mobileMicLevel.peakDb} dBFS</span>
          </div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-black/50" role="meter" aria-label="Microphone input level" aria-valuenow={mobileMicLevel.level} aria-valuemin={0} aria-valuemax={100}>
            <div className={cn('h-full rounded-full transition-[width] duration-150',guidance.severity==='danger'?'bg-red-500':guidance.severity==='warning'?'bg-amber-400':'bg-emerald-500')}
              style={{width:`${mobileMicLevel.level}%`}}/>
          </div>
          <p className={cn('mt-1 text-xs font-semibold',guidance.severity==='danger'?'text-red-300':guidance.severity==='warning'?'text-amber-300':'text-emerald-300')}>
            {guidance.title}
          </p>
          <p className="text-[11px] leading-4 text-muted-foreground">{guidance.help} The meter does not change or process your recording.</p>
        </div>;
      })()}
      {isMobile && isRecording && <section className="studio-mobile-recording-extended studio-mobile-coach-panel mx-2 mt-1 shrink-0 rounded-xl border border-foreground/10 bg-studio-raised px-3 py-2" aria-label="Mobile vocal recording assistant">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold">Vocal recording assistant</h3>
          <button type="button" aria-pressed={mobileCoachEnabled} onClick={()=>setMobileCoachEnabled(value=>!value)}
            className="min-h-11 rounded-lg border border-white/20 px-3 text-xs">{mobileCoachEnabled?'Hide tips':'Show tips'}</button>
        </div>
        {mobileCoachEnabled && mobileCoachGuidance && <div className="mt-1 space-y-1">
          <p className={cn('text-xs font-semibold',mobileCoachGuidance.severity==='danger'?'text-red-300':mobileCoachGuidance.severity==='warning'?'text-amber-300':'text-emerald-300')}>{mobileCoachGuidance.title}</p>
          <p className="text-[11px] leading-4 text-muted-foreground">{mobileCoachGuidance.help}</p>
          <p className="text-[10px] text-muted-foreground">Advisory only · microphone distance and actual noise sources cannot be measured here.</p>
        </div>}
      </section>}
      {/* Mobile recording-first workspace: full desktop projects, simpler touch controls. */}
      <div className="studio-mobile-tabs md:hidden mx-2 mt-2 flex shrink-0 gap-1 rounded-2xl border border-foreground/10 bg-white/[0.05] p-1" style={{display:isMobile?"flex":"none"}} role="tablist" aria-label="Mobile Studio views">
        {[["record", "Record"], ["timeline", "Timeline"], ["tools", "Tools"]].map(([tab, label]) => (
          <button key={tab} type="button" role="tab" aria-selected={mobileStudioTab === tab}
            onClick={() => setMobileStudioTab(tab)}
            className={cn("min-h-11 flex-1 rounded-xl text-sm font-semibold transition-colors", mobileStudioTab === tab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary")}>{label}</button>
        ))}
      </div>
      <div className={cn("studio-mobile-record-view md:hidden min-h-0 flex-1 overflow-y-auto overscroll-contain mx-2 mt-2 rounded-2xl border border-foreground/10 bg-studio-surface", mobileStudioTab !== "record" && "hidden",isLandscapePhone&&mobileStudioTab==="record"&&"studio-mobile-record-grid",isMobile&&mobileStudioTab==="record"&&"studio-mobile-record-active")} style={{display:isMobile&&mobileStudioTab==="record"?"block":"none"}}>
        <div className="studio-mobile-record-heading sticky top-0 z-10 border-b border-foreground/10 bg-studio-overlay/95 px-4 py-3 backdrop-blur">
          <p className="studio-mobile-heading-title text-sm font-bold"><span className="studio-mobile-heading-light" aria-hidden="true"/>THE VOCAL ROOM <span className="studio-mobile-heading-label">MOBILE STUDIO</span></p>
          <p className="studio-mobile-heading-subtitle text-[11px] text-muted-foreground">Capture the moment. Shape the sound. Finish anywhere.</p>
        </div>
        <div className="studio-mobile-side-pane p-3 pb-0 space-y-3" aria-label="Capture and take review">
          {isLandscapePhone && isRecording && <section className="studio-landscape-capture-summary rounded-xl border border-foreground/10 bg-studio-raised px-3 py-2 text-xs" aria-label="Landscape recording levels">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>Recording {Math.floor(mobileCaptureProgress.elapsedSeconds/60).toString().padStart(2,"0")}:{Math.floor(mobileCaptureProgress.elapsedSeconds%60).toString().padStart(2,"0")}</span>
              <span>{mobileMicLevel ? `Peak ${mobileMicLevel.peakDb} dBFS` : "Mic starting…"}</span>
            </div>
            {mobileMicLevel && <div className="mt-1 h-2 rounded-full bg-foreground/10 overflow-hidden" role="meter" aria-label="Landscape microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={mobileMicLevel.level}>
              <div className={cn("h-full rounded-full",mobileMicLevel.clip?"bg-red-500":mobileMicLevel.quiet?"bg-amber-400":"bg-emerald-400")} style={{width:`${mobileMicLevel.level}%`}}/>
            </div>}
            <p className="mt-1 text-[11px] text-muted-foreground">{mobileCaptureProgress.checkpointSeconds > 0 ? `Device recovery protected through ${Math.floor(mobileCaptureProgress.checkpointSeconds)}s` : "Waiting for device recovery checkpoint"}</p>
            {mobileCoachEnabled && mobileCoachGuidance && <p className="mt-1 text-[11px] text-amber-300">{mobileCoachGuidance.title}</p>}
          </section>}
          {isRecording && mobileCoachEnabled && mobileCoachGuidance && <div className="studio-mobile-coach-inline hidden rounded-lg border border-foreground/10 bg-studio-raised px-3 py-2" role="status">
            <p className="text-xs font-semibold">{mobileCoachGuidance.title}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{mobileCoachGuidance.help}</p>
          </div>}
          <MobileStudioPreflight disabled={isRecording || mobileTakeFinalizing || microphoneStartupRef.current.pending} />
          <MobileStudioRecoveries ownerId={user?.id} scope={studioRecoveryScope(roomId)} onRestore={restoreMobileTake} disabled={isRecording || mobileTakeFinalizing || mobileHandoffSaving || !canEditProject} />
          {!isRecording && !mobileTakeFinalizing && tracks.some(t => typeof t.audioUrl === "string" && t.audioUrl.startsWith("blob:")) && <section className="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-2" aria-label="Save your recording">
            <p className="text-sm font-semibold">Keep your recording</p>
            <label className="block text-xs text-muted-foreground">Session name<input className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground" value={projectName} onChange={e => setProjectName(e.target.value)} disabled={studioCloudSaving || !canEditProject}/></label>
            <Button className="min-h-12 w-full" onClick={handleSave} disabled={studioCloudSaving || mobileHandoffSaving || !canEditProject}>{studioCloudSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}{studioCloudSaving ? "Saving recording…" : "Save Recording"}</Button>
            <p className="text-xs text-muted-foreground">Save to My Sessions to continue on any device.</p>
          </section>}
          <div ref={mobileReviewPanelRef}>
            <MobileTakeReview track={tracks.find(t=>String(t.id)===String(mobileReviewedTakeId))}
              comparisonTakes={relatedMobileTakes(tracks,tracks.find(t=>String(t.id)===String(mobileReviewedTakeId)))}
              onChooseTake={cueMobileTake}
              playing={isPlaying}
              onTogglePlayback={togglePlay}
              onRetake={prepareMobileRetake} onSaveForPC={saveMobileForDesktop} onSave={handleSave}
              recording={isRecording || mobileTakeFinalizing} saving={mobileHandoffSaving || studioCloudSaving} readOnly={!canEditProject} />
          </div>
        </div>
        <div className="studio-mobile-tracks-pane min-h-0" aria-label="Track rack">
        <MobileStudioTracks lanes={timelineLanes} selectedTrackIds={selectedTrackIds}
          onSelect={id => setSelectedTrackIds([id])} onArm={toggleArm} onMute={toggleMute} onSolo={toggleSolo}
          onVolume={updateVolume} onAdd={addMobileVocalTrack} onImport={handleImportClick} onReconstruct={openGenerativeReconstruction}
          onReview={id=>{
            cueMobileTake(id);
            window.requestAnimationFrame(()=>mobileReviewPanelRef.current?.scrollIntoView?.({behavior:'smooth',block:'nearest'}));
          }}
          onMixer={() => setShowMixerPanel(true)} onPolish={toggleAutoPolishVocals} autoPolish={autoPolishVocals}
          readOnly={!canEditProject || isRecording} />
        </div>
      </div>
      <div className={cn("studio-mobile-tools-view md:hidden min-h-0 flex-1 overflow-y-auto overscroll-contain mx-2 mt-2 rounded-2xl border border-foreground/10 bg-studio-surface p-3 pb-28", mobileStudioTab !== "tools" && "hidden")} style={{display:isMobile&&mobileStudioTab==="tools"?"block":"none"}}>
        <h2 className="studio-tools-title mb-3 text-base font-semibold">Studio tools <span className="studio-tools-subtitle">YOUR CREATIVE CONTROL CENTER</span></h2>
        <div className="grid grid-cols-2 gap-2">
          <Button className="min-h-12" variant="outline" disabled={isRecording || mobileTakeFinalizing || mobileHandoffSaving || studioCloudSaving || !canEditProject} onClick={handleSave}><Save className="mr-2 h-4 w-4"/> {studioCloudSaving ? "Saving…" : "Save Session"}</Button>
          <Button className="min-h-12" variant="outline" onClick={() => { setExportFormat("wav"); setExportDialogOpen(true); }}><Download className="mr-2 h-4 w-4"/> Export Mix</Button>
          <Button className="min-h-12" variant="outline" onClick={() => setShowPluginRack(true)}><SlidersHorizontal className="mr-2 h-4 w-4"/> Plugins</Button>
          <Button className="min-h-12" variant="outline" onClick={() => { stop(); setShowPreferencesDialog(true); }}><Settings2 className="mr-2 h-4 w-4"/> Mic Setup</Button>
          <Button className="min-h-12" variant="outline" onClick={() => { setJamRoomActive(true); setMobileStudioTab("record"); }}><Users className="mr-2 h-4 w-4"/> Jam Room</Button>
          <Button className="min-h-12" variant="outline" onClick={() => setShowQuickMemo(true)}><Mic className="mr-2 h-4 w-4"/> Quick Memo</Button>
          <Button className="min-h-12" variant="outline" onClick={() => { if (!selectedTrackIds.length) return toast.info("Select a track first."); setShowAudioSuite(true); }}><Wand2 className="mr-2 h-4 w-4"/> AudioSuite</Button>
          <Button className="min-h-12" variant="outline" onClick={() => sessionImportRef.current?.click()}><FolderOpen className="mr-2 h-4 w-4"/> Restore ZIP</Button>
          <Button className="min-h-12 col-span-2" variant="outline" onClick={() => navigate("/projects-summary")}><FolderOpen className="mr-2 h-4 w-4"/> My Studio Sessions</Button>
        </div>
        <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-2">
          <p className="text-sm font-semibold">Finish on desktop</p>
          <p className="text-xs text-muted-foreground">Record on your phone, then save your audio and session to NaliChat. Open the link on your PC and sign in with the same account for the full editing, mixing, and mastering workspace.</p>
          <Button type="button" className="min-h-12 w-full font-semibold" onClick={saveMobileForDesktop}
            disabled={mobileHandoffSaving || isRecording || mobileTakeFinalizing || !canEditProject} aria-label="Save project and copy PC Studio link">
            {mobileHandoffSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Monitor className="mr-2 h-4 w-4"/>}
            {mobileHandoffSaving ? "Saving for PC…" : "Save for PC · Copy Link"}
          </Button>
          {mobileDesktopHandoffUrl && <div className="space-y-1 rounded-lg border border-primary/20 bg-background/60 p-2">
            <p role="status" className="text-xs font-semibold text-foreground">Last saved session is ready for your PC</p>
            <a className="block break-all text-xs text-primary underline underline-offset-2" href={mobileDesktopHandoffUrl}>Open saved session in Studio</a>
            <p className="text-[11px] text-muted-foreground">Private to your account. Copy the link or open My Sessions on your computer.</p>
          </div>}
        </div>
        <div className="mt-3"><NaliLatencyControl disabled={isRecording || recordingFinalizeInFlightRef.current}/>{spectralEnabled && <Button type="button" variant={monitorRequested?'default':'outline'} size="sm" aria-pressed={monitorRequested} disabled={!monitorRequested && (isRecording || microphoneStartupRef.current.pending)} onClick={toggleSpectralMonitor} title="Headphones only. Monitor the first armed audio track’s pitch without changing the recording." className="gap-2 rounded-xl"><Volume2 className="w-4 h-4"/> Headphone Monitor {monitorRequested?'ON':'OFF'}</Button>}</div>
      </div>

      {/* Main Workspace */}
      <div ref={workspaceRef} className={cn("studio-mobile-timeline flex-1 min-h-0 overflow-auto touch-auto overscroll-contain [-webkit-overflow-scrolling:touch] bg-black/40 backdrop-blur-sm relative z-10 mx-2 sm:mx-3 rounded-2xl border border-foreground/10 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]", mobileStudioTab !== "timeline" && "max-md:hidden")} style={isMobile?{display:mobileStudioTab==="timeline"?"block":"none"}:undefined}> 
        {/* Jam Room Floating Overlay */}
        <JamRoomOverlay jamRoomActive={jamRoomActive} defaultRole={defaultRole} setDefaultRole={setDefaultRole} roomId={roomId} />
        {/* Unified scroll — left pane + waveforms move together in one container */}
        <div className="flex w-fit min-w-full min-h-full">
        {/* Track Headers (Left Sidebar) */}
        <div className="nali-studio-track-headers w-44 sm:w-72 md:w-96 border-r border-foreground/10 bg-white/[0.03] backdrop-blur-md flex flex-col sticky left-0 z-10 shrink-0 rounded-l-2xl" style={isLandscapePhone?{width:180,minWidth:180}:undefined}>
          {/* Spacer matching the timeline ruler — sticky so it stays aligned at top */}
          <div className="nali-studio-ruler-edge h-8 shrink-0 sticky top-0 z-20 border-b border-foreground/10 bg-studio-header/80 backdrop-blur-md" />
          <DragDropContext onDragStart={handleTrackDragStart} onDragUpdate={handleTrackDragUpdate} onDragEnd={handleReorderTracks}>
            <Droppable droppableId="studio-track-headers">
              {(dropProvided) => (
                <div ref={dropProvided.innerRef} {...dropProvided.droppableProps}>
                  {timelineLanes.map(({ primary: track }, index) => {
                    return (
                    <Draggable key={track.id} draggableId={String(track.id)} index={index} isDragDisabled={isRecording}>
                      {(dragProvided, dragSnapshot) => (
                        track.trackType === 'vca' ? (
                          <VcaTrackHeader track={track} index={index} isRecording={isRecording} selectedTrackIds={selectedTrackIds} dragProvided={dragProvided} dragSnapshot={dragSnapshot} handleTrackClick={handleTrackClick} setTracksWithHistory={setTracksWithHistory} pushToHistory={pushToHistory} tracksRef={tracksRef} setRenamingTrack={setRenamingTrack} setNewTrackName={setNewTrackName} duplicateTrack={duplicateTrack} deleteTrack={deleteTrack} allTracks={tracks} />
                        ) : track.trackType === 'folder' ? (
                          <FolderTrackHeader track={track} index={index} isRecording={isRecording} selectedTrackIds={selectedTrackIds} dragProvided={dragProvided} dragSnapshot={dragSnapshot} handleTrackClick={handleTrackClick} setTracksWithHistory={setTracksWithHistory} pushToHistory={pushToHistory} tracksRef={tracksRef} setRenamingTrack={setRenamingTrack} setNewTrackName={setNewTrackName} duplicateTrack={duplicateTrack} deleteTrack={deleteTrack} allTracks={tracks} toggleFolderCollapse={toggleFolderCollapse} />
                        ) : (
                          <TrackHeader
                            track={track}
                            index={index}
                            isRecording={isRecording}
                            selectedTrackIds={selectedTrackIds}
                            dragProvided={dragProvided}
                            dragSnapshot={dragSnapshot}
                            handleTrackClick={handleTrackClick}
                            setTracksWithHistory={setTracksWithHistory}
                            toggleTrackProperty={toggleTrackProperty}
                            toggleMute={toggleMute}
                            toggleSolo={toggleSolo}
                            toggleArm={toggleArm}
                            updateVolume={updateVolume}
                            pushToHistory={pushToHistory}
                            tracksRef={tracksRef}
                            setRenamingTrack={setRenamingTrack}
                            setNewTrackName={setNewTrackName}
                            handleHealSplit={handleHealSplit}
                            handleRepeatClip={handleRepeatClip}
                            handleToggleGroup={handleToggleGroup}
                            duplicateTrack={duplicateTrack}
                            createTakePlaylist={createTakePlaylist}
                            recallTakePlaylist={recallTakePlaylist}
                            deleteTrack={deleteTrack}
                            setSelectedTrackIds={setSelectedTrackIds}
                            setShowBeatDetective={setShowBeatDetective}
                            setShowCommitDialog={setShowCommitDialog}
                            setShowAudioSuite={setShowAudioSuite}
                            setShowFadePresets={setShowFadePresets}
                          />
                        )
                      )}
                    </Draggable>
                    );
                  })}
                  {dropProvided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
          {/* Empty space filler */}
          <div className="flex-1 bg-card/20 min-h-[100px]" />
        </div>

        {/* Timeline & Waveforms (Right Area) */}
        <div className="flex-1 relative flex flex-col bg-gradient-to-b from-studio-header/80 to-studio-bg/90 rounded-r-2xl">
          {/* Timeline Header */}
          <div className="h-8 shrink-0 border-b border-foreground/10 bg-foreground/[0.04] backdrop-blur-md sticky top-0 z-20 flex items-end px-0 overflow-hidden timeline-ruler">
            {(() => { const projectEnd = projectEndMarker; return <div className="absolute top-0 bottom-0 w-[2px] bg-red-500/50 z-10 pointer-events-none" style={{ left: `${projectEnd * 20 * zoom}px` }}><div className="absolute top-0 -translate-x-1/2 bg-red-500/80 text-white text-[8px] px-1 rounded-b shadow-md font-bold">END</div></div>; })()}
            <div className="h-full relative cursor-pointer select-none" style={{ width: `${timelineWidth}px`, minWidth: `${timelineWidth}px` }}
              onPointerDown={(e) => {
                const target = e.currentTarget;
                const updatePosition = (cX, cY) => { const t = Math.max(0, (cX - target.getBoundingClientRect().left) / (20 * zoom)); updateCurrentTime(t); showEditTooltip(cX, cY, t); };
                updatePosition(e.clientX, e.clientY);
                const handleMove = (moveEvent) => updatePosition(moveEvent.clientX, moveEvent.clientY);
                const handleUp = () => { window.removeEventListener('pointermove', handleMove); window.removeEventListener('pointerup', handleUp); window.removeEventListener('pointercancel', handleUp); hideEditTooltip(); };
                window.addEventListener('pointermove', handleMove); window.addEventListener('pointerup', handleUp); window.addEventListener('pointercancel', handleUp);
              }}
            >
              {loopActive && (() => {
                const loopStart = (selectionStart !== null && selectionEnd !== null) ? selectionStart : 0;
                const loopEnd = (selectionStart !== null && selectionEnd !== null) ? selectionEnd : (60/bpm) * parseInt(timeSignature.split('/')[0]||4) * 4;
                return (
                <div className="absolute bottom-0 h-full bg-blue-500/10 border-x-2 border-blue-500 pointer-events-none z-10" style={{ left: `${loopStart * 20 * zoom}px`, width: `${(loopEnd - loopStart) * 20 * zoom}px` }}>
                  <div className="absolute top-0 left-0 bg-blue-500 text-white text-[8px] px-1 rounded-br font-bold shadow-md">LOOP START</div>
                  <div className="absolute top-0 right-0 bg-blue-500 text-white text-[8px] px-1 rounded-bl font-bold shadow-md">LOOP END</div>
                </div>
                );
              })()}
              {studioVisibleRulerTicks(rulerBeatCount, rulerStride, 60 / bpm * 20 * zoom, rulerViewport).map((i) => {
                const beatsPerBar = parseInt(timeSignature.split('/')[0]) || 4;
                const secondsPerBeat = 60 / bpm;
                const position = i * secondsPerBeat * 20 * zoom;
                const barNumber = Math.floor(i / beatsPerBar) + 1;
                const beatNumber = (i % beatsPerBar) + 1;
                const isBar = beatNumber === 1;
                const showBeats = zoom > 1.5;
                
                if (!isBar && !showBeats) return null;

                return (
                  <div 
                    key={i} 
                    className={cn("absolute bottom-0 text-[10px] text-muted-foreground border-l border-border/60 pl-1", isBar ? "h-4 font-semibold" : "h-2")} 
                    style={{ left: `${position}px` }}
                  >
                    {isBar ? barNumber : (showBeats && zoom > 3 ? `${barNumber}.${beatNumber}` : '')}
                  </div>
                );
              })}
              
              <div ref={headerPlayheadRef} className="absolute top-0 bottom-0 w-[2px] -ml-[1px] bg-primary z-50 pointer-events-none" style={{ left: `${currentTimeRef.current * 20 * zoom}px` }}>
                <div className="absolute top-0 -translate-x-1/2 w-3 h-3 bg-primary rounded-b-sm flex items-center justify-center shadow-md" />
              </div>
            </div>
          </div>

          {/* Tracks Area */}
          <div style={{ width: `${timelineWidth}px`, minWidth: `${timelineWidth}px` }}>
            <div 
              className="relative w-full min-h-full cursor-text select-none" 
              onPointerDown={(e) => {
              if (e.target.closest('.audio-clip')) return;
              const target = e.currentTarget;
              const updatePosition = (clientX) => {
                const rect = target.getBoundingClientRect();
                const x = clientX - rect.left;
                updateCurrentTime(Math.max(0, x / (20 * zoom)));
              };
              updatePosition(e.clientX);
              
              const handleMove = (moveEvent) => updatePosition(moveEvent.clientX);
              const handleUp = () => {
                window.removeEventListener('pointermove', handleMove);
                window.removeEventListener('pointerup', handleUp);
              };
              window.addEventListener('pointermove', handleMove);
              window.addEventListener('pointerup', handleUp);
            }}
          >
            {loopActive && (() => {
              const loopStart = (selectionStart !== null && selectionEnd !== null) ? selectionStart : 0;
              const loopEnd = (selectionStart !== null && selectionEnd !== null) ? selectionEnd : (60/bpm) * parseInt(timeSignature.split('/')[0]||4) * 4;
              return <div className="absolute top-0 bottom-0 bg-blue-500/10 border-x border-blue-500/50 pointer-events-none z-10" style={{ left: `${loopStart * 20 * zoom}px`, width: `${(loopEnd - loopStart) * 20 * zoom}px` }} />;
            })()}
            {/* Pro Tools-style selection region (in/out points) */}
            <SelectionRegion selectionStart={selectionStart} selectionEnd={selectionEnd} zoom={zoom} />
            {(() => { const projectEnd = projectEndMarker; return <div className="absolute top-0 bottom-0 w-[1px] bg-red-500/30 border-r border-red-500/10 pointer-events-none z-0" style={{ left: `${projectEnd * 20 * zoom}px` }} />; })()}
            {/* Waveform Rows */}
            <div className="flex flex-col">
              {timelineLanes.map(({ primary: track, clips: laneClips, primary: lanePrimary }) => (
                <div
                  key={track.id}
                  onClick={(e) => handleTrackClick(e, track.id)}
                  data-testid={`studio-track-row-${track.id}`}
                  ref={(el) => { laneRefsRef.current[track.id] = el; }} style={{ height: `${studioLaneHeight(track)}px`, flexShrink: 0 }}
                  className={cn(
                    "border-b border-border/20 relative group transition-none shrink-0",
                    String(track.id) === String(draggedTrackId) && "z-30 ring-2 ring-primary/50 shadow-xl opacity-90",
                    track.muted ? "opacity-30" : "",
                    laneClips.some(clip => selectedTrackIds.includes(clip.id)) ? "bg-primary/15 shadow-[inset_0_0_30px_hsl(var(--primary)/0.1)]" : "",
                    timelineHasSolo && !track.solo && "opacity-40 grayscale"
                  )}
                >
                  {/* Grid lines */}
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,hsl(var(--border))_1px,transparent_1px)] opacity-30 pointer-events-none z-0" style={{ backgroundSize: `${(editMode === 'grid' ? (gridSize === 1 ? (60 / bpm) * (parseInt(timeSignature.split('/')[0]) || 4) : (60 / bpm) * 4 * gridSize) : (60 / bpm) * (parseInt(timeSignature.split('/')[0]) || 4)) * 20 * zoom}px 100%` }} />
                  
                  {/* Pro Tools-style Crossfade overlay between adjacent clips on this track */}
                  <CrossfadeOverlay clips={laneClips} zoom={zoom} trackId={track.splitFrom || track.id} />

                  {/* Pro Tools-style Volume Automation Lane */}
                  {track.showAutomation && (
                    <AutomationLane
                      track={track}
                      zoom={zoom}
                      activeTool={activeTool}
                      onPointsChange={(newPoints, mode, meta = null) => setTracks(prev => prev.map(t => {
                        if (t.id !== track.id) return t;
                        if (meta) return { ...t, ...meta };
                        const keys = {
                          volume: 'automationPoints',
                          pan: 'panAutomationPoints',
                          send1: 'send1AutomationPoints',
                          send2: 'send2AutomationPoints',
                          send3: 'send3AutomationPoints',
                          mute: 'muteAutomationPoints',
                        };
                        const key = keys[mode];
                        return key ? { ...t, [key]: newPoints, automationMode: mode } : t;
                      }))}
                      onCommit={() => setTracksWithHistory(prev => prev)}
                    />
                  )}

                  {/* Armed / Recording Indicator */}
                  {track.armed && (
                    <div 
                      ref={el => { recordingIndicatorRefs.current[track.id] = el; }}
                      className={cn(
                        "absolute top-0 bottom-0 z-20 pointer-events-none transition-all overflow-hidden",
                        isRecording ? "border-l-2 border-red-500 bg-red-500/10" : "w-[2px] bg-red-500/50"
                      )}
                      style={{ 
                        left: `${(isRecording && recordingStartTime !== null ? recordingStartTime : currentTimeRef.current) * 20 * zoom}px`,
                        width: isRecording && recordingStartTime !== null ? `${Math.max(0, currentTimeRef.current - recordingStartTime) * 20 * zoom}px` : '2px'
                      }}
                    >
                      {isRecording && (
                        <canvas 
                          ref={el => { recordingCanvasRefs.current[track.id] = el; }} 
                          className="absolute top-0 bottom-0 left-0 h-full w-full" 
                          width={1}
                          height={200} 
                        />
                      )}
                      <div className={cn(
                        "absolute top-2 left-2 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap flex items-center gap-1",
                        isRecording ? "bg-red-500 animate-pulse" : "bg-red-500/80"
                      )}>
                        <Circle className={cn("w-2 h-2", isRecording ? "fill-current" : "")} />
                        {isRecording ? "RECORDING" : "REC START"}
                      </div>
                      {!isRecording && (
                        <div className="absolute top-0 bottom-0 left-0 w-32 bg-gradient-to-r from-red-500/20 to-transparent border-y border-l border-red-500/30 rounded-l-md" />
                      )}
                    </div>
                  )}
                  
                  {/* Empty track placeholder — clarifies the track exists but has no audio yet */}
                  {(!track.waveform || track.waveform.length === 0) && !track.armed && track.trackType !== 'vca' && track.trackType !== 'folder' && (
                    track.instrument ? (
                      <div className="absolute inset-y-0 left-0 flex items-center pl-4 z-20">
                        <div className="flex items-center gap-2 text-[11px]">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isProcessing === 'instrument'}
                            onClick={(e) => { e.stopPropagation(); renderInstrumentTrack(track.id); }}
                            className="h-7 gap-1.5 text-[11px] border-primary/40 text-primary hover:bg-primary/10"
                          >
                            {isProcessing === 'instrument'
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              : <Wand2 className="w-3.5 h-3.5" />}
                            Render {getInstrument(track.instrument).name}
                          </Button>
                          <span className="text-muted-foreground/60 italic hidden sm:inline">
                            in {songKey} at {bpm} BPM
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none z-10">
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground/60 italic">
                          <Mic className="w-3.5 h-3.5 shrink-0" />
                          <span>{track.audioUrl ? "Audio available — waveform unavailable" : "Empty — upload a file or record to fill this track"}</span>
                        </div>
                      </div>
                    )
                  )}
                  {/* VCA Master lane label */}
                  {track.trackType === 'vca' && (
                    <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none z-10">
                      <div className="flex items-center gap-2 text-[11px] text-accent/70 italic">
                        <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        <span>VCA Master — assign member tracks from the header</span>
                      </div>
                    </div>
                  )}
                  {/* Folder lane label */}
                  {track.trackType === 'folder' && (
                    <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none z-10">
                      <div className="flex items-center gap-2 text-[11px] text-primary/70 italic">
                        <Folder className="w-3.5 h-3.5 shrink-0" />
                        <span>Folder — assign member tracks from the header</span>
                      </div>
                    </div>
                  )}

                  {/* All split clips share a single visible track lane.
                      Individual clip records still drive playback, save, and export. */}
                  {laneClips.map((clip) => {
                    const track = clip;
                    return (track.waveform?.length > 0 || track.audioUrl) ? (
                    <div
                      key={track.id}
                      onClick={(event) => { event.stopPropagation(); handleTrackClick(event, track.id); }}
                      onPointerMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const isTopHalf = (e.clientY - rect.top) < rect.height / 2;
                        if (activeTool === 'zoomer') {
                           e.currentTarget.style.cursor = 'zoom-in';
                         } else if (activeTool === 'smart') {
                           e.currentTarget.style.cursor = isTopHalf ? 'text' : 'grab';
                         } else if (activeTool === 'selector') {
                           e.currentTarget.style.cursor = 'text';
                         } else if (activeTool === 'grab') {
                           e.currentTarget.style.cursor = 'grab';
                         } else if (activeTool === 'cut') {
                           e.currentTarget.style.cursor = 'crosshair';
                         } else if (activeTool === 'scrub') {
                           e.currentTarget.style.cursor = 'ew-resize';
                         } else {
                           e.currentTarget.style.cursor = 'default';
                         }
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        if (activeTool === 'fade') return;
                        if (track.locked && !['zoomer', 'selector', 'scrub'].includes(activeTool)) return;

                        if (activeTool === 'zoomer') {
                          const target = e.currentTarget;
                          const rect = target.getBoundingClientRect();
                          const clipStart = track.startTime || 0;
                          const clipDuration = track.duration || 40;
                          const timeFromClientX = (clientX) => {
                            const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
                            return clipStart + (x / rect.width) * clipDuration;
                          };
                          const anchorTime = timeFromClientX(e.clientX);
                          let endTime = anchorTime;
                          let dragged = false;
                          target.setPointerCapture(e.pointerId);
                          const handleZoomMove = (moveEvent) => {
                            endTime = timeFromClientX(moveEvent.clientX);
                            dragged = dragged || Math.abs(moveEvent.clientX - e.clientX) > 4;
                            if (dragged) {
                              setSelectionStart(Math.min(anchorTime, endTime));
                              setSelectionEnd(Math.max(anchorTime, endTime));
                            }
                          };
                          const finishZoom = (upEvent) => {
                            target.releasePointerCapture(upEvent.pointerId);
                            target.removeEventListener('pointermove', handleZoomMove);
                            target.removeEventListener('pointerup', finishZoom);
                            const workspace = workspaceRef.current;
                            const headerWidth = workspace?.querySelector('.nali-studio-track-headers')?.getBoundingClientRect().width || 0;
                            const viewportWidth = Math.max(1, (workspace?.clientWidth || 1200) - headerWidth);
                            if (dragged && Math.abs(endTime - anchorTime) > 0.01) {
                              const start = Math.min(anchorTime, endTime);
                              const range = Math.abs(endTime - anchorTime);
                              const nextZoom = Math.max(0.5, Math.min(maxTimelineZoom, viewportWidth / (range * 20)));
                              setZoom(nextZoom);
                              setTimeout(() => {
                                if (workspaceRef.current) workspaceRef.current.scrollLeft = Math.max(0, start * 20 * nextZoom);
                              }, 0);
                            } else {
                              const nextZoom = e.altKey ? Math.max(0.5, zoom / 2) : Math.min(maxTimelineZoom, zoom * 2);
                              setZoom(nextZoom);
                              setTimeout(() => {
                                if (workspaceRef.current) workspaceRef.current.scrollLeft = Math.max(0, anchorTime * 20 * nextZoom - viewportWidth / 2);
                              }, 0);
                            }
                            setSelectionStart(null);
                            setSelectionEnd(null);
                          };
                          target.addEventListener('pointermove', handleZoomMove);
                          target.addEventListener('pointerup', finishZoom);
                          return;
                        }

                        // Spot mode: open dialog to type exact timecode position
                        if (editMode === 'spot') {
                          setSpotClip(track);
                          setSpotDialogOpen(true);
                          return;
                        }

                        const rect = e.currentTarget.getBoundingClientRect();
                        const relativeX = e.clientX - rect.left;
                        const relativeY = e.clientY - rect.top;
                        const isTopHalf = relativeY < rect.height / 2;
                        const smartEdgeWidth = Math.min(16, rect.width * 0.12);
                        const smartAtLeftEdge = relativeX <= smartEdgeWidth;
                        const smartAtRightEdge = relativeX >= rect.width - smartEdgeWidth;

                        if (activeTool === 'cut') {
                          // Cut removes the unwanted side of this clip in place.
                          // Left-half pointer trims the left side; right-half trims the right.
                          // It must not create a new track or duplicate any source audio.
                          const ratio = Math.max(0, Math.min(1, relativeX / rect.width));
                          const result = cutStudioClipAtPointer(track, ratio);
                          if (!result.changed) return;
                          setTracksWithHistory(prev => prev.map(t => t.id === track.id ? result.clip : t));
                          setSelectedTrackIds([track.id]);
                          updateCurrentTime(result.cutTime);
                          toast.success(result.side === 'left' ? 'Removed audio left of cursor' : 'Removed audio right of cursor');
                          return;
                        }

                        if (activeTool === 'scrub') {
                           // Pro Tools scrub: play a short snippet at the click/drag position
                           const target = e.currentTarget;
                           const rect = target.getBoundingClientRect();
                           const playScrub = (clientX) => {
                             const clickX = clientX - rect.left;
                             const clickRatio = Math.max(0, Math.min(1, clickX / rect.width));
                             const newTime = (track.startTime || 0) + ((track.duration || 40) * clickRatio);
                             updateCurrentTime(newTime);
                             // Play a short snippet from this position
                             if (track.audioUrl) {
                               const audio = getTrackAudio(track);
                               if (!audio) return;
                               const offset = (track.clipStart || 0) + ((track.duration || 40) * clickRatio);
                               audio.currentTime = Math.max(0, Math.min(offset, (track.fullDuration || track.duration || 40) - 0.1));
                               audio.play().then(() => {
                                 setTimeout(() => audio.pause(), 150);
                               }).catch(() => {});
                             }
                           };
                           playScrub(e.clientX);
                           target.setPointerCapture(e.pointerId);
                           const handleMove = (moveEvent) => playScrub(moveEvent.clientX);
                           const handleUp = (upEvent) => {
                             target.releasePointerCapture(upEvent.pointerId);
                             target.removeEventListener('pointermove', handleMove);
                             target.removeEventListener('pointerup', handleUp);
                             Object.values(audioElementsRef.current).forEach(a => a.pause());
                           };
                           target.addEventListener('pointermove', handleMove);
                           target.addEventListener('pointerup', handleUp);
                           return;
                        }

                        if (activeTool === 'smart' && !isTopHalf && (smartAtLeftEdge || smartAtRightEdge)) {
                          // Smart Tool lower-corner zones trim the corresponding clip edge.
                          const isLeft = smartAtLeftEdge;
                          const startX = e.clientX;
                          const initialStartTime = track.startTime || 0;
                          const initialDuration = track.duration || 40;
                          const initialClipStart = track.clipStart || 0;
                          const fullDuration = track.fullDuration || initialDuration;
                          const target = e.currentTarget;
                          target.setPointerCapture(e.pointerId);
                          const handleSmartTrim = (moveEvent) => {
                            const delta = (moveEvent.clientX - startX) / (20 * zoom);
                            setTracks(prev => prev.map(t => {
                              if (t.id !== track.id) return t;
                              if (isLeft) {
                                // Extending left is limited by both available source media and
                                // the session start, so startTime/duration/source offset stay coherent.
                                const minAmount = Math.max(-initialClipStart, -initialStartTime);
                                const amount = Math.max(minAmount, Math.min(initialDuration - 0.001, delta));
                                return { ...t, startTime: initialStartTime + amount, duration: initialDuration - amount, clipStart: initialClipStart + amount, fullDuration };
                              }
                              const maxRestore = fullDuration - (initialClipStart + initialDuration);
                              const amount = Math.max(-initialDuration + 0.001, Math.min(maxRestore, delta));
                              return { ...t, duration: initialDuration + amount, fullDuration };
                            }));
                          };
                          const finishSmartTrim = (upEvent) => {
                            target.releasePointerCapture(upEvent.pointerId);
                            target.removeEventListener('pointermove', handleSmartTrim);
                            target.removeEventListener('pointerup', finishSmartTrim);
                            // Snapshot the final React state rather than relying on a ref update
                            // racing the pointerup event.
                            setTracksWithHistory(prev => prev);
                          };
                          target.addEventListener('pointermove', handleSmartTrim);
                          target.addEventListener('pointerup', finishSmartTrim);
                          return;
                        }

                        if (activeTool === 'selector' || (activeTool === 'smart' && isTopHalf)) {
                          // Selector, and the Smart Tool upper zone, place the insertion point or drag an edit range.
                          const clipStart = track.startTime || 0;
                          const clipDuration = track.duration || 40;
                          const timeFromClientX = (clientX) => {
                            const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
                            return clipStart + (x / rect.width) * clipDuration;
                          };
                          const anchorTime = timeFromClientX(e.clientX);
                          updateCurrentTime(anchorTime);
                          setSelectionStart(anchorTime);
                          setSelectionEnd(anchorTime);
                          const target = e.currentTarget;
                          target.setPointerCapture(e.pointerId);
                          let dragged = false;
                          const handleSelectMove = (moveEvent) => {
                            if (Math.abs(moveEvent.clientX - e.clientX) > 2) dragged = true;
                            const current = timeFromClientX(moveEvent.clientX);
                            setSelectionStart(Math.min(anchorTime, current));
                            setSelectionEnd(Math.max(anchorTime, current));
                            updateCurrentTime(current);
                          };
                          const finishSelect = (upEvent) => {
                            target.releasePointerCapture(upEvent.pointerId);
                            target.removeEventListener('pointermove', handleSelectMove);
                            target.removeEventListener('pointerup', finishSelect);
                            if (!dragged) {
                              setSelectionStart(null);
                              setSelectionEnd(null);
                            }
                          };
                          target.addEventListener('pointermove', handleSelectMove);
                          target.addEventListener('pointerup', finishSelect);
                          return;
                        }

                        if (activeTool === 'grab' || (activeTool === 'smart' && !isTopHalf)) {
                          const target = e.currentTarget;
                          const startX = e.clientX;
                          const initialStartTime = track.startTime !== undefined ? track.startTime : 0;
                          const groupedClipIds = track.groupId ? tracksRef.current.filter(t => t.groupId === track.groupId && !t.locked).map(t => t.id) : [];
                          const groupedInitialStarts = new Map(tracksRef.current.filter(t => groupedClipIds.includes(t.id)).map(t => [t.id, t.startTime || 0]));
                          target.setPointerCapture(e.pointerId);
                          let hasDragged = false;
                          
                          const handleMove = (moveEvent) => {
                            const deltaX = moveEvent.clientX - startX;
                            if (!hasDragged) {
                              if (Math.abs(deltaX) < 3) return; // Ignore tiny movement so a plain click doesn't highlight the clip
                              hasDragged = true;
                              Object.assign(target.style, { zIndex: '50', opacity: '0.94', filter: 'brightness(1.16)', boxShadow: '0 8px 28px hsl(var(--primary)/0.45), inset 0 0 0 2px hsl(var(--primary))', cursor: 'grabbing', willChange: 'left' });
                            }
                            // 1:1 with the hand — move unsnapped, only the drop commits snapped.
                            const liveStartTime = Math.max(0, initialStartTime + deltaX / (20 * zoom));
                            let committedStartTime = liveStartTime;
                            if (editMode === 'grid') {
                              const secondsPerBeat = 60 / (bpmRef.current || 120);
                              const beatsPerBar = parseInt(timeSignature.split('/')[0]) || 4;
                              const gridSeconds = gridSize === 1 ? secondsPerBeat * beatsPerBar : secondsPerBeat * 4 * gridSize;
                              committedStartTime = Math.round(committedStartTime / gridSeconds) * gridSeconds;
                            } else if (editMode === 'shuffle') {
                              const laneKey = track.splitFrom || track.id;
                              const otherClips = tracksRef.current.filter(t =>
                                t.id !== track.id && (t.splitFrom || t.id) === laneKey && t.waveform?.length > 0
                              );
                              const boundaries = [0, ...otherClips.flatMap(t => [t.startTime || 0, (t.startTime || 0) + (t.duration || 0)])];
                              committedStartTime = boundaries.reduce((nearest, boundary) =>
                                Math.abs(boundary - committedStartTime) < Math.abs(nearest - committedStartTime) ? boundary : nearest,
                              boundaries[0]);
                            }
                            target.style.left = `${liveStartTime * 20 * zoom}px`;
                            target.dataset.newStartTime = Math.max(0, committedStartTime);
                            showEditTooltip(moveEvent.clientX, moveEvent.clientY, Math.max(0, committedStartTime));
                          };
                          
                          const handleUp = (upEvent) => {
                            Object.assign(target.style, { zIndex: '', opacity: '', filter: '', boxShadow: '', cursor: '', willChange: '' });
                            target.releasePointerCapture(upEvent.pointerId);
                            target.removeEventListener('pointermove', handleMove);
                            target.removeEventListener('pointerup', handleUp);
                            hideEditTooltip();
                            if (target.dataset.newStartTime !== undefined) {
                              const newStartTime = parseFloat(target.dataset.newStartTime);
                              if (editMode === 'shuffle') {
                                const laneKey = track.splitFrom || track.id;
                                setTracksWithHistory(prev => {
                                  const lane = prev
                                    .filter(t => (t.splitFrom || t.id) === laneKey)
                                    .map(t => t.id === track.id ? { ...t, startTime: newStartTime } : t)
                                    .sort((a, b) => (a.startTime || 0) - (b.startTime || 0));
                                  if (lane.length <= 1) {
                                    return prev.map(t => t.id === track.id ? { ...t, startTime: newStartTime } : t);
                                  }
                                  let cursor = Math.min(...lane.map(t => t.startTime || 0));
                                  const positions = new Map();
                                  lane.forEach(clip => {
                                    positions.set(clip.id, cursor);
                                    cursor += clip.duration || 0;
                                  });
                                  return prev.map(t => positions.has(t.id) ? { ...t, startTime: positions.get(t.id) } : t);
                                });
                              } else {
                                const delta = newStartTime - initialStartTime;
                                if (groupedClipIds.length > 1) {
                                  const minInitialStart = Math.min(...groupedInitialStarts.values());
                                  const safeDelta = Math.max(-minInitialStart, delta);
                                  setTracksWithHistory(prev => prev.map(t => groupedInitialStarts.has(t.id) ? { ...t, startTime: groupedInitialStarts.get(t.id) + safeDelta } : t));
                                } else {
                                  setTracksWithHistory(prev => prev.map(t => t.id === track.id ? { ...t, startTime: newStartTime } : t));
                                }
                              }
                              delete target.dataset.newStartTime;
                            }
                          };
                          
                          target.addEventListener('pointermove', handleMove);
                          target.addEventListener('pointerup', handleUp);
                        }
                      }}
                      data-testid={`studio-audio-clip-${track.id}`}
                      data-track-id={String(track.id)}
                      className={cn(
                        "audio-clip absolute top-2 bottom-2 rounded-r-lg border border-foreground/10 bg-card/60 backdrop-blur overflow-hidden group-hover:border-white/30 transition-[border-color,box-shadow,filter,opacity] duration-100 shadow-sm touch-none select-none",
                        selectedTrackIds.includes(track.id) && "border-primary/60 ring-1 ring-primary/30 shadow-[0_0_18px_hsl(var(--primary)/0.18)]",
                        track.locked && "cursor-not-allowed opacity-80"
                      )}
                      style={{ 
                        left: `${(track.startTime !== undefined ? track.startTime : 0) * 20 * zoom}px`,
                        width: `${(track.duration !== undefined ? track.duration : 40) * 20 * zoom}px`
                      }}
                    >
                      {/* Left Trim Handle */}
                      <div 
                        className={cn("absolute left-0 w-4 z-20 group/handle flex justify-start items-center bg-black/20", 
                          (activeTool === 'trim' || activeTool === 'smart') ? "cursor-col-resize hover:bg-white/40" : "pointer-events-none opacity-0",
                          activeTool === 'smart' ? "top-[50%] bottom-0" : "top-0 bottom-0"
                        )}
                        onPointerDown={(e) => {
                          if (activeTool !== 'trim' && activeTool !== 'smart') return;
                          e.stopPropagation();
                          const target = e.currentTarget;
                          const startX = e.clientX;
                          const initialStartTime = track.startTime !== undefined ? track.startTime : 0;
                          const initialDuration = track.duration !== undefined ? track.duration : 40;
                          const initialClipStart = track.clipStart || 0;
                          const fullDuration = track.fullDuration || initialDuration;
                          
                          target.setPointerCapture(e.pointerId);
                          
                          const MIN_CLIP_DURATION = 0.001; // 1ms — surgical-precision trim floor
                          const round = (v) => Math.round(v * 1000) / 1000; // snap to 1ms to avoid float drift
                          const handleMove = (moveEvent) => {
                            const deltaX = moveEvent.clientX - startX;
                            const deltaTime = round(deltaX / (20 * zoom));
                            
                            if (deltaTime < initialDuration - MIN_CLIP_DURATION) { 
                               // Don't allow an extension past source start or before session zero.
                               const maxLeftExtension = Math.max(-initialClipStart, -initialStartTime);
                               const trimAmount = Math.max(maxLeftExtension, deltaTime);
                               
                               setTracks(prev => prev.map(t => 
                                t.id === track.id ? { 
                                  ...t, 
                                  startTime: round(initialStartTime + trimAmount),
                                  duration: round(initialDuration - trimAmount),
                                  clipStart: round(initialClipStart + trimAmount),
                                  fullDuration
                                  } : t
                                  ));
                                  showEditTooltip(moveEvent.clientX, moveEvent.clientY, initialStartTime + trimAmount);
                                  }
                                  };

                                  const handleUp = (upEvent) => {
                                  target.releasePointerCapture(upEvent.pointerId);
                                  target.removeEventListener('pointermove', handleMove);
                                  target.removeEventListener('pointerup', handleUp);
                                  setTracksWithHistory(prev => {
                                    if (editMode !== 'shuffle') return prev;
                                    const edited = prev.find(t => t.id === track.id);
                                    if (!edited) return prev;
                                    const laneKey = track.splitFrom || track.id;
                                    const oldEnd = initialStartTime + initialDuration;
                                    const newEnd = (edited.startTime || 0) + (edited.duration || 0);
                                    const shift = newEnd - oldEnd;
                                    return prev.map(t => t.id !== track.id && (t.splitFrom || t.id) === laneKey && (t.startTime || 0) >= oldEnd - 0.001 ? { ...t, startTime: Math.max(0, (t.startTime || 0) + shift) } : t);
                                  });
                                  hideEditTooltip();
                                  };

                                  target.addEventListener('pointermove', handleMove);
                                  target.addEventListener('pointerup', handleUp);
                                            }}
                                          >
                                            <div className="w-1 h-4 bg-white/50 group-hover/handle:bg-white rounded-full" />
                                          </div>

                                          {/* Right Trim Handle */}
                      <div 
                        className={cn("absolute right-0 w-4 z-20 group/handle flex justify-end items-center bg-black/20", 
                          (activeTool === 'trim' || activeTool === 'smart') ? "cursor-col-resize hover:bg-white/40" : "pointer-events-none opacity-0",
                          activeTool === 'smart' ? "top-[50%] bottom-0" : "top-0 bottom-0"
                        )}
                        onPointerDown={(e) => {
                          if (activeTool !== 'trim' && activeTool !== 'smart') return;
                          e.stopPropagation();
                          const target = e.currentTarget;
                          const startX = e.clientX;
                          const initialDuration = track.duration !== undefined ? track.duration : 40;
                          const initialClipStart = track.clipStart || 0;
                          const fullDuration = track.fullDuration || track.duration || 40;
                          
                          target.setPointerCapture(e.pointerId);
                          
                          const MIN_CLIP_DURATION_R = 0.001; // 1ms — surgical-precision trim floor
                          const roundR = (v) => Math.round(v * 1000) / 1000; // snap to 1ms to avoid float drift
                          const handleMove = (moveEvent) => {
                            const deltaX = moveEvent.clientX - startX;
                            const deltaTime = roundR(deltaX / (20 * zoom));
                            
                            if (-deltaTime < initialDuration - MIN_CLIP_DURATION_R) {
                               // Allow dragging right to restore the audio, up to its full duration
                               const maxRightTrim = fullDuration - (initialClipStart + initialDuration);
                               const trimAmount = Math.max(-maxRightTrim, -deltaTime); 
                               
                               setTracks(prev => prev.map(t => 
                                t.id === track.id ? { 
                                  ...t, 
                                  duration: roundR(initialDuration - trimAmount),
                                  fullDuration
                                  } : t
                                  ));
                                  showEditTooltip(moveEvent.clientX, moveEvent.clientY, (track.startTime || 0) + (initialDuration - trimAmount));
                                  }
                                  };

                                  const handleUp = (upEvent) => {
                                  target.releasePointerCapture(upEvent.pointerId);
                                  target.removeEventListener('pointermove', handleMove);
                                  target.removeEventListener('pointerup', handleUp);
                                  setTracksWithHistory(prev => {
                                    if (editMode !== 'shuffle') return prev;
                                    const edited = prev.find(t => t.id === track.id);
                                    if (!edited) return prev;
                                    const laneKey = track.splitFrom || track.id;
                                    const oldEnd = (track.startTime || 0) + initialDuration;
                                    const newEnd = (track.startTime || 0) + (edited.duration || 0);
                                    const shift = newEnd - oldEnd;
                                    return prev.map(t => t.id !== track.id && (t.splitFrom || t.id) === laneKey && (t.startTime || 0) >= oldEnd - 0.001 ? { ...t, startTime: Math.max(0, (t.startTime || 0) + shift) } : t);
                                  });
                                  hideEditTooltip();
                                  };
                          
                          target.addEventListener('pointermove', handleMove);
                          target.addEventListener('pointerup', handleUp);
                        }}
                      >
                        <div className="w-1 h-4 bg-white/50 group-hover/handle:bg-white rounded-full" />
                      </div>

                      <div className="absolute top-1 left-4 text-[10px] font-medium text-white/50 pointer-events-none flex items-center gap-1 truncate max-w-[90%]">
                        {(track.playlists || []).find(p => p.id === track.activePlaylistId)?.name || `${track.name} - Main`}
                        {(track.playlists || []).length > 0 && (
                          <span className="rounded bg-black/40 px-1 text-[9px] text-white/60">
                            {(track.playlists || []).length} takes
                          </span>
                        )}
                        {track.locked && <Link2 className="w-3 h-3 text-red-400" />}
                        {track.elasticAudio && <Activity className="w-3 h-3 text-blue-400" />}
                      </div>
                      
                      {/* Fade In/Out Overlays & Handles */}
                      <div 
                        className="absolute top-0 bottom-0 left-0 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none"
                        style={{ width: `${(track.fadeIn || 0) * 100}%` }}
                      />
                      {(activeTool === 'fade' || activeTool === 'smart') && (
                        <div className={cn("absolute w-6 hover:bg-foreground/10 flex justify-center group z-20 pointer-events-auto",
                            activeTool === 'smart' ? "top-0 bottom-[50%] items-start cursor-crosshair" : "top-0 bottom-0 items-center cursor-ew-resize"
                          )}
                          style={{ left: `calc(${(track.fadeIn || 0) * 100}% - 12px)` }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            const target = e.currentTarget;
                            const container = target.parentElement;
                            const rect = container.getBoundingClientRect();
                            target.setPointerCapture(e.pointerId);
                            
                            const handleMove = (moveEvent) => {
                              const currentX = Math.max(0, Math.min(1 - (track.fadeOut || 0), (moveEvent.clientX - rect.left) / rect.width));
                              target.style.left = `calc(${currentX * 100}% - 12px)`;
                              if (target.previousElementSibling) {
                                target.previousElementSibling.style.width = `${currentX * 100}%`;
                              }
                              target.dataset.newFade = currentX;
                            };
                            
                            const handleUp = (upEvent) => {
                              target.releasePointerCapture(upEvent.pointerId);
                              target.removeEventListener('pointermove', handleMove);
                              target.removeEventListener('pointerup', handleUp);
                              const newFadeStr = target.dataset.newFade;
                              if (newFadeStr !== undefined) {
                                setTracksWithHistory(prev => prev.map(t => t.id === track.id ? { ...t, fadeIn: parseFloat(newFadeStr) } : t));
                                delete target.dataset.newFade;
                              }
                            };
                            
                            target.addEventListener('pointermove', handleMove);
                            target.addEventListener('pointerup', handleUp);
                          }}
                        >
                          <div className={cn("bg-white/50 group-hover:bg-white transition-colors shadow-sm",
                            activeTool === 'smart' ? "w-2 h-2 mt-1 rounded-sm border border-black/50" : "w-1 h-6 rounded-full"
                          )} />
                        </div>
                      )}

                      <div className="absolute top-0 bottom-0 right-0 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" style={{ width: `${(track.fadeOut || 0) * 100}%` }} />
                      {(activeTool === 'fade' || activeTool === 'smart') && (
                        <div className={cn("absolute w-6 hover:bg-foreground/10 flex justify-center group z-20 pointer-events-auto", activeTool === 'smart' ? "top-0 bottom-[50%] items-start cursor-crosshair" : "top-0 bottom-0 items-center cursor-ew-resize")}
                          style={{ right: `calc(${(track.fadeOut || 0) * 100}% - 12px)` }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            const target = e.currentTarget;
                            const container = target.parentElement;
                            const rect = container.getBoundingClientRect();
                            target.setPointerCapture(e.pointerId);
                            const handleMove = (moveEvent) => {
                              const currentX = Math.max(0, Math.min(1 - (track.fadeIn || 0), 1 - ((moveEvent.clientX - rect.left) / rect.width)));
                              target.style.right = `calc(${currentX * 100}% - 12px)`;
                              if (target.previousElementSibling) target.previousElementSibling.style.width = `${currentX * 100}%`;
                              target.dataset.newFade = currentX;
                            };
                            const handleUp = (upEvent) => {
                              target.releasePointerCapture(upEvent.pointerId);
                              target.removeEventListener('pointermove', handleMove);
                              target.removeEventListener('pointerup', handleUp);
                              if (target.dataset.newFade !== undefined) {
                                setTracksWithHistory(prev => prev.map(t => t.id === track.id ? { ...t, fadeOut: parseFloat(target.dataset.newFade) } : t));
                                delete target.dataset.newFade;
                              }
                            };
                            target.addEventListener('pointermove', handleMove);
                            target.addEventListener('pointerup', handleUp);
                          }}
                        >
                          <div className={cn("bg-white/50 group-hover:bg-white transition-colors shadow-sm", activeTool === 'smart' ? "w-2 h-2 mt-1 rounded-sm border border-black/50" : "w-1 h-6 rounded-full")} />
                        </div>
                      )}

                      {/* Pro Tools-style Clip Gain Line — drag to adjust clip gain independently */}
                      <ClipGainLine
                        clipGain={track.clipGain || 0}
                        activeTool={activeTool}
                        onCommit={(newGain) => setTracksWithHistory(prev => prev.map(t => t.id === track.id ? { ...t, clipGain: newGain } : t))}
                      />

                      <div data-testid={`studio-waveform-${track.id}`} className={cn("absolute overflow-hidden pointer-events-none", track.showAutomation ? "top-6 bottom-16" : "top-4 bottom-2")} style={{ left: 0, right: 0 }}>
                        <div style={{ position: 'absolute', inset: 0 }}>
                          {track.waveform?.length > 0 ? (((!visibleWaveformLanes || visibleWaveformLanes.has(lanePrimary.id) || selectedTrackIds.includes(track.id) || draggedTrackId !== null) && studioClipWaveformVisible(track, zoom, rulerViewport, selectedTrackIds.includes(track.id))) ? <TrackWaveformSVG track={track} cropToClip displayWidth={(track.duration ?? 40) * 20 * zoom} /> : null) : <span className="text-xs text-muted-foreground px-2">Waveform unavailable</span>}
                          {waveformDetail?.id === track.id && waveformDetail.url === track.audioUrl && waveformDetail.zoom === zoom && waveformDetail.clipStart === (track.clipStart || 0) && waveformDetail.clipDuration === track.duration && !isPlaying && !isRecording && selectedTrackIds.length === 1 && selectedTrackIds[0] === track.id && (
                            <div className="absolute inset-y-0 bg-background" style={{ left: (waveformDetail.startTime - (track.clipStart || 0)) * 20 * zoom, width: waveformDetail.duration * 20 * zoom }}>
                              <TrackWaveformSVG track={{ waveform: waveformDetail.waveform, color: track.color }} />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    ) : null;
                  })}
                </div>
              ))}
            </div>

            {/* Playhead */}
            <div ref={playheadRef} className="absolute top-0 bottom-0 w-[2px] -ml-[1px] bg-primary z-50 pointer-events-none group shadow-[0_0_10px_rgba(var(--primary),0.8)]" style={{ left: `${currentTimeRef.current * 20 * zoom}px` }}>
              <div className="absolute top-0 -translate-x-1/2 w-4 h-4 bg-primary rounded-b flex items-center justify-center cursor-ew-resize pointer-events-auto hover:bg-primary/90 shadow-md"><div className="w-0.5 h-2 bg-background/80 rounded-full" /></div>
            </div>
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* Plugin Rack Panel (collapsible, sits between workspace and mixer) */}
      <Suspense fallback={null}>
      <PluginRack
        open={showPluginRack}
        onToggle={() => setShowPluginRack(!showPluginRack)}
        trackName={fxTarget === 'master' ? 'Master Bus' : selectedPluginTrack?.name}
        isMaster={fxTarget === 'master'}
        tracks={tracks}
        plugins={fxTarget === 'master' ? masterFx : selectedPluginTrack && getTrackEffects(selectedPluginTrack)}
        onPluginsChange={handlePluginsChange}
        onTargetChange={(target) => setFxTarget(target)}
        onTuneVocal={selectedPluginTrack?.audioUrl ? handleTuneVocal : undefined}
        isTuningVocal={isTuningVocal}
        tuningDisabled={isPlaying || isRecording}
        songKey={songKey}
        onVoiceMatch={openVoiceMatch}
      />
      {voiceMatch && voiceMatch.owner === user?.id && (
        <VoiceMatchDialog
          owner={voiceMatch.owner}
          take={voiceMatch.take}
          initialMode={voiceMatch.initialMode}
          onClose={() => setVoiceMatch(null)}
          onAdd={addVoiceMatchTrack}
        />
      )}
      </Suspense>

      {/* Bottom Mixer / Status Bar */}
      <div style={isMobile ? {display:"none"} : undefined} className="relative z-10 mx-2 mb-[4.5rem] mt-2 hidden md:flex min-h-[2.75rem] shrink-0 flex-wrap items-center justify-between gap-2 overflow-hidden rounded-2xl border border-foreground/10 bg-foreground/[0.04] px-3 py-2 text-xs text-muted-foreground shadow-[0_8px_32px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_0_rgba(255,255,255,0.06)] backdrop-blur-xl sm:mx-3 sm:mb-3 sm:mt-3 sm:px-4 lg:mb-3">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <Button variant="ghost" size="sm" onClick={() => setShowMixerPanel(!showMixerPanel)} className={cn("ui-hover min-h-11 rounded-xl text-xs gap-1.5", showMixerPanel && "bg-secondary text-foreground")}>
            <SlidersHorizontal className="w-3 h-3" /> Mixer
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setShowPluginRack(!showPluginRack)} className={cn("ui-hover min-h-11 rounded-xl text-xs gap-1.5 transition-colors", showPluginRack && "bg-secondary text-foreground")}>
            <SlidersHorizontal className="w-3 h-3" /> Plugins
          </Button>
          <div className="hidden md:flex items-center gap-2 border-l border-r border-border/50 px-3 mx-1" title="Master Output Level (Scales all track volumes)">
            <span className="text-[10px] font-bold text-muted-foreground uppercase mr-1">Master</span>
            <Volume2 className="w-3 h-3 text-muted-foreground" />
            <Slider 
              value={[masterVolume]} 
              max={100} 
              step={1} 
              onValueChange={(val) => setMasterVolume(val[0])}
              className="w-20"
            />
            <span className="w-7 text-right font-mono text-[10px]">{masterVolume}%</span>
          </div>
          <span className="flex items-center gap-1.5 shrink-0"><Layers className="w-3.5 h-3.5" /> {allStudioLanes.length} Tracks</span>
          <NudgeValueSelector nudgeValue={nudgeValue} setNudgeValue={setNudgeValue} bpm={bpm} sampleRate={audioSettings.sampleRate} />
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <span className="flex items-center gap-1.5">
            <Circle className={cn("w-2.5 h-2.5", isRecording ? "fill-red-500 text-red-500 animate-pulse" : isPlaying ? "fill-primary text-primary" : "fill-foreground text-foreground")} />
            {isRecording ? "Recording" : isPlaying ? "Playing" : "Stopped"}
          </span>
          <div className="hidden sm:flex items-center gap-3 border-l border-border/50 pl-3">
            <CpuMeter />
          </div>
        </div>
      </div>

      {pianoRollTrackId && tracks.find(t => t.id === pianoRollTrackId) && (
        <PianoRoll
          track={tracks.find(t => t.id === pianoRollTrackId)}
          onClose={() => setPianoRollTrackId(null)}
          onChange={(midiNotes) => setTracks(prev => prev.map(t => t.id === pianoRollTrackId ? { ...t, midiNotes } : t))}
          onCommit={() => pushToHistory(tracksRef.current)}
        />
      )}

      <Suspense fallback={null}>
      <MixerPanel
        show={showMixerPanel}
        onClose={() => setShowMixerPanel(false)}
        tracks={mixerLanes}
        masterVolume={masterVolume}
        setMasterVolume={setMasterVolume}
        updateVolume={updateVolume}
        toggleMute={toggleMute}
        toggleSolo={toggleSolo}
        updateTrack={updateAutomatableTrack}
        onCommitTrack={() => pushToHistory(tracksRef.current)}
        onOpenFX={openTrackFx}
        onOpenMasterFX={openMasterFx}
        masterFx={masterFx}
        fxTarget={showPluginRack ? fxTarget : null}
        isPlaying={isPlaying}
        mixEngineRef={mixEngineRef}
        currentTimeRef={currentTimeRef}
      />
      </Suspense>

      <HardwarePreferencesDialog 
        open={showPreferencesDialog} 
        onOpenChange={setShowPreferencesDialog} 
        hardware={hardware} 
        audioSettings={audioSettings}
        setAudioSettings={setAudioSettings}
        onRefreshMidi={async () => {
          setHardware(prev => ({...prev, refreshingMidi: true}));
          try {
            if (navigator.requestMIDIAccess) {
              const access = await navigator.requestMIDIAccess({ sysex: false });
              setHardware(prev => ({...prev, midi: access.inputs.size > 0, refreshingMidi: false}));
            } else {
              setHardware(prev => ({...prev, refreshingMidi: false}));
            }
          } catch {
            setHardware(prev => ({...prev, refreshingMidi: false}));
          }
        }}
      />

      <KeyboardShortcutsDialog open={showShortcutsDialog} onOpenChange={setShowShortcutsDialog} />

      <StudioExtras 
        showQuickMemo={showQuickMemo} setShowQuickMemo={setShowQuickMemo}
        showImportDialog={showImportDialog} setShowImportDialog={setShowImportDialog}
        handleFileChange={(e) => {
          handleFileChange(e);
          setShowImportDialog(false);
        }}
        showMilestones={showMilestones} setShowMilestones={setShowMilestones}
        projectId={roomId || "local_studio"}
      />

      <StudioDialogs
        creatingTrack={creatingTrack} setCreatingTrack={setCreatingTrack}
        newTrackName={newTrackName} setNewTrackName={setNewTrackName}
        newTrackType={newTrackType} setNewTrackType={setNewTrackType}
        newTrackCount={newTrackCount} setNewTrackCount={setNewTrackCount}
        newTrackInstrument={newTrackInstrument} setNewTrackInstrument={setNewTrackInstrument}
        newTrackMidiChannel={newTrackMidiChannel} setNewTrackMidiChannel={setNewTrackMidiChannel}
        handleCreateTrackConfirm={handleCreateTrackConfirm}
        renamingTrack={renamingTrack} setRenamingTrack={setRenamingTrack}
        setTracksWithHistory={setTracksWithHistory}
        pendingTimeSignature={pendingTimeSignature} setPendingTimeSignature={setPendingTimeSignature} setTimeSignature={setTimeSignature}
        pendingSongKey={pendingSongKey} setPendingSongKey={setPendingSongKey} setSongKey={setSongKey}
      />

      <ExportPurchaseDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        format={exportFormat}
        tracks={tracks}
        projectName={projectName}
        mixOptions={{ masterVolume, masterFx, spectralPitch:spectralEnabled }}
      />

      {/* Precision editing tooltip — DOM-direct, no re-renders */}
      <div
        ref={editTooltipRef}
        className="fixed z-[200] pointer-events-none bg-primary text-primary-foreground text-xs font-mono px-2 py-1 rounded-md shadow-lg opacity-0 transition-opacity duration-150"
        style={{ top: 0, left: 0 }}
      />

      {/* Pro Tools-style count-in overlay — shows 1-bar count before recording */}
      <CountInIndicator
        active={countInActive}
        beatsPerBar={parseInt(timeSignature.split('/')[0]) || 4}
        bpm={bpm}
        onComplete={handleCountInComplete}
      />

      {/* Pro Tools-style Spot dialog — type exact timecode to position a clip */}
      <SpotDialog
        open={spotDialogOpen}
        onOpenChange={setSpotDialogOpen}
        clip={spotClip}
        bpm={bpm}
        timeSignature={timeSignature}
        onSpot={(timeInSeconds) => {
          if (spotClip) {
            setTracksWithHistory(prev => prev.map(t => t.id === spotClip.id ? { ...t, startTime: Math.max(0, timeInSeconds) } : t));
            toast.success(`Moved "${spotClip.name}" to ${timeInSeconds.toFixed(3)}s`);
            sounds.nav();
          }
        }}
      />

      {/* Pro Tools-style Big Counter overlay */}
      <BigCounter
        open={showBigCounter}
        onToggle={setShowBigCounter}
        currentTimeRef={currentTimeRef}
        isRecording={isRecording}
        bpm={bpm}
        sampleRate={audioSettings.sampleRate}
      />

      {/* Pro Tools-style AudioSuite — offline clip processing */}
      <Suspense fallback={null}>
      <AudioSuiteDialog
        open={showAudioSuite}
        onOpenChange={setShowAudioSuite}
        track={tracks.find(t => selectedTrackIds.includes(t.id))}
        onProcess={({ audioUrl, waveform, duration }) => {
          const track = tracks.find(t => selectedTrackIds.includes(t.id));
          if (!track) return;
          // Keep the previous source available to sibling clips and Undo history.
          setTracksWithHistory(prev => prev.map(t => t.id === track.id ? { ...t, audioUrl, waveform, duration, fullDuration: duration, clipStart: 0 } : t));
        }}
      />
      </Suspense>

      {/* Pro Tools-style Fade Presets — apply preset fade curves */}
      <FadePresetsDialog
        open={showFadePresets}
        onOpenChange={setShowFadePresets}
        tracks={tracks}
        selectedTrackIds={selectedTrackIds}
        onApply={(fadeIn, fadeOut, preset) => {
          setTracksWithHistory(prev => prev.map(t => selectedTrackIds.includes(t.id) ? { ...t, fadeIn, fadeOut, fadePreset: preset } : t));
          toast.success(`Fade preset applied to ${selectedTrackIds.length} clip${selectedTrackIds.length > 1 ? 's' : ''}`);
        }}
      />

      {/* Pro Tools-style Beat Detective — transient detection + quantize */}
      <Suspense fallback={null}>
      <BeatDetectiveDialog
        open={showBeatDetective}
        onOpenChange={setShowBeatDetective}
        track={tracks.find(t => selectedTrackIds.includes(t.id))}
        bpm={bpm}
        timeSignature={timeSignature}
        gridSize={gridSize}
        onQuantize={(quantizedHits) => {
          const track = tracks.find(t => selectedTrackIds.includes(t.id));
          if (!track) return;
          toast.info(`${quantizedHits.length} hits quantized — markers placed on timeline`);
          quantizedHits.forEach((time, i) => {
            window.dispatchEvent(new CustomEvent('studio-add-marker', { detail: { time, name: `BD ${i + 1}` } }));
          });
        }}
      />
      </Suspense>

      {/* Pro Tools-style Track Commit — render track to audio */}
      <TrackCommitDialog
        spectralPitch={spectralEnabled}
        open={showCommitDialog}
        onOpenChange={setShowCommitDialog}
        track={tracks.find(t => selectedTrackIds.includes(t.id))}
        onCommit={(newAudioUrl, result, original) => {
          if (!studioMountedRef.current || !tracksRef.current.includes(original)) return false;
          // Keep the previous source available to sibling clips and Undo history.
          setTracksWithHistory(prev => prev.map(t => t === original ? committedStudioTrack(t,newAudioUrl,result) : t));
          return true;
        }}
      />

      {/* Persistent phone transport: core recording actions stay reachable. */}
      <div className="studio-mobile-transport fixed bottom-0 left-0 right-0 z-50 border-t border-foreground/10 bg-studio-bar/95 px-3 pt-2 backdrop-blur-xl md:hidden"
        style={{ display:isMobile?"block":"none",paddingBottom:"max(env(safe-area-inset-bottom), 10px)" }} aria-label="Mobile Studio transport">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2">
          <button type="button" onClick={() => stop()} className="flex min-h-12 min-w-12 items-center justify-center rounded-xl bg-studio-raised" aria-label="Stop"><Square className="h-5 w-5"/></button>
          <button type="button" onClick={() => togglePlay()} disabled={mobileTakeFinalizing} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-studio-raised font-semibold disabled:opacity-40" aria-label={isPlaying ? "Pause" : "Play"}>{isPlaying ? <Pause className="h-5 w-5"/> : <Play className="h-5 w-5"/>}{isPlaying ? "Pause" : "Play"}</button>
          <button type="button" onClick={toggleRecord} disabled={!canEditProject || mobileTakeFinalizing} className={cn("studio-mobile-record-button flex min-h-14 flex-[1.2] items-center justify-center gap-2 rounded-2xl font-bold text-white disabled:opacity-40", isRecording ? "bg-red-700" : "bg-red-600")} aria-label={isRecording ? "Stop recording" : "Record"}><Circle className="h-5 w-5 fill-current"/>{isRecording ? "Finish" : "Record"}</button>
          <button type="button" onClick={handleSave} disabled={isRecording || mobileTakeFinalizing || mobileHandoffSaving || studioCloudSaving || !canEditProject} className="flex min-h-12 min-w-12 items-center justify-center rounded-xl bg-studio-raised disabled:opacity-40" aria-label={studioCloudSaving ? "Saving session" : "Save session"}>{studioCloudSaving ? <Loader2 className="h-5 w-5 animate-spin"/> : <Save className="h-5 w-5"/>}</button>
        </div>
      </div>
    </div>
  );
}