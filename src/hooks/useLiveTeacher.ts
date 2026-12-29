import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveSyllabusContext,
  GradeLevel,
  RobotEmotion,
  TeachingAction,
  TeachingLanguage,
} from '../types/classroom';
import { teacherVoiceEngine } from '../lib/voiceEngine';

export type LiveConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';

export interface StartLiveOptions {
  withCamera?: boolean;
  facingMode?: 'user' | 'environment';
  cameraOptional?: boolean;
}

export interface LiveDialogueEntry {
  id: string;
  speaker: 'student' | 'teacher';
  text: string;
}

export interface UseLiveTeacherOptions {
  studentName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  currentTopic?: string;
  syllabusContext?: ActiveSyllabusContext;
  hasStudentId?: boolean;
  studentMeta?: {
    age?: number;
    schoolName?: string;
    city?: string;
    state?: string;
    studentIdCode?: string;
  };
  onAudioAmplitude: (amp: number) => void;
  onWhiteboardActions: (actions: TeachingAction[]) => void;
  onTeacherSpeakingChange?: (speaking: boolean) => void;
  onTeacherEmotion?: (emotion: RobotEmotion) => void;
  onUserTranscript?: (text: string) => void;
  onTeacherTranscript?: (text: string) => void;
  onFallbackRequested?: (reason: string, hadConversation: boolean) => void;
}

export interface UseLiveTeacherResult {
  status: LiveConnectionStatus;
  isLive: boolean;
  isTeacherSpeaking: boolean;
  isStudentSpeaking: boolean;
  callDurationSec: number;
  micMuted: boolean;
  micLevel: number;
  cameraEnabled: boolean;
  cameraLoading: boolean;
  cameraFacingMode: 'user' | 'environment';
  cameraStream: MediaStream | null;
  liveInputText: string;
  liveOutputText: string;
  liveDialogue: LiveDialogueEntry[];
  liveError: string | null;
  startLive: (opts?: StartLiveOptions) => Promise<void>;
  stopLive: () => void;
  toggleMicMute: () => void;
  toggleCamera: (preferredFacing?: 'user' | 'environment') => Promise<void>;
  flipCamera: () => Promise<void>;
  sendLiveText: (text: string) => boolean;
  clearLiveError: () => void;
}

const LIVE_READY_TIMEOUT_MS = 10000;
const BARGE_IN_RMS_THRESHOLD = 0.044;
const BARGE_IN_HOLD_MS = 1800;
const STUDENT_SPEECH_RMS_THRESHOLD = 0.022;
const WS_HEARTBEAT_INTERVAL_MS = 8000;
const WS_STALL_TIMEOUT_MS = 22000;
const WS_RECONNECTING_TIMEOUT_MS = 16000;
const WS_MAX_BUFFERED_BYTES = 96 * 1024;
const WS_VIDEO_MAX_BUFFERED_BYTES = 48 * 1024;
const MAX_WS_RECONNECTS = 3;

function buildContextSignature(opts: UseLiveTeacherOptions): string {
  return [
    opts.studentName || '',
    opts.gradeLevel || '',
    opts.language || '',
    opts.currentTopic || '',
    opts.hasStudentId ? 'id1' : 'id0',
    opts.studentMeta?.studentIdCode || '',
    opts.syllabusContext?.syllabusTitle || '',
    opts.syllabusContext?.chapterTitle || '',
  ].join('|');
}

function downsampleTo16kInt16(float32: Float32Array, inputSampleRate: number): Int16Array {
  if (inputSampleRate === 16000) {
    const out = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / 16000;
  const outLen = Math.max(1, Math.floor(float32.length / ratio));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = float32[idx] ?? 0;
    const s1 = float32[Math.min(float32.length - 1, idx + 1)] ?? s0;
    const interpolated = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
    out[i] = interpolated < 0 ? interpolated * 0x8000 : interpolated * 0x7fff;
  }
  return out;
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = '';
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function useLiveTeacher(options: UseLiveTeacherOptions): UseLiveTeacherResult {
  const [status, setStatus] = useState<LiveConnectionStatus>('idle');
  const [isTeacherSpeaking, setIsTeacherSpeaking] = useState(false);
  const [isStudentSpeaking, setIsStudentSpeaking] = useState(false);
  const [callDurationSec, setCallDurationSec] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [liveInputText, setLiveInputText] = useState('');
  const [liveOutputText, setLiveOutputText] = useState('');
  const [liveDialogue, setLiveDialogue] = useState<LiveDialogueEntry[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const micSourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const silentSinkRef = useRef<GainNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const deviceChangeHandlerRef = useRef<(() => void) | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const ampRafRef = useRef<number>(0);
  const readyTimeoutRef = useRef<number>(0);
  const heartbeatIntervalRef = useRef<number>(0);
  const wsReconnectTimerRef = useRef<number>(0);
  const wsReconnectAttemptsRef = useRef<number>(0);
  const bargeInUntilRef = useRef<number>(0);
  const studentSpeakHoldRef = useRef<number>(0);

  const camStreamRef = useRef<MediaStream | null>(null);
  const camVideoElRef = useRef<HTMLVideoElement | null>(null);
  const camCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const camIntervalRef = useRef<number>(0);
  const camInitTimerRef = useRef<number>(0);
  const camFacingRef = useRef<'user' | 'environment'>('user');
  const cameraStartedForCallRef = useRef<boolean>(false);
  const activeStartOptsRef = useRef<StartLiveOptions | undefined>(undefined);
  const lastPongAtRef = useRef<number>(0);
  const reconnectingSinceRef = useRef<number>(0);
  const lastSourceEndAtRef = useRef<number>(0);
  const sourceWatchTimersRef = useRef<Set<number>>(new Set());
  const liveInputBufRef = useRef<string>('');
  const liveOutputBufRef = useRef<string>('');
  const visibilityHandlerRef = useRef<(() => void) | null>(null);

  const micMutedRef = useRef(micMuted);
  const isLiveRef = useRef(false);
  const isReadyRef = useRef(false);
  const hadConversationRef = useRef(false);
  const userStoppedRef = useRef(false);
  const fallbackSentRef = useRef(false);
  const outputTurnResetRef = useRef(false);
  const inputTurnResetRef = useRef(false);
  const lastContextSigRef = useRef('');
  const liveDialogueRef = useRef<LiveDialogueEntry[]>([]);
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  // Live call duration ticker while connected
  useEffect(() => {
    if (status !== 'connected') {
      setCallDurationSec(0);
      return;
    }
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setCallDurationSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const upsertLiveDialogue = useCallback((speaker: 'student' | 'teacher', fullText: string, startNew: boolean) => {
    const cleaned = fullText.trim();
    if (!cleaned) return;
    setLiveDialogue((prev) => {
      const last = prev[prev.length - 1];
      let next: LiveDialogueEntry[];
      if (!startNew && last && last.speaker === speaker) {
        next = [...prev.slice(0, -1), { ...last, text: cleaned }];
      } else {
        next = [
          ...prev.slice(-11),
          { id: `${speaker}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, speaker, text: cleaned },
        ];
      }
      liveDialogueRef.current = next;
      return next;
    });
  }, []);

  const stopPlaybackQueue = useCallback(() => {
    for (const timerId of sourceWatchTimersRef.current) {
      window.clearTimeout(timerId);
    }
    sourceWatchTimersRef.current.clear();
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current.clear();
    lastSourceEndAtRef.current = 0;
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsTeacherSpeaking(false);
    optionsRef.current.onTeacherSpeakingChange?.(false);
    optionsRef.current.onAudioAmplitude(0);
  }, []);

  const stopCameraInternal = useCallback(() => {
    window.clearTimeout(camInitTimerRef.current);
    camInitTimerRef.current = 0;
    window.clearInterval(camIntervalRef.current);
    camIntervalRef.current = 0;
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      camStreamRef.current = null;
    }
    if (camVideoElRef.current) {
      camVideoElRef.current.srcObject = null;
      camVideoElRef.current = null;
    }
    setCameraStream(null);
    setCameraEnabled(false);
  }, []);

  const cleanupAll = useCallback(() => {
    isLiveRef.current = false;
    isReadyRef.current = false;
    cameraStartedForCallRef.current = false;
    wsReconnectAttemptsRef.current = 0;
    reconnectingSinceRef.current = 0;
    lastPongAtRef.current = 0;
    lastContextSigRef.current = '';
    window.clearTimeout(readyTimeoutRef.current);
    readyTimeoutRef.current = 0;
    window.clearTimeout(wsReconnectTimerRef.current);
    wsReconnectTimerRef.current = 0;
    window.clearInterval(heartbeatIntervalRef.current);
    heartbeatIntervalRef.current = 0;
    if (visibilityHandlerRef.current && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', visibilityHandlerRef.current);
      visibilityHandlerRef.current = null;
    }
    cancelAnimationFrame(ampRafRef.current);
    stopPlaybackQueue();
    stopCameraInternal();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (micSourceNodeRef.current) {
      try {
        micSourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceNodeRef.current = null;
    }

    if (silentSinkRef.current) {
      try {
        silentSinkRef.current.disconnect();
      } catch {
        // ignore
      }
      silentSinkRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (deviceChangeHandlerRef.current && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        navigator.mediaDevices.removeEventListener('devicechange', deviceChangeHandlerRef.current);
      } catch {
        // ignore if removeEventListener is unavailable
      }
      deviceChangeHandlerRef.current = null;
    }

    const inputCtx = inputCtxRef.current;
    const outputCtx = outputCtxRef.current;
    inputCtxRef.current = null;
    outputCtxRef.current = null;
    outputAnalyserRef.current = null;
    if (inputCtx) {
      void inputCtx.close().catch(() => {});
    }
    if (outputCtx && outputCtx !== inputCtx) {
      void outputCtx.close().catch(() => {});
    }

    try {
      const nav = navigator as Navigator & { audioSession?: { type?: string } };
      if (nav.audioSession && typeof nav.audioSession.type === 'string') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // ignore on browsers without audioSession
    }

    if (wsRef.current) {
      const closingWs = wsRef.current;
      wsRef.current = null;
      closingWs.onopen = null;
      closingWs.onmessage = null;
      closingWs.onerror = null;
      closingWs.onclose = null;
      try {
        if (closingWs.readyState === WebSocket.OPEN) {
          closingWs.send(JSON.stringify({ type: 'live:stop' }));
        }
        closingWs.close();
      } catch {
        // ignore
      }
    }

    setMicLevel(0);
    setIsStudentSpeaking(false);
    setIsTeacherSpeaking(false);
    optionsRef.current.onTeacherSpeakingChange?.(false);
    optionsRef.current.onAudioAmplitude(0);
  }, [stopCameraInternal, stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      userStoppedRef.current = true;
      cleanupAll();
    };
  }, [cleanupAll]);

  // Dynamically update Professor Nova's language/grade/syllabus context mid-call ONLY when values genuinely change
  useEffect(() => {
    const ws = wsRef.current;
    if (status !== 'connected' || !isReadyRef.current || !ws || ws.readyState !== WebSocket.OPEN) {
      return;
    }
    const nextSig = buildContextSignature(options);
    if (!lastContextSigRef.current) {
      lastContextSigRef.current = nextSig;
      return;
    }
    if (nextSig === lastContextSigRef.current) {
      return;
    }
    lastContextSigRef.current = nextSig;
    ws.send(
      JSON.stringify({
        type: 'live:update_context',
        studentName: options.studentName,
        gradeLevel: options.gradeLevel,
        language: options.language,
        topic: options.currentTopic,
        syllabusContext: options.syllabusContext,
        hasStudentId: Boolean(options.hasStudentId),
        studentMeta: options.studentMeta,
      })
    );
  }, [
    status,
    options.language,
    options.gradeLevel,
    options.studentName,
    options.currentTopic,
    options.syllabusContext,
    options.hasStudentId,
    options.studentMeta,
  ]);

  const schedulePcm24kChunk = useCallback((base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    const analyser = outputAnalyserRef.current;
    if (!outCtx || !analyser || outCtx.state === 'closed') return;

    if ((outCtx.state as string) === 'suspended' || (outCtx.state as string) === 'interrupted') {
      void outCtx.resume().catch(() => {});
    }

    const floatSamples = base64Pcm24kToFloat32(base64Audio);
    if (floatSamples.length === 0) return;

    // Priority #1: Live Teacher voice owns the speakers — silence any background TTS or browser speech immediately
    teacherVoiceEngine.stop();

    const buffer = outCtx.createBuffer(1, floatSamples.length, 24000);
    buffer.getChannelData(0).set(floatSamples);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);

    const now = outCtx.currentTime;
    // Prevent audio scheduling drift if the browser briefly suspended AudioContext while chunks arrived
    if (nextStartTimeRef.current < now || nextStartTimeRef.current > now + 4.0) {
      nextStartTimeRef.current = now + 0.015;
    }
    const startAt = Math.max(now + 0.012, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;
    const expectedEndWallMs = Date.now() + Math.max(0, (nextStartTimeRef.current - now) * 1000);
    lastSourceEndAtRef.current = Math.max(lastSourceEndAtRef.current, expectedEndWallMs);

    activeSourcesRef.current.add(source);
    setIsTeacherSpeaking(true);
    optionsRef.current.onTeacherSpeakingChange?.(true);

    let cleanedUp = false;
    let safetyTimer = 0;
    const finishSource = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      window.clearTimeout(safetyTimer);
      sourceWatchTimersRef.current.delete(safetyTimer);
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        lastSourceEndAtRef.current = 0;
        setIsTeacherSpeaking(false);
        optionsRef.current.onTeacherSpeakingChange?.(false);
        optionsRef.current.onAudioAmplitude(0);
      }
    };

    // Mobile Chrome/Safari safety guard: if source.onended never fires after an OS interruption, never lock the mic!
    const waitMs = Math.max(400, Math.ceil(((startAt - now) + buffer.duration + 1.1) * 1000));
    safetyTimer = window.setTimeout(finishSource, waitMs);
    sourceWatchTimersRef.current.add(safetyTimer);

    source.onended = finishSource;
    try {
      source.start(startAt);
    } catch {
      finishSource();
    }
  }, []);

  const startCameraWithFacing = useCallback(
    async (facing: 'user' | 'environment', silentIfUnavailable = false) => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!silentIfUnavailable) {
          setLiveError(
            optionsRef.current.language === 'Hindi'
              ? 'इस ब्राउज़र में लाइव कैमरा सपोर्ट नहीं है।'
              : 'Live camera is not supported in this browser.'
          );
        }
        return;
      }

      const hadActiveCamera = Boolean(camStreamRef.current);
      stopCameraInternal();
      setCameraLoading(true);
      setLiveError(null);

      // Give mobile camera hardware a brief moment to release before switching lenses
      if (hadActiveCamera) {
        await new Promise((resolve) => window.setTimeout(resolve, 140));
      }

      try {
        let stream: MediaStream | null = null;
        const attempts: MediaStreamConstraints[] = [
          {
            video: {
              facingMode: { ideal: facing },
              width: { ideal: 960 },
              height: { ideal: 720 },
            },
            audio: false,
          },
          {
            video: { facingMode: facing },
            audio: false,
          },
          {
            video: true,
            audio: false,
          },
        ];

        let lastErr: unknown = null;
        for (const constraints of attempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            break;
          } catch (attemptErr) {
            lastErr = attemptErr;
            // If user explicitly denied permission, do not re-prompt repeatedly
            if (attemptErr instanceof DOMException && attemptErr.name === 'NotAllowedError') {
              throw attemptErr;
            }
          }
        }

        if (!stream) {
          throw lastErr || new Error('Unable to open camera.');
        }

        camFacingRef.current = facing;
        setCameraFacingMode(facing);
        camStreamRef.current = stream;
        setCameraStream(stream);
        setCameraEnabled(true);
        setCameraLoading(false);

        const videoEl = document.createElement('video');
        videoEl.srcObject = stream;
        videoEl.autoplay = true;
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.setAttribute('playsinline', '');
        videoEl.setAttribute('muted', '');
        try {
          await videoEl.play();
        } catch {
          // Video stream is still rendered inside StudentCameraPreview
        }
        camVideoElRef.current = videoEl;

        // Compact, clear notebook resolution keeps bandwidth low so Live voice never stalls or drops
        const canvas = camCanvasRef.current || document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 384;
        camCanvasRef.current = canvas;

        // Release camera cleanly instead of leaving a frozen frame if hardware/OS disconnects the track
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            if (camStreamRef.current === stream) {
              stopCameraInternal();
            }
          };
        }

        // Send an initial frame once decoded, then stream cleanly every 1.8s with backpressure protection
        const sendFrame = () => {
          const ws = wsRef.current;
          const v = camVideoElRef.current;
          if (!ws || ws.readyState !== WebSocket.OPEN || !isReadyRef.current || !v) return;
          if (v.paused) {
            void v.play().catch(() => {});
          }
          if (ws.bufferedAmount > WS_VIDEO_MAX_BUFFERED_BYTES) return;
          if (v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.64);
          const commaIdx = dataUrl.indexOf(',');
          if (commaIdx > 0) {
            try {
              ws.send(JSON.stringify({ type: 'live:video', data: dataUrl.slice(commaIdx + 1) }));
            } catch {
              // ignore transient video frame send glitch
            }
          }
        };

        camInitTimerRef.current = window.setTimeout(sendFrame, 500);
        camIntervalRef.current = window.setInterval(sendFrame, 1800);
      } catch (err) {
        setCameraLoading(false);
        stopCameraInternal();
        if (!silentIfUnavailable) {
          const errName = err instanceof DOMException ? err.name : '';
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            setLiveError(
              optionsRef.current.language === 'Hindi'
                ? 'कैमरा अनुमति ब्लॉक है — कृपया ब्राउज़र में Camera Allow करें और फिर कोशिश करें।'
                : 'Camera permission was blocked — please allow Camera access in your browser and try again.'
            );
          } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
            setLiveError(
              optionsRef.current.language === 'Hindi'
                ? 'इस डिवाइस पर कोई कैमरा नहीं मिला।'
                : 'No camera was found on this device.'
            );
          } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
            setLiveError(
              optionsRef.current.language === 'Hindi'
                ? 'कैमरा किसी अन्य ऐप में उपयोग हो रहा है। कृपया उसे बंद करके फिर कोशिश करें।'
                : 'Camera is busy in another app. Close the other app and tap Camera again.'
            );
          } else {
            setLiveError(
              optionsRef.current.language === 'Hindi'
                ? 'कैमरा चालू नहीं हो सका। कृपया फिर से कोशिश करें।'
                : 'Could not start camera. Please check camera permission and try again.'
            );
          }
        }
      }
    },
    [stopCameraInternal]
  );

  const triggerAutoFallback = useCallback(
    (reason: string) => {
      if (userStoppedRef.current || fallbackSentRef.current) return;
      fallbackSentRef.current = true;
      const hadConversation = hadConversationRef.current;
      cleanupAll();
      setStatus('idle');
      if (optionsRef.current.onFallbackRequested) {
        setLiveError(null);
        optionsRef.current.onFallbackRequested(reason, hadConversation);
      } else {
        setLiveError(reason);
        setStatus('error');
      }
    },
    [cleanupAll]
  );

  const openLiveSocket = useCallback(
    (isReconnect: boolean) => {
      if (!isLiveRef.current || userStoppedRef.current) return;

      // Detach any old socket cleanly without firing its onclose/onerror handlers
      if (wsRef.current) {
        const prevWs = wsRef.current;
        wsRef.current = null;
        prevWs.onopen = null;
        prevWs.onmessage = null;
        prevWs.onerror = null;
        prevWs.onclose = null;
        try {
          prevWs.close();
        } catch {
          // ignore
        }
      }

      isReadyRef.current = false;
      window.clearTimeout(readyTimeoutRef.current);
      readyTimeoutRef.current = 0;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      const attemptSilentReconnectOrFallback = (fallbackReason: string) => {
        if (!isLiveRef.current || userStoppedRef.current) return;
        if (wsReconnectTimerRef.current) return;

        if (hadConversationRef.current && wsReconnectAttemptsRef.current < MAX_WS_RECONNECTS) {
          wsReconnectAttemptsRef.current += 1;
          isReadyRef.current = false;
          const delayMs = 600 * wsReconnectAttemptsRef.current;
          wsReconnectTimerRef.current = window.setTimeout(() => {
            wsReconnectTimerRef.current = 0;
            if (isLiveRef.current && !userStoppedRef.current) {
              openLiveSocket(true);
            }
          }, delayMs);
          return;
        }

        triggerAutoFallback(fallbackReason);
      };

      readyTimeoutRef.current = window.setTimeout(() => {
        if (wsRef.current !== ws) return;
        if (isLiveRef.current && !isReadyRef.current) {
          attemptSilentReconnectOrFallback(
            optionsRef.current.language === 'Hindi'
              ? 'लाइव कनेक्शन धीमा था — हैंड्स-फ़्री वॉइस मोड चालू किया गया।'
              : 'Live stream timed out — switched automatically to Hands-Free Voice mode.'
          );
        }
      }, LIVE_READY_TIMEOUT_MS);

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        const resumeCall = isReconnect || hadConversationRef.current;
        lastContextSigRef.current = buildContextSignature(optionsRef.current);
        ws.send(
          JSON.stringify({
            type: 'live:start',
            studentName: optionsRef.current.studentName,
            gradeLevel: optionsRef.current.gradeLevel,
            language: optionsRef.current.language,
            topic: optionsRef.current.currentTopic,
            syllabusContext: optionsRef.current.syllabusContext,
            hasStudentId: Boolean(optionsRef.current.hasStudentId),
            studentMeta: optionsRef.current.studentMeta,
            resume: resumeCall,
            recentHistory: resumeCall
              ? liveDialogueRef.current.slice(-10).map((d) => ({
                  speaker: d.speaker,
                  text: d.text,
                }))
              : undefined,
          })
        );
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws) return;
        lastPongAtRef.current = Date.now();
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          const type = typeof msg.type === 'string' ? msg.type : '';

          if (type === 'live:pong') {
            return;
          }

          if (type === 'live:ready' || type === 'live:reconnected') {
            isReadyRef.current = true;
            reconnectingSinceRef.current = 0;
            wsReconnectAttemptsRef.current = 0;
            window.clearTimeout(readyTimeoutRef.current);
            readyTimeoutRef.current = 0;
            setStatus('connected');
            if (
              type === 'live:ready' &&
              activeStartOptsRef.current?.withCamera &&
              !cameraStartedForCallRef.current
            ) {
              cameraStartedForCallRef.current = true;
              void startCameraWithFacing(
                activeStartOptsRef.current.facingMode || 'user',
                Boolean(activeStartOptsRef.current.cameraOptional)
              );
            }
          } else if (type === 'live:reconnecting') {
            // Track when server started upstream refresh so the watchdog can fall back if it stalls
            if (!reconnectingSinceRef.current) {
              reconnectingSinceRef.current = Date.now();
            }
            return;
          } else if (type === 'live:audio' && typeof msg.data === 'string') {
            reconnectingSinceRef.current = 0;
            hadConversationRef.current = true;
            schedulePcm24kChunk(msg.data);
          } else if (type === 'live:emotion' && typeof msg.emotion === 'string') {
            optionsRef.current.onTeacherEmotion?.(msg.emotion as RobotEmotion);
          } else if (type === 'live:interrupted') {
            stopPlaybackQueue();
            outputTurnResetRef.current = true;
          } else if (type === 'live:input_transcript' && typeof msg.text === 'string') {
            hadConversationRef.current = true;
            const startNew = inputTurnResetRef.current;
            inputTurnResetRef.current = false;
            const base = startNew ? '' : liveInputBufRef.current;
            const next = `${base}${msg.text}`.trim().slice(-240);
            liveInputBufRef.current = next;
            setLiveInputText(next);
            optionsRef.current.onUserTranscript?.(next);
            upsertLiveDialogue('student', next, startNew);
          } else if (type === 'live:output_transcript' && typeof msg.text === 'string') {
            hadConversationRef.current = true;
            const startNew = outputTurnResetRef.current;
            outputTurnResetRef.current = false;
            inputTurnResetRef.current = true;
            const base = startNew ? '' : liveOutputBufRef.current;
            const next = `${base}${msg.text}`.trim().slice(-420);
            liveOutputBufRef.current = next;
            setLiveOutputText(next);
            optionsRef.current.onTeacherTranscript?.(next);
            upsertLiveDialogue('teacher', next, startNew);
          } else if (type === 'live:turn_complete') {
            hadConversationRef.current = true;
            outputTurnResetRef.current = true;
            inputTurnResetRef.current = true;
          } else if (type === 'live:whiteboard_actions' && Array.isArray(msg.actions)) {
            optionsRef.current.onWhiteboardActions(msg.actions as TeachingAction[]);
          } else if (type === 'live:error') {
            const errMsg =
              typeof msg.error === 'string'
                ? msg.error
                : 'Live connection encountered an error.';
            attemptSilentReconnectOrFallback(errMsg);
          } else if (type === 'live:closed') {
            if (isLiveRef.current && !userStoppedRef.current) {
              attemptSilentReconnectOrFallback(
                optionsRef.current.language === 'Hindi'
                  ? 'लाइव सेशन बंद हुआ — हैंड्स-फ़्री वॉइस मोड में जारी।'
                  : 'Live session closed — continuing in Hands-Free Voice mode.'
              );
            } else if (isLiveRef.current) {
              cleanupAll();
              setStatus('idle');
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        attemptSilentReconnectOrFallback(
          optionsRef.current.language === 'Hindi'
            ? 'लाइव कनेक्शन में समस्या आई — हैंड्स-फ़्री वॉइस मोड चालू।'
            : 'Live connection failed — switched automatically to Hands-Free Voice mode.'
        );
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) return;
        if (isLiveRef.current && !userStoppedRef.current) {
          attemptSilentReconnectOrFallback(
            optionsRef.current.language === 'Hindi'
              ? 'लाइव कनेक्शन कट गया — हैंड्स-फ़्री वॉइस मोड चालू।'
              : 'Live stream disconnected — switched to Hands-Free Voice mode.'
          );
        } else if (isLiveRef.current) {
          cleanupAll();
          setStatus('idle');
        }
      };
    },
    [
      cleanupAll,
      schedulePcm24kChunk,
      startCameraWithFacing,
      stopPlaybackQueue,
      triggerAutoFallback,
      upsertLiveDialogue,
    ]
  );

  const startLive = useCallback(
    async (startOpts?: StartLiveOptions) => {
      if (isLiveRef.current) return;
      userStoppedRef.current = false;
      fallbackSentRef.current = false;
      isReadyRef.current = false;
      hadConversationRef.current = false;
      wsReconnectAttemptsRef.current = 0;
      cameraStartedForCallRef.current = false;
      activeStartOptsRef.current = startOpts;
      outputTurnResetRef.current = false;
      inputTurnResetRef.current = true;
      reconnectingSinceRef.current = 0;
      lastPongAtRef.current = Date.now();
      liveInputBufRef.current = '';
      liveOutputBufRef.current = '';
      liveDialogueRef.current = [];
      setLiveError(null);
      setLiveInputText('');
      setLiveOutputText('');
      setLiveDialogue([]);
      setMicMuted(false);
      setStatus('connecting');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        triggerAutoFallback(
          optionsRef.current.language === 'Hindi'
            ? 'लाइव ऑडियो उपलब्ध नहीं — हैंड्स-फ़्री वॉइस मोड चालू किया गया।'
            : 'Live audio stream unavailable — switched to Hands-Free Voice mode.'
        );
        return;
      }

      try {
        try {
          const nav = navigator as Navigator & { audioSession?: { type?: string } };
          if (nav.audioSession && typeof nav.audioSession.type === 'string') {
            nav.audioSession.type = 'play-and-record';
          }
        } catch {
          // ignore on browsers without audioSession
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch (constraintErr) {
          if (constraintErr instanceof DOMException && constraintErr.name === 'NotAllowedError') {
            throw constraintErr;
          }
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
        micStreamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

        // Single native-sample-rate AudioContext for both mic input & speaker output:
        // avoids forced 16kHz/24kHz dual-context conflicts that mute Bluetooth speakers.
        // Web Audio automatically resamples input via downsampleTo16kInt16 and 24kHz output buffers.
        type AudioCtxWithSink = AudioContext & {
          setSinkId?: (sinkId: string) => Promise<void>;
        };
        const sharedCtx = new AudioCtx() as AudioCtxWithSink;
        if (typeof sharedCtx.setSinkId === 'function') {
          void sharedCtx.setSinkId('').catch(() => {});
        }
        if ((sharedCtx.state as string) === 'suspended' || (sharedCtx.state as string) === 'interrupted') {
          await sharedCtx.resume().catch(() => {});
        }
        sharedCtx.onstatechange = () => {
          if (
            isLiveRef.current &&
            ((sharedCtx.state as string) === 'suspended' || (sharedCtx.state as string) === 'interrupted')
          ) {
            void sharedCtx.resume().catch(() => {});
          }
        };

        const inputCtx = sharedCtx;
        const outputCtx = sharedCtx;
        inputCtxRef.current = sharedCtx;
        outputCtxRef.current = sharedCtx;

        // Re-route live audio output when Bluetooth speakers connect or switch mid-call
        if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
          const handleDeviceChange = () => {
            const activeCtx = outputCtxRef.current as AudioCtxWithSink | null;
            if (!isLiveRef.current || !activeCtx || activeCtx.state === 'closed') return;
            if (typeof activeCtx.setSinkId === 'function') {
              void activeCtx.setSinkId('').catch(() => {});
            }
            if ((activeCtx.state as string) === 'suspended' || (activeCtx.state as string) === 'interrupted') {
              void activeCtx.resume().catch(() => {});
            }
          };
          deviceChangeHandlerRef.current = handleDeviceChange;
          try {
            navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
          } catch {
            // ignore if addEventListener is unavailable
          }
        }

        const analyser = outputCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.connect(outputCtx.destination);
        outputAnalyserRef.current = analyser;
        nextStartTimeRef.current = outputCtx.currentTime;

        // 60fps real-time RMS amplitude feed for Professor Nova's 3D lip-sync & hand gestures
        const timeData = new Uint8Array(analyser.fftSize);
        const pollOutputAmp = () => {
          if (!outputAnalyserRef.current || !isLiveRef.current) return;
          if (activeSourcesRef.current.size > 0) {
            outputAnalyserRef.current.getByteTimeDomainData(timeData);
            let sumSq = 0;
            for (let i = 0; i < timeData.length; i++) {
              const norm = (timeData[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / timeData.length);
            optionsRef.current.onAudioAmplitude(Math.min(1, rms * 3.8));
          } else {
            optionsRef.current.onAudioAmplitude(0);
          }
          ampRafRef.current = requestAnimationFrame(pollOutputAmp);
        };

        isLiveRef.current = true;
        pollOutputAmp();

        // Auto-resume AudioContext & camera preview whenever user returns to the tab/app on mobile
        const handleVisibility = () => {
          if (document.hidden || !isLiveRef.current) return;
          const activeCtx = outputCtxRef.current;
          if (activeCtx && ((activeCtx.state as string) === 'suspended' || (activeCtx.state as string) === 'interrupted')) {
            void activeCtx.resume().catch(() => {});
          }
          const camVid = camVideoElRef.current;
          if (camVid && camVid.paused) {
            void camVid.play().catch(() => {});
          }
        };
        visibilityHandlerRef.current = handleVisibility;
        document.addEventListener('visibilitychange', handleVisibility);

        // Keep WebSocket alive, detect silent dead/half-open sockets, and unstick suspended audio or stale playback sources
        heartbeatIntervalRef.current = window.setInterval(() => {
          if (!isLiveRef.current || userStoppedRef.current) return;

          const nowMs = Date.now();
          const activeCtx = outputCtxRef.current;
          if (activeCtx && activeCtx.state !== 'closed' && ((activeCtx.state as string) === 'suspended' || (activeCtx.state as string) === 'interrupted')) {
            void activeCtx.resume().catch(() => {});
          }

          // Release stuck activeSources so barge-in gate can never permanently deafen the student's mic
          if (
            activeSourcesRef.current.size > 0 &&
            lastSourceEndAtRef.current > 0 &&
            nowMs > lastSourceEndAtRef.current + 1400
          ) {
            stopPlaybackQueue();
          }

          const activeWs = wsRef.current;
          if (!activeWs || activeWs.readyState !== WebSocket.OPEN) {
            return;
          }

          if (reconnectingSinceRef.current > 0 && nowMs - reconnectingSinceRef.current > WS_RECONNECTING_TIMEOUT_MS) {
            triggerAutoFallback(
              optionsRef.current.language === 'Hindi'
                ? 'लाइव कनेक्शन रुक गया था — हैंड्स-फ़्री वॉइस मोड चालू किया गया।'
                : 'Live voice stalled while reconnecting — switched automatically to Hands-Free Voice mode.'
            );
            return;
          }

          if (isReadyRef.current && lastPongAtRef.current > 0 && nowMs - lastPongAtRef.current > WS_STALL_TIMEOUT_MS) {
            triggerAutoFallback(
              optionsRef.current.language === 'Hindi'
                ? 'नेटवर्क धीमा या रुक गया था — हैंड्स-फ़्री वॉइस मोड चालू किया गया।'
                : 'Connection stalled — switched automatically to Hands-Free Voice mode.'
            );
            return;
          }

          try {
            activeWs.send(JSON.stringify({ type: 'live:ping' }));
          } catch {
            // ignore transient ping error
          }
        }, WS_HEARTBEAT_INTERVAL_MS);

        // Wire mic capture -> 16kHz Int16 PCM chunks -> active WebSocket (always read wsRef.current so reconnects are seamless)
        const micSource = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(2048, 1, 1);
        const silentSink = inputCtx.createGain();
        silentSink.gain.value = 0;

        micSource.connect(processor);
        processor.connect(silentSink);
        silentSink.connect(inputCtx.destination);
        micSourceNodeRef.current = micSource;
        silentSinkRef.current = silentSink;
        processorRef.current = processor;

        // If mic hardware track unexpectedly stops (e.g. Bluetooth switch), gracefully trigger fallback
        const micTrack = stream.getAudioTracks()[0];
        if (micTrack) {
          micTrack.onended = () => {
            if (isLiveRef.current && !userStoppedRef.current) {
              triggerAutoFallback(
                optionsRef.current.language === 'Hindi'
                  ? 'माइक कनेक्शन बदल गया — हैंड्स-फ़्री वॉइस मोड चालू।'
                  : 'Microphone stream interrupted — switched to Hands-Free Voice mode.'
              );
            }
          };
        }

        processor.onaudioprocess = (ev) => {
          const activeWs = wsRef.current;
          if (!isLiveRef.current || !isReadyRef.current || !activeWs || activeWs.readyState !== WebSocket.OPEN) {
            return;
          }
          if ((inputCtx.state as string) === 'suspended' || (inputCtx.state as string) === 'interrupted') {
            void inputCtx.resume().catch(() => {});
          }
          const channel = ev.inputBuffer.getChannelData(0);

          if (micMutedRef.current) {
            setMicLevel(0);
            setIsStudentSpeaking(false);
            return;
          }

          let sumSq = 0;
          for (let i = 0; i < channel.length; i++) {
            sumSq += channel[i] * channel[i];
          }
          const rms = Math.sqrt(sumSq / channel.length);
          const nowMs = performance.now();

          if (activeSourcesRef.current.size > 0) {
            if (lastSourceEndAtRef.current > 0 && Date.now() > lastSourceEndAtRef.current + 1400) {
              stopPlaybackQueue();
            } else {
              if (rms >= BARGE_IN_RMS_THRESHOLD) {
                bargeInUntilRef.current = nowMs + BARGE_IN_HOLD_MS;
              }
              if (nowMs > bargeInUntilRef.current) {
                setMicLevel(Math.min(0.16, rms * 1.1));
                setIsStudentSpeaking(false);
                return;
              }
            }
          }

          if (rms >= STUDENT_SPEECH_RMS_THRESHOLD) {
            studentSpeakHoldRef.current = nowMs + 450;
            setIsStudentSpeaking(true);
          } else if (nowMs > studentSpeakHoldRef.current) {
            setIsStudentSpeaking(false);
          }

          setMicLevel(Math.min(1, rms * 4.8));

          // Backpressure protection: skip frame if slow network queue is saturated instead of crashing WS
          if (activeWs.bufferedAmount > WS_MAX_BUFFERED_BYTES) {
            return;
          }

          try {
            const pcm16 = downsampleTo16kInt16(channel, inputCtx.sampleRate);
            activeWs.send(JSON.stringify({ type: 'live:audio', data: int16ToBase64(pcm16) }));
          } catch {
            // ignore transient frame send error
          }
        };

        openLiveSocket(false);
      } catch (err) {
        cleanupAll();
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setStatus('error');
          setLiveError(
            optionsRef.current.language === 'Hindi'
              ? 'माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र में माइक अनुमति दें।'
              : 'Microphone permission was denied. Please allow mic access to talk face-to-face.'
          );
        } else {
          triggerAutoFallback(
            err instanceof Error
              ? err.message
              : 'Unable to start live stream — switched to Hands-Free Voice mode.'
          );
        }
      }
    },
    [cleanupAll, openLiveSocket, triggerAutoFallback]
  );

  const stopLive = useCallback(() => {
    userStoppedRef.current = true;
    cleanupAll();
    setStatus('idle');
  }, [cleanupAll]);

  const toggleMicMute = useCallback(() => {
    setMicMuted((prev) => !prev);
  }, []);

  const toggleCamera = useCallback(
    async (preferredFacing?: 'user' | 'environment') => {
      if (cameraEnabled && !preferredFacing) {
        stopCameraInternal();
        return;
      }
      await startCameraWithFacing(preferredFacing || camFacingRef.current || 'user', false);
    },
    [cameraEnabled, startCameraWithFacing, stopCameraInternal]
  );

  const flipCamera = useCallback(async () => {
    if (!cameraEnabled) return;
    const nextFacing = camFacingRef.current === 'environment' ? 'user' : 'environment';
    await startCameraWithFacing(nextFacing, false);
  }, [cameraEnabled, startCameraWithFacing]);

  const sendLiveText = useCallback(
    (text: string): boolean => {
      const ws = wsRef.current;
      const cleaned = text.trim();
      const stalled =
        reconnectingSinceRef.current > 0 ||
        (lastPongAtRef.current > 0 && Date.now() - lastPongAtRef.current > 18000);
      if (!cleaned || !isReadyRef.current || !ws || ws.readyState !== WebSocket.OPEN || stalled) {
        return false;
      }
      try {
        outputTurnResetRef.current = true;
        inputTurnResetRef.current = true;
        liveOutputBufRef.current = '';
        liveInputBufRef.current = cleaned;
        setLiveInputText(cleaned);
        upsertLiveDialogue('student', cleaned, true);
        ws.send(JSON.stringify({ type: 'live:text', text: cleaned }));
        return true;
      } catch {
        return false;
      }
    },
    [upsertLiveDialogue]
  );

  const clearLiveError = useCallback(() => setLiveError(null), []);

  return {
    status,
    isLive: status === 'connecting' || status === 'connected',
    isTeacherSpeaking,
    isStudentSpeaking,
    callDurationSec,
    micMuted,
    micLevel,
    cameraEnabled,
    cameraLoading,
    cameraFacingMode,
    cameraStream,
    liveInputText,
    liveOutputText,
    liveDialogue,
    liveError,
    startLive,
    stopLive,
    toggleMicMute,
    toggleCamera,
    flipCamera,
    sendLiveText,
    clearLiveError,
  };
}
