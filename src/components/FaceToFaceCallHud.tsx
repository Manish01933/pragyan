import { useState } from 'react';
import {
  Camera,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Presentation,
  Send,
  SwitchCamera,
  UserRound,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { CameraPreset } from './ClassroomScene3D';
import type { LiveConnectionStatus, LiveDialogueEntry } from '../hooks/useLiveTeacher';
import type { TeachingLanguage } from '../types/classroom';

export interface FaceToFaceCallHudProps {
  language: TeachingLanguage;
  status: LiveConnectionStatus;
  isHandsFreeFallback: boolean;
  isTeacherSpeaking: boolean;
  isStudentSpeaking: boolean;
  isThinking: boolean;
  callDurationSec: number;
  micMuted: boolean;
  micLevel: number;
  cameraEnabled: boolean;
  cameraLoading?: boolean;
  cameraFacingMode: 'user' | 'environment';
  cameraPreset: CameraPreset;
  liveDialogue: LiveDialogueEntry[];
  liveError?: string | null;
  fallbackTeacherText?: string;
  fallbackStudentText?: string | null;
  onToggleMicMute: () => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onSwitchToNotebookCam: () => void;
  onSnapHomeworkPhoto?: () => void;
  onClearLiveError?: () => void;
  onToggleBoardView: () => void;
  onSendMessage: (text: string) => void;
  onEndCall: () => void;
}

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function LiveVoiceBars({ level, colorClass }: { level: number; colorClass: string }) {
  const clamped = Math.max(0.18, Math.min(1, level));
  const multipliers = [0.55, 1.0, 0.78, 0.48];
  return (
    <span aria-hidden="true" className="inline-flex h-4 items-center gap-0.5">
      {multipliers.map((m, idx) => (
        <span
          key={idx}
          className={`w-1 rounded-sm transition-transform duration-75 ${colorClass}`}
          style={{
            height: '14px',
            transform: `scaleY(${Math.max(0.22, Math.min(1, clamped * m + 0.14))})`,
          }}
        />
      ))}
    </span>
  );
}

export function FaceToFaceCallHud({
  language,
  status,
  isHandsFreeFallback,
  isTeacherSpeaking,
  isStudentSpeaking,
  isThinking,
  callDurationSec,
  micMuted,
  micLevel,
  cameraEnabled,
  cameraLoading = false,
  cameraFacingMode,
  cameraPreset,
  liveDialogue,
  liveError,
  fallbackTeacherText,
  fallbackStudentText,
  onToggleMicMute,
  onToggleCamera,
  onFlipCamera,
  onSwitchToNotebookCam,
  onSnapHomeworkPhoto,
  onClearLiveError,
  onToggleBoardView,
  onSendMessage,
  onEndCall,
}: FaceToFaceCallHudProps) {
  const [showTextInput, setShowTextInput] = useState(false);
  const [draftText, setDraftText] = useState('');

  const isHi = language === 'Hindi';
  const isConnecting = !isHandsFreeFallback && status === 'connecting';

  const statusText = isConnecting
    ? isHi
      ? 'प्रोफ़ेसर नोवा से जुड़ रहे हैं...'
      : 'Connecting to Professor Nova...'
    : isTeacherSpeaking
    ? isHi
      ? 'प्रोफ़ेसर नोवा बोल रही हैं'
      : 'Professor Nova is speaking'
    : isThinking
    ? isHi
      ? 'सोच रही हैं...'
      : 'Thinking...'
    : micMuted
    ? isHi
      ? 'माइक म्यूट है'
      : 'Microphone muted'
    : isStudentSpeaking
    ? isHi
      ? 'आपकी बात ध्यान से सुन रही हैं'
      : 'Listening closely to you...'
    : isHi
    ? 'खुलकर बोलिए — मैं सुन रही हूँ'
    : 'Listening — just speak naturally';

  // Display up to the 2 most recent live human exchanges cleanly above the call dock
  const recentLines: LiveDialogueEntry[] =
    liveDialogue.length > 0
      ? liveDialogue.slice(-2)
      : [
          ...(fallbackStudentText
            ? [{ id: 'fb_student', speaker: 'student' as const, text: fallbackStudentText }]
            : []),
          ...(fallbackTeacherText
            ? [{ id: 'fb_teacher', speaker: 'teacher' as const, text: fallbackTeacherText }]
            : []),
        ];

  return (
    <>
      {/* Top Floating Live Call Presence Pill (stays cleanly below header, never blocks face) */}
      <div className="pointer-events-none fixed top-[calc(3.75rem+env(safe-area-inset-top))] left-3 z-20 flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-slate-950/92 px-3 py-1.5 shadow-xl">
          {isConnecting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
          ) : (
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                isTeacherSpeaking
                  ? 'bg-sky-400'
                  : isStudentSpeaking
                  ? 'bg-emerald-400'
                  : 'bg-emerald-500'
              }`}
            />
          )}
          <div className="flex flex-col">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <span>{isHi ? 'आमने-सामने बात' : 'Face-to-Face'}</span>
              {!isConnecting && !isHandsFreeFallback && (
                <span className="font-mono text-[11px] text-emerald-300">
                  {formatDuration(callDurationSec)}
                </span>
              )}
              {isHandsFreeFallback && (
                <span className="text-[10px] font-medium text-amber-300">
                  {isHi ? 'हैंड्स-फ़्री वॉइस' : 'Hands-Free Voice'}
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-300">{statusText}</span>
          </div>
          {isTeacherSpeaking ? (
            <LiveVoiceBars level={0.85} colorClass="bg-sky-400" />
          ) : !micMuted && (isStudentSpeaking || micLevel > 0.08) ? (
            <LiveVoiceBars level={micLevel} colorClass="bg-emerald-400" />
          ) : null}
        </div>
      </div>

      {/* Bottom Face-to-Face Human Conversation Dock */}
      <div className="pointer-events-none fixed right-0 bottom-0 left-0 z-30 px-3 pb-[calc(0.85rem+env(safe-area-inset-bottom))] sm:px-5">
        <div className="pointer-events-auto mx-auto flex max-w-2xl flex-col gap-2">
          {/* Clear Camera / Live Status Error Banner inside Face-to-Face Call */}
          {liveError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-slate-950/95 px-3 py-2 text-xs text-amber-200 shadow-xl">
              <span className="min-w-0 flex-1">{liveError}</span>
              <div className="flex shrink-0 items-center gap-2">
                {onSnapHomeworkPhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearLiveError?.();
                      onSnapHomeworkPhoto();
                    }}
                    className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    {isHi ? 'फ़ोटो लें' : 'Snap Photo'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClearLiveError}
                  aria-label="Dismiss camera error"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Clean 2-Line Live Human Captions (Student & Professor Nova) */}
          {recentLines.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {recentLines.map((entry) => (
                <div
                  key={entry.id}
                  className={`max-w-[92%] rounded-xl border px-3 py-1.5 text-xs leading-snug shadow-lg sm:text-sm ${
                    entry.speaker === 'student'
                      ? 'self-end border-emerald-500/40 bg-emerald-950/92 text-emerald-100'
                      : 'self-start border-slate-700/90 bg-slate-950/92 text-slate-100'
                  }`}
                >
                  <span
                    className={`mr-1.5 text-[10px] font-bold uppercase tracking-wide ${
                      entry.speaker === 'student' ? 'text-emerald-300' : 'text-sky-300'
                    }`}
                  >
                    {entry.speaker === 'student'
                      ? isHi
                        ? 'आप:'
                        : 'You:'
                      : isHi
                      ? 'प्रो. नोवा:'
                      : 'Prof. Nova:'}
                  </span>
                  <span>{entry.text}</span>
                </div>
              ))}
            </div>
          )}

          {/* Optional Inline Text Message Bar during Face-to-Face Call */}
          {showTextInput && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = draftText.trim();
                if (!cleaned) return;
                onSendMessage(cleaned);
                setDraftText('');
                setShowTextInput(false);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950/96 p-1.5 shadow-2xl"
            >
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                autoFocus
                placeholder={
                  isHi
                    ? 'कॉल के बीच कोई सवाल या फॉर्मूला लिखें...'
                    : 'Type a question or formula during the call...'
                }
                className="h-11 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draftText.trim()}
                aria-label="Send message in live call"
                className="flex h-11 min-w-[44px] items-center justify-center rounded-lg bg-sky-600 px-3 text-white hover:bg-sky-500 disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowTextInput(false)}
                aria-label="Close text input"
                className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* Clean Video-Call Controls Bar (All 44px+ Touch Targets) */}
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-700/90 bg-slate-950/95 px-2.5 py-2 shadow-2xl sm:gap-3 sm:px-4">
            {/* 1. Mute / Unmute Mic */}
            <button
              type="button"
              onClick={onToggleMicMute}
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                micMuted
                  ? 'border-rose-500/70 bg-rose-600/20 text-rose-200 hover:bg-rose-600/35'
                  : 'border-emerald-500/60 bg-emerald-600/20 text-emerald-200 hover:bg-emerald-600/35'
              }`}
            >
              {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span className="hidden sm:inline">
                {micMuted ? (isHi ? 'अनम्यूट' : 'Unmute') : isHi ? 'माइक चालू' : 'Mic On'}
              </span>
            </button>

            {/* 2. Camera On/Off (Live WS mode) OR Snap Photo (Hands-Free Fallback) */}
            {!isHandsFreeFallback ? (
              <button
                type="button"
                disabled={cameraLoading}
                onClick={onToggleCamera}
                aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
                className={`flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                  cameraEnabled
                    ? 'border-sky-400/70 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400 hover:text-white'
                }`}
              >
                {cameraLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
                ) : cameraEnabled ? (
                  <Video className="h-4 w-4" />
                ) : (
                  <VideoOff className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">
                  {cameraLoading
                    ? isHi
                      ? 'कैमरा...'
                      : 'Opening...'
                    : cameraEnabled
                    ? cameraFacingMode === 'environment'
                      ? isHi
                        ? 'कॉपी कैम'
                        : 'Notebook'
                      : isHi
                      ? 'कैमरा चालू'
                      : 'Cam On'
                    : isHi
                    ? 'कैमरा'
                    : 'Camera'}
                </span>
              </button>
            ) : (
              onSnapHomeworkPhoto && (
                <button
                  type="button"
                  onClick={onSnapHomeworkPhoto}
                  aria-label="Take homework camera photo"
                  className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-emerald-400 hover:text-white"
                >
                  <Camera className="h-4 w-4 text-amber-300" />
                  <span className="hidden sm:inline">
                    {isHi ? 'कैमरा फ़ोटो' : 'Snap Photo'}
                  </span>
                </button>
              )
            )}

            {/* 3. Flip Camera (Face <-> Notebook) OR 1-Tap Show Notebook */}
            {!isHandsFreeFallback &&
              (cameraEnabled ? (
                <button
                  type="button"
                  disabled={cameraLoading}
                  onClick={onFlipCamera}
                  aria-label="Flip between front face camera and rear notebook camera"
                  title={
                    cameraFacingMode === 'user'
                      ? 'Switch to Rear Camera (Show Notebook)'
                      : 'Switch to Front Face Camera'
                  }
                  className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-emerald-400 hover:text-white disabled:opacity-60"
                >
                  <SwitchCamera className="h-4 w-4 text-emerald-300" />
                  <span className="hidden md:inline">
                    {cameraFacingMode === 'user'
                      ? isHi
                        ? 'कॉपी दिखाएं'
                        : 'Show Notebook'
                      : isHi
                      ? 'मेरा चेहरा'
                      : 'My Face'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cameraLoading}
                  onClick={onSwitchToNotebookCam}
                  aria-label="Show homework notebook on camera"
                  className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-emerald-400 hover:text-white disabled:opacity-60"
                >
                  <Camera className="h-4 w-4 text-amber-300" />
                  <span className="hidden md:inline">
                    {isHi ? 'कॉपी दिखाएं' : 'Notebook'}
                  </span>
                </button>
              ))}

            {/* 4. Toggle Eye-to-Eye vs Classroom Board View */}
            <button
              type="button"
              onClick={onToggleBoardView}
              aria-label={
                cameraPreset === 'teacher' ? 'Look at blackboard' : 'Zoom back to Professor Nova'
              }
              className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400 hover:text-white"
            >
              {cameraPreset === 'teacher' ? (
                <>
                  <Presentation className="h-4 w-4 text-amber-300" />
                  <span className="hidden md:inline">{isHi ? 'बोर्ड देखें' : 'Board'}</span>
                </>
              ) : (
                <>
                  <UserRound className="h-4 w-4 text-emerald-300" />
                  <span className="hidden md:inline">{isHi ? 'टीचर देखें' : 'Face View'}</span>
                </>
              )}
            </button>

            {/* 5. Type Message Mid-Call */}
            <button
              type="button"
              onClick={() => setShowTextInput((prev) => !prev)}
              aria-label="Type message during call"
              className={`flex h-12 min-w-[48px] items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors ${
                showTextInput
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400 hover:text-white'
              }`}
            >
              <Keyboard className="h-4 w-4" />
            </button>

            {/* 6. End Face-to-Face Call */}
            <button
              type="button"
              onClick={onEndCall}
              aria-label="End Face-to-Face conversation"
              className="flex h-12 min-w-[54px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white shadow-lg transition-colors hover:bg-rose-500"
            >
              <PhoneOff className="h-4 w-4" />
              <span className="hidden sm:inline">{isHi ? 'बंद करें' : 'End'}</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
