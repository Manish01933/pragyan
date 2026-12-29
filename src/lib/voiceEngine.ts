import type { TeachingLanguage } from '../types/classroom';
import {
  languageToBcp47,
  type ActiveTtsProviderName,
  type TtsSynthesisResult,
} from './voiceProviders';

export type VoicePriority = 'welcome' | 'normal' | 'urgent';

export interface SpeakOptions {
  priority?: VoicePriority;
  force?: boolean;
}

export interface SpeakCallbacks {
  onStart?: (provider: ActiveTtsProviderName) => void;
  onAmplitude?: (amp: number) => void;
  onEnd?: () => void;
  onFallbackNotice?: (reason: string) => void;
  onAutoplayBlocked?: () => void;
}

const PRIORITY_RANK: Record<VoicePriority, number> = {
  welcome: 1,
  normal: 2,
  urgent: 3,
};

type AudioContextWithSink = AudioContext & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

function setBrowserAudioSessionType(mode: 'playback' | 'play-and-record') {
  try {
    const nav = navigator as Navigator & {
      audioSession?: { type?: string };
    };
    if (nav.audioSession && typeof nav.audioSession.type === 'string') {
      nav.audioSession.type = mode;
    }
  } catch {
    // Ignore on browsers without navigator.audioSession
  }
}

class TeacherVoiceEngine {
  private audioCtx: AudioContextWithSink | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId = 0;
  private fallbackTimer = 0;
  private endDelayTimer = 0;
  private runToken = 0;
  private activePriority = 0;
  private isCurrentlyActive = false;
  private activeFetchController: AbortController | null = null;
  private deviceListenerBound = false;
  private audioCache = new Map<string, string>();

  public isSpeaking(): boolean {
    if (this.isCurrentlyActive) return true;
    if (this.activeSource) return true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      return window.speechSynthesis.speaking || window.speechSynthesis.pending;
    }
    return false;
  }

  public getActivePriority(): number {
    return this.isCurrentlyActive ? this.activePriority : 0;
  }

  private bindDeviceChangeListener() {
    if (this.deviceListenerBound || typeof navigator === 'undefined' || !navigator.mediaDevices) {
      return;
    }
    this.deviceListenerBound = true;
    const handleDeviceChange = () => {
      const ctx = this.audioCtx;
      if (!ctx || ctx.state === 'closed') {
        this.audioCtx = null;
        return;
      }
      if (typeof ctx.setSinkId === 'function') {
        void ctx.setSinkId('').catch(() => {});
      }
      if ((ctx.state as string) === 'suspended' || (ctx.state as string) === 'interrupted') {
        void ctx.resume().catch(() => {});
      }
    };
    try {
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    } catch {
      // Ignore if addEventListener is unavailable
    }
  }

  private ensureAudioContext(): AudioContextWithSink {
    this.bindDeviceChangeListener();
    setBrowserAudioSessionType('playback');
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx() as AudioContextWithSink;
      this.audioCtx.onstatechange = () => {
        const ctx = this.audioCtx;
        if (!ctx) return;
        if ((ctx.state as string) === 'interrupted') {
          void ctx.resume().catch(() => {});
        }
      };
    }
    return this.audioCtx;
  }

  public unlockAudioSync(): boolean {
    try {
      setBrowserAudioSessionType('playback');
      const ctx = this.ensureAudioContext();
      if (typeof ctx.setSinkId === 'function') {
        void ctx.setSinkId('').catch(() => {});
      }
      if ((ctx.state as string) === 'suspended' || (ctx.state as string) === 'interrupted') {
        void ctx.resume().catch(() => {});
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        // Trigger voice list population early on Chrome/Android
        void window.speechSynthesis.getVoices();
      }
      return ctx.state === 'running';
    } catch {
      return false;
    }
  }

  private async resumeWithTimeout(ctx: AudioContextWithSink, timeoutMs = 300): Promise<boolean> {
    if ((ctx.state as string) === 'running') return true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        ctx.resume().catch(() => {}),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    return (ctx.state as string) === 'running';
  }

  public async unlockAudio(): Promise<boolean> {
    try {
      setBrowserAudioSessionType('playback');
      const ctx = this.ensureAudioContext();
      if (typeof ctx.setSinkId === 'function') {
        void ctx.setSinkId('').catch(() => {});
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        void window.speechSynthesis.getVoices();
      }
      if ((ctx.state as string) === 'suspended' || (ctx.state as string) === 'interrupted') {
        return await this.resumeWithTimeout(ctx, 300);
      }
      return ctx.state === 'running';
    } catch {
      return false;
    }
  }

  public stop() {
    this.runToken++;
    this.isCurrentlyActive = false;
    this.activePriority = 0;
    if (this.activeFetchController) {
      try {
        this.activeFetchController.abort();
      } catch {
        // ignore abort errors
      }
      this.activeFetchController = null;
    }
    cancelAnimationFrame(this.rafId);
    window.clearInterval(this.fallbackTimer);
    window.clearTimeout(this.endDelayTimer);
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // already stopped
      }
      this.activeSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  private ttsQuotaCooldownUntil = 0;

  public async speak(
    text: string,
    language: TeachingLanguage,
    muted: boolean,
    callbacks: SpeakCallbacks = {},
    options: SpeakOptions = {}
  ): Promise<TtsSynthesisResult> {
    const trimmed = text.trim();
    if (!trimmed) return { provider: 'muted' };

    const requestedRank = PRIORITY_RANK[options.priority ?? 'normal'];
    // Priority gate: never allow a lower-priority voice (e.g. welcome) to interrupt active teaching/answers
    if (this.isCurrentlyActive && requestedRank < this.activePriority && !options.force) {
      return { provider: 'muted', fallbackReason: 'preempted-by-higher-priority' };
    }

    this.stop();
    const myToken = this.runToken;
    this.activePriority = requestedRank;
    this.isCurrentlyActive = true;

    // Muted visual reading pace (preserves synchronized animation flow)
    if (muted) {
      callbacks.onStart?.('muted');
      const durationMs = Math.min(7000, Math.max(2200, trimmed.length * 42));
      await new Promise<void>((resolve) => {
        const startedAt = performance.now();
        this.fallbackTimer = window.setInterval(() => {
          if (myToken !== this.runToken) {
            window.clearInterval(this.fallbackTimer);
            callbacks.onAmplitude?.(0);
            callbacks.onEnd?.();
            resolve();
            return;
          }
          const elapsed = performance.now() - startedAt;
          if (elapsed >= durationMs) {
            window.clearInterval(this.fallbackTimer);
            this.isCurrentlyActive = false;
            this.activePriority = 0;
            callbacks.onAmplitude?.(0);
            callbacks.onEnd?.();
            resolve();
          } else {
            callbacks.onAmplitude?.(0.24 + Math.abs(Math.sin(elapsed * 0.015)) * 0.42);
          }
        }, 50);
      });
      return { provider: 'muted' };
    }

    // If free-tier TTS quota is currently in cooldown, speak immediately via browser speech synthesis
    if (Date.now() < this.ttsQuotaCooldownUntil) {
      const browserRes = await this.speakWithBrowserSynthesis(
        trimmed,
        language,
        myToken,
        callbacks
      );
      return {
        provider: 'browser-synthesis',
        autoplayBlocked: browserRes.autoplayBlocked,
        fallbackReason: 'quota-cooldown',
      };
    }

    // Provider 1: Server-side Gemini 3.8 TTS -> Web Audio AnalyserNode
    try {
      const cacheKey = `${language}:${trimmed}`;
      let audioBase64 = this.audioCache.get(cacheKey) || '';

      if (!audioBase64) {
        const controller = new AbortController();
        this.activeFetchController = controller;
        const fetchTimer = window.setTimeout(() => controller.abort(), 8000);
        let response: Response;
        try {
          response = await fetch('/api/teacher/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({ text: trimmed, language }),
          });
        } finally {
          window.clearTimeout(fetchTimer);
          if (this.activeFetchController === controller) {
            this.activeFetchController = null;
          }
        }

        if (myToken !== this.runToken) return { provider: 'gemini-tts' };
        if (!response.ok) {
          const errBody = await response.json().catch(() => ({}));
          throw new Error(errBody.error || `Voice server responded with ${response.status}`);
        }

        const data = (await response.json()) as {
          audioBase64?: string;
          fallback?: string;
          quotaExceeded?: boolean;
          message?: string;
        };

        if (data.fallback === 'browser-synthesis' || data.quotaExceeded || !data.audioBase64) {
          // Cooldown avoids extra network roundtrips that can break mobile gesture-locked speechSynthesis
          this.ttsQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;
          if (data.quotaExceeded) {
            callbacks.onFallbackNotice?.(
              data.message ||
                'Gemini TTS free-tier daily quota reached. Using browser speech synthesis—select a billing-enabled API key in Settings > Secrets for higher TTS quota.'
            );
          }
          const browserRes = await this.speakWithBrowserSynthesis(
            trimmed,
            language,
            myToken,
            callbacks
          );
          return {
            provider: 'browser-synthesis',
            autoplayBlocked: browserRes.autoplayBlocked,
            fallbackReason: data.message || 'browser-synthesis',
          };
        }

        audioBase64 = data.audioBase64;
        if (this.audioCache.size >= 16) {
          const firstKey = this.audioCache.keys().next().value;
          if (firstKey) this.audioCache.delete(firstKey);
        }
        this.audioCache.set(cacheKey, audioBase64);
      }

      const binary = atob(audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const ctx = this.ensureAudioContext();
      if (typeof ctx.setSinkId === 'function') {
        void ctx.setSinkId('').catch(() => {});
      }
      if ((ctx.state as string) === 'suspended' || (ctx.state as string) === 'interrupted') {
        await this.resumeWithTimeout(ctx, 300);
      }

      if (ctx.state !== 'running') {
        if (myToken === this.runToken) {
          this.isCurrentlyActive = false;
          this.activePriority = 0;
        }
        callbacks.onAutoplayBlocked?.();
        return { provider: 'gemini-tts', autoplayBlocked: true };
      }

      let decodeTimer = 0;
      const audioBuffer = await Promise.race([
        ctx.decodeAudioData(bytes.buffer.slice(0)),
        new Promise<AudioBuffer>((_, reject) => {
          decodeTimer = window.setTimeout(() => reject(new Error('Audio decode timed out')), 4000);
        }),
      ]).finally(() => window.clearTimeout(decodeTimer));
      if (myToken !== this.runToken) return { provider: 'gemini-tts' };

      // Hard-clear browser speech synthesis right before starting Web Audio buffer so both can never overlap
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyser.connect(ctx.destination);

      this.activeSource = source;
      this.analyser = analyser;

      const timeData = new Uint8Array(analyser.fftSize);
      callbacks.onStart?.('gemini-tts');

      await new Promise<void>((resolve) => {
        let finished = false;
        let safetyEndTimer = 0;

        const pollAmp = () => {
          if (myToken !== this.runToken || !this.analyser || finished) return;
          this.analyser.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          callbacks.onAmplitude?.(Math.min(1, rms * 3.6));
          this.rafId = requestAnimationFrame(pollAmp);
        };

        const finalizePlayback = () => {
          if (finished) return;
          finished = true;
          window.clearTimeout(safetyEndTimer);
          if (myToken !== this.runToken) {
            resolve();
            return;
          }
          cancelAnimationFrame(this.rafId);
          this.activeSource = null;
          callbacks.onAmplitude?.(0);
          // Natural brief conversational pause after completing an utterance
          this.endDelayTimer = window.setTimeout(() => {
            if (myToken !== this.runToken) {
              resolve();
              return;
            }
            this.isCurrentlyActive = false;
            this.activePriority = 0;
            callbacks.onEnd?.();
            resolve();
          }, 260);
        };

        source.onended = finalizePlayback;
        // Mobile Chrome/Safari safety guard: never lock speaking state if OS drops onended
        safetyEndTimer = window.setTimeout(
          finalizePlayback,
          Math.max(2000, Math.ceil((audioBuffer.duration + 1.8) * 1000))
        );

        source.start(0);
        pollAmp();
      });

      return { provider: 'gemini-tts' };
    } catch (err) {
      if (myToken !== this.runToken) return { provider: 'gemini-tts' };
      const reason = err instanceof Error ? err.message : 'AI voice temporarily unavailable';
      callbacks.onFallbackNotice?.(reason);
      const browserRes = await this.speakWithBrowserSynthesis(
        trimmed,
        language,
        myToken,
        callbacks
      );
      return {
        provider: 'browser-synthesis',
        autoplayBlocked: browserRes.autoplayBlocked,
        fallbackReason: reason,
      };
    }
  }

  private pickBestSpeechVoice(language: TeachingLanguage, text = ''): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const hasDevanagari = /[\u0900-\u097F]/.test(text);
    const hasGurmukhi = /[\u0A00-\u0A7F]/.test(text);
    const effectiveLang: TeachingLanguage = hasGurmukhi
      ? 'Punjabi'
      : hasDevanagari
      ? 'Hindi'
      : language;

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      const lang = (v.lang || '').toLowerCase();
      const name = (v.name || '').toLowerCase();
      let score = 0;

      if (effectiveLang === 'Punjabi') {
        if (lang === 'pa-in') score += 110;
        else if (lang.startsWith('pa')) score += 90;
        else if (lang === 'hi-in') score += 45;
        else if (lang === 'en-in') score += 25;
        else return -1;
        if (/female|natural|neural|google ਪੰਜਾਬੀ|simran|ojas/i.test(name)) score += 30;
        if (/male/i.test(name)) score -= 20;
      } else if (effectiveLang === 'Hindi') {
        if (lang === 'hi-in') score += 105;
        else if (lang.startsWith('hi')) score += 85;
        else if (lang === 'en-in') score += 30;
        else return -1;
        if (/swara|lekha|kalpana|google हिन्दी|female|natural|neural/i.test(name)) score += 35;
        if (/madhur|hemant|prabhat|male/i.test(name)) score -= 25;
      } else if (effectiveLang === 'Hinglish') {
        if (lang === 'en-in') score += 105;
        else if (lang === 'hi-in') score += 90;
        else if (lang.startsWith('en')) score += 45;
        else return -1;
        if (/neerja|swara|veena|heera|lekha|female|natural|neural/i.test(name)) score += 35;
        if (/prabhat|madhur|ravi|male/i.test(name)) score -= 25;
      } else {
        if (lang === 'en-in') score += 105;
        else if (lang === 'en-us' || lang === 'en-gb') score += 85;
        else if (lang.startsWith('en')) score += 65;
        else return -1;
        if (/neerja|veena|heera|samantha|aria|zira|jenny|google.*female|natural|neural/i.test(name)) score += 35;
        if (/guy|david|mark|alex|prabhat|male/i.test(name)) score -= 25;
      }
      return score;
    };

    let best: SpeechSynthesisVoice | null = null;
    let bestScore = -1;
    for (const v of voices) {
      const sc = scoreVoice(v);
      if (sc > bestScore) {
        bestScore = sc;
        best = v;
      }
    }
    return best;
  }

  private waitForVoices(timeoutMs = 450): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.resolve();
    }
    if (window.speechSynthesis.getVoices().length > 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        window.speechSynthesis.removeEventListener?.('voiceschanged', done);
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(done, timeoutMs);
      window.speechSynthesis.addEventListener?.('voiceschanged', done);
    });
  }

  private async speakWithBrowserSynthesis(
    text: string,
    language: TeachingLanguage,
    myToken: number,
    callbacks: SpeakCallbacks
  ): Promise<{ autoplayBlocked: boolean }> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      callbacks.onEnd?.();
      return { autoplayBlocked: false };
    }

    await this.waitForVoices(450);
    if (myToken !== this.runToken) return { autoplayBlocked: false };

    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const normalized = text.replace(/\bGURUGYAN\s+AI\b/gi, 'Guru Gyan AI');
    // Split into clean sentences so English segments use en-IN and Devanagari Hindi segments use hi-IN
    const rawParts = normalized
      .split(/(?<=[.!?।])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const segments = rawParts.length > 0 ? rawParts : [normalized];

    let startedAny = false;
    let wasAutoplayBlocked = false;
    const t0 = performance.now();

    const startAmplitudeWave = () => {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = window.setInterval(() => {
        if (myToken !== this.runToken) {
          window.clearInterval(this.fallbackTimer);
          return;
        }
        const dt = performance.now() - t0;
        callbacks.onAmplitude?.(
          0.25 + Math.abs(Math.sin(dt * 0.017) * Math.cos(dt * 0.007)) * 0.65
        );
      }, 45);
    };

    for (const seg of segments) {
      if (myToken !== this.runToken) break;

      const blocked = await new Promise<boolean>((resolve) => {
        const utterance = new SpeechSynthesisUtterance(seg);
        const segHasDevanagari = /[\u0900-\u097F]/.test(seg);
        const segHasGurmukhi = /[\u0A00-\u0A7F]/.test(seg);
        const segLang: TeachingLanguage = segHasGurmukhi
          ? 'Punjabi'
          : segHasDevanagari
          ? 'Hindi'
          : language;
        utterance.lang = segHasGurmukhi
          ? 'pa-IN'
          : segHasDevanagari
          ? 'hi-IN'
          : languageToBcp47(segLang);
        const preferredVoice = this.pickBestSpeechVoice(segLang, seg);
        if (preferredVoice) {
          utterance.voice = preferredVoice;
          utterance.lang = preferredVoice.lang;
        }
        utterance.rate = 0.96;
        utterance.pitch = 1.0;

        let segStarted = false;
        let settled = false;
        let guardTimer = 0;
        const done = (isBlocked: boolean) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guardTimer);
          resolve(isBlocked);
        };

        utterance.onstart = () => {
          if (myToken !== this.runToken) return;
          segStarted = true;
          if (!startedAny) {
            startedAny = true;
            callbacks.onStart?.('browser-synthesis');
            startAmplitudeWave();
          }
        };

        utterance.onend = () => done(false);
        utterance.onerror = (ev) => {
          const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
          if (!segStarted && !startedAny && (errCode === 'not-allowed' || errCode === 'audio-busy')) {
            callbacks.onAutoplayBlocked?.();
            done(true);
            return;
          }
          done(false);
        };

        try {
          if (myToken !== this.runToken) {
            done(false);
            return;
          }
          // Guarantee Web Audio buffer is stopped before browser speech starts
          if (this.activeSource) {
            try {
              this.activeSource.onended = null;
              this.activeSource.stop();
              this.activeSource.disconnect();
            } catch {
              // already stopped
            }
            this.activeSource = null;
          }
          if (!startedAny) {
            window.speechSynthesis.cancel();
          }
          window.speechSynthesis.speak(utterance);
        } catch {
          if (!segStarted && !startedAny && myToken === this.runToken) {
            callbacks.onAutoplayBlocked?.();
            done(true);
            return;
          }
          done(false);
        }

        // Guard if browser blocks speechSynthesis silently before user gesture
        guardTimer = window.setTimeout(() => {
          if (!segStarted && !startedAny && myToken === this.runToken) {
            // CRITICAL: cancel queued utterance so it cannot wake up later and speak over a newer voice!
            try {
              window.speechSynthesis.cancel();
            } catch {
              // ignore
            }
            callbacks.onAutoplayBlocked?.();
            done(true);
          }
        }, 1600);
      });

      if (blocked) {
        wasAutoplayBlocked = true;
        break;
      }
    }

    if (myToken === this.runToken) {
      window.clearInterval(this.fallbackTimer);
      this.isCurrentlyActive = false;
      this.activePriority = 0;
      callbacks.onAmplitude?.(0);
      callbacks.onEnd?.();
    }
    return { autoplayBlocked: wasAutoplayBlocked };
  }
}

export const teacherVoiceEngine = new TeacherVoiceEngine();
