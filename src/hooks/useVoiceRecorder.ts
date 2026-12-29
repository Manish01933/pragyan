import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getBrowserSpeechRecognitionCtor,
  languageToBcp47,
  type ActiveSttProviderName,
  type BrowserSpeechRecognitionLike,
} from '../lib/voiceProviders';
import type { TeachingLanguage } from '../types/classroom';

export interface UseVoiceRecorderOptions {
  autoStopOnSilence?: boolean;
  silenceMs?: number;
}

export interface UseVoiceRecorderResult {
  isRecording: boolean;
  isTranscribing: boolean;
  speechDetected: boolean;
  micLevel: number;
  liveTranscript: string;
  activeSttProvider: ActiveSttProviderName;
  micError: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  clearMicError: () => void;
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // skip unsupported probe
    }
  }
  return '';
}

export function useVoiceRecorder(
  language: TeachingLanguage,
  onTranscriptReady: (transcript: string) => void,
  options: UseVoiceRecorderOptions = {}
): UseVoiceRecorderResult {
  const autoStopOnSilence = options.autoStopOnSilence ?? true;
  // Generous natural thinking-pause window so student sentences are never chopped mid-thought
  const silenceMs = Math.max(options.silenceMs ?? 2000, 1950);

  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [speechDetected, setSpeechDetected] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [activeSttProvider, setActiveSttProvider] =
    useState<ActiveSttProviderName>('gemini-transcribe');
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognitionLike | null>(null);
  const interimTextRef = useRef<string>('');
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number>(0);
  const startingRef = useRef<boolean>(false);
  const languageRef = useRef(language);
  const callbackRef = useRef(onTranscriptReady);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    callbackRef.current = onTranscriptReady;
  }, [onTranscriptReady]);

  const cleanupAudioMeter = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    setMicLevel(0);
    setSpeechDetected(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // already stopped
      }
      recognitionRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupAudioMeter();
    };
  }, [cleanupAudioMeter]);

  const startRecording = useCallback(async () => {
    if (startingRef.current || mediaRecorderRef.current?.state === 'recording') {
      return;
    }
    startingRef.current = true;
    setMicError(null);
    setLiveTranscript('');
    interimTextRef.current = '';

    const SpeechRecCtor = getBrowserSpeechRecognitionCtor();

    // Fallback path ONLY when MediaRecorder is unavailable in this browser
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      startingRef.current = false;
      if (!SpeechRecCtor) {
        setMicError('Microphone voice capture is not supported in this browser. You can type your question below.');
        return;
      }

      try {
        const rec = new SpeechRecCtor();
        rec.lang = languageToBcp47(languageRef.current);
        rec.continuous = false;
        rec.interimResults = true;
        setActiveSttProvider('browser-speech-recognition');

        rec.onresult = (ev) => {
          let combined = '';
          for (let i = 0; i < ev.results.length; i++) {
            combined += ev.results[i]?.[0]?.transcript || '';
          }
          interimTextRef.current = combined.trim();
          setLiveTranscript(interimTextRef.current);
        };
        rec.onerror = (ev) => {
          setIsRecording(false);
          setMicError(
            ev.error === 'not-allowed'
              ? 'Microphone permission denied. Allow microphone access or type your question.'
              : `Speech recognition notice: ${ev.error}.`
          );
        };
        rec.onend = () => {
          setIsRecording(false);
          const finalStr = interimTextRef.current.trim();
          if (finalStr) {
            callbackRef.current(finalStr);
          }
        };
        recognitionRef.current = rec;
        rec.start();
        setIsRecording(true);
      } catch {
        setMicError('Could not start browser speech recognition.');
      }
      return;
    }

    // Primary path: Dedicated single-owner MediaRecorder -> Gemini 3.5 Transcribe
    // (Never starts parallel SpeechRecognition simultaneously to avoid Android/iOS mic hardware crashes!)
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch (constraintErr) {
        if (constraintErr instanceof DOMException && constraintErr.name === 'NotAllowedError') {
          throw constraintErr;
        }
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      streamRef.current = stream;

      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      sourceNodeRef.current = source;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);

      const startedAt = performance.now();
      let lastFrameAt = startedAt;
      let speechAccumMs = 0;
      let hasHeardSpeech = false;
      let silenceStartAt = 0;

      const updateMeter = () => {
        if (!audioCtxRef.current || mediaRecorderRef.current?.state !== 'recording') return;
        const now = performance.now();
        const dt = Math.min(120, Math.max(0, now - lastFrameAt));
        lastFrameAt = now;

        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(Math.min(1, rms * 4.5));

        if (autoStopOnSilence) {
          // Sensitive speech detection (0.024) + generous thinking pause (silenceMs)
          if (rms > 0.024) {
            speechAccumMs += dt;
            silenceStartAt = 0;
            if (!hasHeardSpeech && speechAccumMs >= 160) {
              hasHeardSpeech = true;
              setSpeechDetected(true);
            }
          } else if (hasHeardSpeech && rms < 0.014 && now - startedAt > 1100) {
            if (silenceStartAt === 0) {
              silenceStartAt = now;
            } else if (now - silenceStartAt >= silenceMs) {
              try {
                mediaRecorderRef.current?.stop();
              } catch {
                // ignore
              }
              return;
            }
          }

          // Guard: prevent accidental infinite recording (25s max per utterance)
          if (now - startedAt > 25000) {
            try {
              mediaRecorderRef.current?.stop();
            } catch {
              // ignore
            }
            return;
          }
        }

        rafRef.current = requestAnimationFrame(updateMeter);
      };

      const preferredMime = pickSupportedRecorderMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        cleanupAudioMeter();
        setIsRecording(false);
        setMicError(
          languageRef.current === 'Hindi'
            ? 'माइक रिकॉर्डिंग में हल्की समस्या आई। कृपया फिर से बोलें।'
            : 'Microphone recording hiccup. Please tap the mic and speak again.'
        );
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
        const recordedChunks = chunksRef.current;
        chunksRef.current = [];
        mediaRecorderRef.current = null;
        cleanupAudioMeter();
        setIsRecording(false);

        const blob = new Blob(recordedChunks, { type: mimeType });
        if (blob.size < 350) {
          setMicError(
            languageRef.current === 'Hindi'
              ? 'आवाज़ बहुत छोटी थी। कृपया थोड़ा स्पष्ट बोलें।'
              : 'Recording was too short. Speak clearly and then stop recording.'
          );
          return;
        }

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || '');
              const idx = result.indexOf(',');
              resolve(idx >= 0 ? result.slice(idx + 1) : result);
            };
            reader.onerror = () => reject(new Error('Could not read recorded audio.'));
            reader.readAsDataURL(blob);
          });

          // Retry once automatically on transient network/502 hiccup
          let transcript = '';
          let lastErr: Error | null = null;
          for (let attempt = 0; attempt < 2; attempt++) {
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), 18000);
            try {
              const res = await fetch('/api/teacher/transcribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                  audioBase64: base64,
                  mimeType,
                  language: languageRef.current,
                }),
              });
              if (!res.ok) {
                const errJson = await res.json().catch(() => ({}));
                throw new Error(errJson.error || 'Voice transcription failed.');
              }
              const parsed = (await res.json()) as { transcript?: string };
              transcript = (parsed.transcript || '').trim();
              lastErr = null;
              break;
            } catch (e) {
              lastErr = e instanceof Error ? e : new Error('Transcription error.');
              if (attempt === 0) {
                await new Promise((r) => window.setTimeout(r, 350));
              }
            } finally {
              window.clearTimeout(timeoutId);
            }
          }

          if (lastErr) {
            throw lastErr;
          }

          if (transcript) {
            setActiveSttProvider('gemini-transcribe');
            setLiveTranscript(transcript);
            callbackRef.current(transcript);
          } else {
            setMicError(
              languageRef.current === 'Hindi'
                ? 'आवाज़ साफ़ नहीं सुनाई दी। कृपया दोबारा बोलें या नीचे लिखें।'
                : 'Could not catch clear speech. Please try speaking again or type below.'
            );
          }
        } catch (err) {
          setMicError(err instanceof Error ? err.message : 'Transcription error.');
        } finally {
          setIsTranscribing(false);
        }
      };

      // If hardware mic track ends unexpectedly (Bluetooth switch / phone call), stop cleanly
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.onended = () => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            try {
              mediaRecorderRef.current.stop();
            } catch {
              // ignore
            }
          }
        };
      }

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      updateMeter();
    } catch (err) {
      cleanupAudioMeter();
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setMicError('Microphone permission was denied. Allow microphone access or type below.');
      } else {
        setMicError('Unable to access microphone on this device.');
      }
    } finally {
      startingRef.current = false;
    }
  }, [autoStopOnSilence, cleanupAudioMeter, silenceMs]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    } else if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
  }, []);

  const clearMicError = useCallback(() => setMicError(null), []);

  return {
    isRecording,
    isTranscribing,
    speechDetected,
    micLevel,
    liveTranscript,
    activeSttProvider,
    micError,
    startRecording,
    stopRecording,
    clearMicError,
  };
}
