import type { TeachingLanguage } from '../types/classroom';

export type ActiveTtsProviderName = 'gemini-tts' | 'browser-synthesis' | 'muted';
export type ActiveSttProviderName = 'gemini-transcribe' | 'browser-speech-recognition';

export interface TtsSynthesisResult {
  provider: ActiveTtsProviderName;
  autoplayBlocked?: boolean;
  fallbackReason?: string;
}

export interface BrowserSpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function getBrowserSpeechRecognitionCtor(): (new () => BrowserSpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognitionLike;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function languageToBcp47(language: TeachingLanguage): string {
  if (language === 'Hindi') return 'hi-IN';
  if (language === 'Punjabi') return 'pa-IN';
  if (language === 'Hinglish') return 'en-IN';
  return 'en-US';
}

export interface VoiceCapabilities {
  hasMediaRecorder: boolean;
  hasBrowserSpeechRecognition: boolean;
  hasBrowserSpeechSynthesis: boolean;
}

export function detectVoiceCapabilities(): VoiceCapabilities {
  if (typeof window === 'undefined') {
    return {
      hasMediaRecorder: false,
      hasBrowserSpeechRecognition: false,
      hasBrowserSpeechSynthesis: false,
    };
  }
  return {
    hasMediaRecorder: Boolean(
      typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined'
    ),
    hasBrowserSpeechRecognition: Boolean(getBrowserSpeechRecognitionCtor()),
    hasBrowserSpeechSynthesis: 'speechSynthesis' in window,
  };
}
