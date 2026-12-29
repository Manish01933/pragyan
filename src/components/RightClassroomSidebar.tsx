import { useState } from 'react';
import {
  Award,
  BookMarked,
  ChevronRight,
  ClipboardCheck,
  Globe2,
  HelpCircle,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  Radio,
  RotateCcw,
  Settings,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  TEACHING_MODES,
  type AutonomousDifficulty,
  type AutonomousSessionState,
  type GradeLevel,
  type TeachingLanguage,
  type TeachingMode,
  type WeakTopicRecord,
} from '../types/classroom';
import { BOARD_COLOR_THEMES, type BoardColorTheme } from '../three/whiteboardCanvas';
import type { CameraPreset, GraphicsQualityTier } from './ClassroomScene3D';

type RightSectionId = 'practice' | 'progress' | 'settings' | null;

interface RightClassroomSidebarProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  displayName: string;
  language: TeachingLanguage;
  gradeLevel: GradeLevel;
  teachingMode: TeachingMode;
  qualityTier: GraphicsQualityTier;
  boardColorTheme: BoardColorTheme;
  cameraPreset: CameraPreset;
  isFullscreen: boolean;
  isLiveVideo: boolean;
  autoTalkEnabled: boolean;
  disabled: boolean;
  autonomousSession: AutonomousSessionState;
  stats: { questionsAsked: number; lessonsCompleted: number };
  gkStats: {
    quizzesCompleted: number;
    bestStreak: number;
    totalCorrect: number;
    totalAnswered: number;
  };
  weakTopics: WeakTopicRecord[];
  onStartAutonomousGk: () => void;
  onStartAutonomousViva: () => void;
  onOpenGkHub: () => void;
  onOpenLessons: () => void;
  onStartPracticeTest: (subject: string, difficulty: AutonomousDifficulty) => void;
  onStartBlackboardQuiz: () => void;
  onResetAutonomousSession: () => void;
  onLanguageChange: (lang: TeachingLanguage) => void;
  onTeachingModeChange: (mode: TeachingMode) => void;
  onQualityTierChange: (tier: GraphicsQualityTier) => void;
  onBoardColorThemeChange: (theme: BoardColorTheme) => void;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onToggleFaceToFace: () => void;
  onToggleAutoTalk: () => void;
  onToggleFullscreen: () => void;
  onReplayWelcome: () => void;
  onOpenAdmin: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

const PRACTICE_SUBJECTS = [
  'General Knowledge',
  'Biology',
  'Physics',
  'Chemistry',
  'Mathematics',
  'History',
  'Geography',
  'Computer Science',
];

export function RightClassroomSidebar({
  open,
  onClose,
  user,
  displayName,
  language,
  gradeLevel,
  teachingMode,
  qualityTier,
  boardColorTheme,
  cameraPreset,
  isFullscreen,
  isLiveVideo,
  autoTalkEnabled,
  disabled,
  autonomousSession,
  stats,
  gkStats,
  weakTopics,
  onStartAutonomousGk,
  onStartAutonomousViva,
  onOpenGkHub,
  onOpenLessons,
  onStartPracticeTest,
  onStartBlackboardQuiz,
  onResetAutonomousSession,
  onLanguageChange,
  onTeachingModeChange,
  onQualityTierChange,
  onBoardColorThemeChange,
  onCameraPresetChange,
  onToggleFaceToFace,
  onToggleAutoTalk,
  onToggleFullscreen,
  onReplayWelcome,
  onOpenAdmin,
  onSignIn,
  onSignOut,
}: RightClassroomSidebarProps) {
  const [expanded, setExpanded] = useState<RightSectionId>('progress');
  const [practiceSubject, setPracticeSubject] = useState<string>('General Knowledge');
  const [practiceDifficulty, setPracticeDifficulty] = useState<AutonomousDifficulty>('medium');

  const isHindi = language === 'Hindi';
  const totalAnswered = autonomousSession.correctAnswers + autonomousSession.incorrectAnswers;
  const accuracy =
    totalAnswered > 0 ? Math.round((autonomousSession.correctAnswers / totalAnswered) * 100) : 0;
  const unresolvedWeakCount = weakTopics.filter((w) => !w.resolved).length;

  return (
    <>
      {open && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-[#0c1714]/55 lg:hidden"
        />
      )}

      <aside
        aria-label="Practice & Classroom Tools Sidebar"
        aria-hidden={!open}
        className={`fixed top-[calc(3.25rem+env(safe-area-inset-top))] bottom-0 right-0 z-40 flex w-[296px] max-w-[86vw] flex-col border-l border-[#2c463f]/90 bg-[#10211c]/97 text-stone-100 shadow-2xl transition-transform duration-250 ease-out ${
          open ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2c463f]/90 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              {isHindi ? 'परीक्षा व सेटिंग्स' : 'Tools & Progress'}
            </p>
            <p className="mt-0.5 text-xs text-stone-300/80">
              {displayName} · {gradeLevel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close right sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2f4b43] bg-[#182e28] text-stone-200 transition-colors hover:border-amber-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-3">
          {/* 1. GK & Viva */}
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                <Globe2 className="h-4 w-4 text-amber-400" />
                <span>{isHindi ? 'GK व ओरल वाइवा' : 'GK & Viva'}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onOpenGkHub();
                  onClose();
                }}
                className="text-[11px] font-medium text-amber-300 underline hover:text-white"
              >
                {isHindi ? 'सभी विषय' : 'Browse Hub'}
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onStartAutonomousGk();
                  onClose();
                }}
                className="min-h-[38px] rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
              >
                {isHindi ? 'GK सेशन शुरू' : 'Start GK Quiz'}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onStartAutonomousViva();
                  onClose();
                }}
                className="min-h-[38px] rounded-lg border border-amber-500/50 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-400 hover:text-white disabled:opacity-50"
              >
                {isHindi ? 'ओरल वाइवा' : 'Oral Viva'}
              </button>
            </div>
          </div>

          {/* 2. Lessons */}
          <button
            type="button"
            onClick={() => {
              onOpenLessons();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-900"
          >
            <span className="flex items-center gap-2.5">
              <BookMarked className="h-4 w-4 text-sky-400" />
              <span className="text-sm font-semibold text-white">
                {isHindi ? 'पाठ (Lessons)' : 'Lessons'}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </button>

          {/* 3. Practice Tests */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70">
            <button
              type="button"
              onClick={() => setExpanded((cur) => (cur === 'practice' ? null : 'practice'))}
              className="flex min-h-[44px] w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:text-sky-300"
            >
              <span className="flex items-center gap-2.5">
                <ClipboardCheck className="h-4 w-4 text-emerald-400" />
                <span>{isHindi ? 'प्रैक्टिस टेस्ट' : 'Practice Tests'}</span>
              </span>
              <ChevronRight
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  expanded === 'practice' ? 'rotate-90 text-emerald-400' : ''
                }`}
              />
            </button>

            {expanded === 'practice' && (
              <div className="space-y-2.5 border-t border-slate-800/80 px-3 py-3 text-xs">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    {isHindi ? 'विषय चुनें' : 'Subject'}
                  </label>
                  <select
                    value={practiceSubject}
                    onChange={(e) => setPracticeSubject(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                  >
                    {PRACTICE_SUBJECTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="mb-1 block text-[11px] text-slate-400">
                    {isHindi ? 'कठिनाई स्तर' : 'Difficulty'}
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['easy', 'medium', 'hard'] as const).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setPracticeDifficulty(diff)}
                        className={`h-8 rounded-lg border text-[11px] font-semibold capitalize transition-colors ${
                          practiceDifficulty === diff
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:text-white'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onStartPracticeTest(practiceSubject, practiceDifficulty);
                    onClose();
                  }}
                  className="min-h-[38px] w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
                >
                  {isHindi ? 'टेस्ट शुरू करें (10 प्रश्न)' : 'Launch 10-Question Test'}
                </button>
              </div>
            )}
          </div>

          {/* 4. Quiz (Blackboard Quiz) */}
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onStartBlackboardQuiz();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5 text-left transition-colors hover:border-amber-500/60 hover:bg-slate-900 disabled:opacity-50"
          >
            <span className="flex items-center gap-2.5">
              <HelpCircle className="h-4 w-4 text-amber-400" />
              <span>
                <span className="block text-sm font-semibold text-white">
                  {isHindi ? 'ब्लैकबोर्ड क्विज़' : 'Quiz'}
                </span>
                <span className="block text-[11px] text-slate-400">
                  {autonomousSession.currentQuestionNumber > 0 &&
                  autonomousSession.totalQuestions > 0
                    ? `Active: Q${autonomousSession.currentQuestionNumber}/${autonomousSession.totalQuestions} · Score ${autonomousSession.score}`
                    : isHindi
                    ? 'इंटरैक्टिव क्विज़ शुरू करें'
                    : 'Interactive blackboard quiz'}
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </button>

          {/* 5. Student Progress */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70">
            <button
              type="button"
              onClick={() => setExpanded((cur) => (cur === 'progress' ? null : 'progress'))}
              className="flex min-h-[44px] w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:text-sky-300"
            >
              <span className="flex items-center gap-2.5">
                <Award className="h-4 w-4 text-sky-400" />
                <span>{isHindi ? 'छात्र प्रगति' : 'Student Progress'}</span>
              </span>
              <ChevronRight
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  expanded === 'progress' ? 'rotate-90 text-sky-400' : ''
                }`}
              />
            </button>

            {expanded === 'progress' && (
              <div className="space-y-2.5 border-t border-slate-800/80 px-3 py-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                    <p className="text-[10px] text-slate-400">Session Score</p>
                    <p className="mt-0.5 font-display text-base font-bold text-emerald-300">
                      {autonomousSession.score}
                      <span className="text-xs font-normal text-slate-500">
                        /{Math.max(totalAnswered, autonomousSession.totalQuestions || 0)}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                    <p className="text-[10px] text-slate-400">Accuracy</p>
                    <p className="mt-0.5 font-display text-base font-bold text-sky-300">
                      {accuracy}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                    <p className="text-[10px] text-slate-400">Questions Asked</p>
                    <p className="mt-0.5 font-display text-base font-bold text-white">
                      {stats.questionsAsked}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                    <p className="text-[10px] text-slate-400">Best GK Streak</p>
                    <p className="mt-0.5 font-display text-base font-bold text-amber-300">
                      {gkStats.bestStreak}
                    </p>
                  </div>
                </div>

                {autonomousSession.mode !== 'idle' && (
                  <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-[11px]">
                    <span className="truncate text-slate-300">
                      {autonomousSession.subject} · {autonomousSession.state.replace(/_/g, ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={onResetAutonomousSession}
                      className="ml-2 shrink-0 text-amber-400 underline hover:text-amber-300"
                    >
                      Reset
                    </button>
                  </div>
                )}

                {unresolvedWeakCount > 0 && (
                  <p className="text-[11px] text-rose-300">
                    {unresolvedWeakCount} weak topic{unresolvedWeakCount > 1 ? 's' : ''} saved for revision in Study Materials.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 6. Settings (Language, Camera, Quality, Live Video, Mode, Account) */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70">
            <button
              type="button"
              onClick={() => setExpanded((cur) => (cur === 'settings' ? null : 'settings'))}
              className="flex min-h-[44px] w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:text-sky-300"
            >
              <span className="flex items-center gap-2.5">
                <Settings className="h-4 w-4 text-slate-300" />
                <span>{isHindi ? 'सेटिंग्स (Settings)' : 'Settings'}</span>
              </span>
              <ChevronRight
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  expanded === 'settings' ? 'rotate-90 text-sky-400' : ''
                }`}
              />
            </button>

            {expanded === 'settings' && (
              <div className="space-y-3 border-t border-slate-800/80 px-3 py-3 text-xs">
                {/* Language Switcher */}
                <div>
                  <span className="mb-1 block text-[11px] text-slate-400">
                    {isHindi ? 'भाषा (Language)' : 'Language'}
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { value: 'English', label: 'English' },
                        { value: 'Hindi', label: 'हिंदी' },
                        { value: 'Hinglish', label: 'Hinglish' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onLanguageChange(opt.value)}
                        className={`h-8 rounded-lg border text-xs font-semibold transition-colors ${
                          language === opt.value
                            ? 'border-amber-400 bg-amber-500 text-slate-950'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Camera View */}
                <div>
                  <span className="mb-1 block text-[11px] text-slate-400">Camera Angle</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'classroom', label: 'Room' },
                        { id: 'whiteboard', label: 'Board' },
                        { id: 'teacher', label: 'Professor' },
                      ] as const
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => onCameraPresetChange(cam.id)}
                        className={`h-8 rounded-lg border text-xs font-medium transition-colors ${
                          cameraPreset === cam.id
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:text-white'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Teaching Mode */}
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Teaching Mode</label>
                  <select
                    value={teachingMode}
                    onChange={(e) => onTeachingModeChange(e.target.value as TeachingMode)}
                    className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs font-medium text-amber-300 focus:border-amber-400 focus:outline-none"
                  >
                    {TEACHING_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m} MODE
                      </option>
                    ))}
                  </select>
                </div>

                {/* Blackboard Screen Colour */}
                <div>
                  <span className="mb-1.5 block text-[11px] text-slate-400">
                    {isHindi ? 'ब्लैकबोर्ड स्क्रीन कलर' : 'Blackboard Screen Colour'}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['black', 'green', 'red', 'blue'] as const).map((colorId) => {
                      const theme = BOARD_COLOR_THEMES[colorId];
                      const active = boardColorTheme === colorId;
                      return (
                        <button
                          key={colorId}
                          type="button"
                          onClick={() => onBoardColorThemeChange(colorId)}
                          className={`flex h-9 items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                              : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600 hover:text-white'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 rounded-sm border border-white/30"
                            style={{ backgroundColor: theme.swatch }}
                          />
                          <span className="truncate">
                            {isHindi ? `${theme.labelHi} (${theme.label})` : theme.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3D Graphics Quality */}
                <div>
                  <span className="mb-1 block text-[11px] text-slate-400">3D Graphics Quality</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'high', label: 'High' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'performance', label: 'Perf' },
                      ] as const
                    ).map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onQualityTierChange(q.id)}
                        className={`h-8 rounded-lg border text-xs font-medium transition-colors ${
                          qualityTier === q.id
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:text-white'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Video, Auto-Talk, Fullscreen & Welcome */}
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onToggleFaceToFace();
                      onClose();
                    }}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      isLiveVideo
                        ? 'border-rose-500 bg-rose-600/25 text-rose-200'
                        : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:border-emerald-400'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>{isLiveVideo ? 'End Live' : 'Live Video'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleAutoTalk}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      autoTalkEnabled
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>{autoTalkEnabled ? 'Auto On' : 'Auto Talk'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleFullscreen}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 text-xs text-slate-300 hover:text-white"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                    <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onReplayWelcome();
                      onClose();
                    }}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 text-xs text-amber-300 hover:text-amber-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Welcome</span>
                  </button>
                </div>

                {/* Account Sign-In / Sign-Out */}
                <div className="border-t border-slate-800 pt-2.5">
                  {user ? (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-950 text-xs font-medium text-slate-300 hover:border-rose-500/50 hover:text-rose-200"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out ({user.displayName || displayName})</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-sky-600 text-xs font-semibold text-white hover:bg-sky-500"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>Sign in with Google</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 7. Admin Portal (Date-wise Student ID PDFs) */}
          <button
            type="button"
            onClick={() => {
              onOpenAdmin();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-amber-500/35 bg-amber-950/20 px-3 py-2.5 text-left transition-colors hover:border-amber-400 hover:bg-amber-950/40"
          >
            <span className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-amber-400" />
              <span>
                <span className="block text-sm font-semibold text-amber-100">
                  {isHindi ? 'Admin पोर्टल (PDF फ़ॉर्म)' : 'Admin Portal'}
                </span>
                <span className="block text-[11px] text-amber-300/75">
                  {isHindi ? 'तारीख अनुसार Student ID PDF' : 'Date-wise Student ID PDFs'}
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-amber-400/80" />
          </button>
        </nav>
      </aside>
    </>
  );
}
