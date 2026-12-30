import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Flame,
  Gauge,
  Loader2,
  Mic,
  Newspaper,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Timer,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  CUSTOM_GOVT_EXAM_DEFAULT_SUBJECTS,
  GOVT_EXAM_PRESETS,
  type CurrentAffairsCapsule,
  type GovtDailyTask,
  type GovtExamPlan,
  type GovtExamPreset,
  type GovtLeaderboardEntry,
  type GovtMistakeItem,
  type GovtMockHistoryItem,
  type GovtSpeedGymBest,
} from '../data/govtExams';
import { downloadReadinessCardPng } from '../lib/govtReportExport';
import type { TeachingLanguage } from '../types/classroom';

export type GovtDifficulty = 'easy' | 'medium' | 'hard' | 'mixed';

export interface StartGovtMockPayload {
  examId: string;
  examName: string;
  subjectLabel: string;
  topic: string;
  questionCount: number;
  difficulty: GovtDifficulty;
  marksPerCorrect: number;
  negativeMark: number;
  durationSec: number;
}

interface GovtExamPrepPanelProps {
  language: TeachingLanguage;
  studentName: string;
  currentUserId?: string;
  isSignedIn: boolean;
  mockHistory: GovtMockHistoryItem[];
  mistakeBook: GovtMistakeItem[];
  examPlan: GovtExamPlan;
  speedGymBest: GovtSpeedGymBest;
  leaderboard: GovtLeaderboardEntry[];
  leaderboardLoading: boolean;
  busyAction: string | null;
  onRefreshLeaderboard: (examFilter: string) => void;
  onOpenSpeedGym: () => void;
  onSignIn: () => void;
  onUpdateExamPlan: (updater: (prev: GovtExamPlan) => GovtExamPlan) => void;
  onToggleDailyTask: (taskId: string) => void;
  onAddDailyTask: (title: string, subjectTag: string) => void;
  onDeleteDailyTask: (taskId: string) => void;
  onResetDefaultTasks: (examShortName: string) => void;
  onDeleteMockHistory: (mockId: string) => void;
  onToggleMistakeMastered: (mistakeId: string) => void;
  onDeleteMistake: (mistakeId: string) => void;
  onAskMistakeOnBoard: (mistake: GovtMistakeItem) => void;
  onTeachShortcutTopic: (params: {
    examName: string;
    subjectLabel: string;
    topic: string;
    mode: 'tricks' | 'pyq' | 'concept';
  }) => void;
  onStartMockTest: (payload: StartGovtMockPayload) => void;
  onStartDailyPlan: (params: {
    examName: string;
    dailyHours: string;
    targetWeeks: string;
    weakSubject?: string;
  }) => void;
  onStartInterviewViva: (params: { examName: string; topic: string }) => void;
  onGenerateCheatSheet: (params: { examName: string; subjectLabel: string; topic: string }) => void;
  onTeachCurrentAffairsItem: (params: {
    examName: string;
    headline: string;
    summary: string;
    examTip: string;
  }) => void;
  onQuizCurrentAffairs: (params: { examName: string; capsuleSummary: string }) => void;
  initialTab?: GovtPrepTab;
}

export type GovtPrepTab =
  | 'teach'
  | 'mock'
  | 'current'
  | 'analytics'
  | 'mistakes'
  | 'plan'
  | 'rankings';

const QUESTION_COUNTS = [5, 10, 15, 20] as const;
const DAILY_HOURS = ['1 hr', '2 hrs', '4 hrs', '6 hrs'] as const;
const TARGET_WEEKS = ['4 weeks', '8 weeks', '12 weeks', '24 weeks'] as const;
const CA_CATEGORIES = ['All', 'Polity', 'Economy', 'ISRO/Tech', 'Defence', 'Sports', 'Awards'] as const;
const CA_CACHE_KEY = 'gurugyan_govt_ca_capsule_v1';

export function GovtExamPrepPanel({
  language,
  studentName,
  currentUserId,
  isSignedIn,
  mockHistory,
  mistakeBook,
  examPlan,
  speedGymBest,
  leaderboard,
  leaderboardLoading,
  busyAction,
  onRefreshLeaderboard,
  onOpenSpeedGym,
  onSignIn,
  onUpdateExamPlan,
  onToggleDailyTask,
  onAddDailyTask,
  onDeleteDailyTask,
  onResetDefaultTasks,
  onDeleteMockHistory,
  onToggleMistakeMastered,
  onDeleteMistake,
  onAskMistakeOnBoard,
  onTeachShortcutTopic,
  onStartMockTest,
  onStartDailyPlan,
  onStartInterviewViva,
  onGenerateCheatSheet,
  onTeachCurrentAffairsItem,
  onQuizCurrentAffairs,
  initialTab,
}: GovtExamPrepPanelProps) {
  const isHi = language === 'Hindi';
  const isPa = language === 'Punjabi';

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [customTopic, setCustomTopic] = useState('');
  const [prepStyle, setPrepStyle] = useState<GovtPrepTab>(initialTab || 'teach');
  const [rankFilter, setRankFilter] = useState<string>('All');

  useEffect(() => {
    if (initialTab) setPrepStyle(initialTab);
  }, [initialTab]);

  // Flexible Mock Test config
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<GovtDifficulty>('mixed');
  const [negativeMarkEnabled, setNegativeMarkEnabled] = useState<boolean>(true);

  // Daily Checklist input
  const [newTaskText, setNewTaskText] = useState('');

  // Mistake Book filter
  const [mistakeFilter, setMistakeFilter] = useState<'pending' | 'mastered'>('pending');

  // Current Affairs Capsule state (cached locally per session/day)
  const [caCategory, setCaCategory] = useState<string>('All');
  const [caLoading, setCaLoading] = useState(false);
  const [caError, setCaError] = useState<string | null>(null);
  const [caCapsule, setCaCapsule] = useState<CurrentAffairsCapsule | null>(() => {
    try {
      const raw = localStorage.getItem(CA_CACHE_KEY);
      return raw ? (JSON.parse(raw) as CurrentAffairsCapsule) : null;
    } catch {
      return null;
    }
  });

  const selectedExamId = examPlan.targetExamId || 'ssc';
  const customExamName = examPlan.customExamName || '';
  const dailyHours = examPlan.dailyHours || '2 hrs';
  const targetWeeks = examPlan.targetWeeks || '8 weeks';

  const isCustomExam = selectedExamId === 'custom';
  const activePreset: GovtExamPreset | null = useMemo(
    () => GOVT_EXAM_PRESETS.find((p) => p.id === selectedExamId) || null,
    [selectedExamId]
  );

  const effectiveExamName = isCustomExam
    ? customExamName.trim() || (isHi ? 'सरकारी नौकरी परीक्षा' : 'Government Exam')
    : activePreset?.name || 'SSC';

  const effectiveShortName = isCustomExam
    ? customExamName.trim().slice(0, 14) || 'Custom'
    : activePreset?.shortName || 'SSC';

  const subjects = activePreset?.subjects || CUSTOM_GOVT_EXAM_DEFAULT_SUBJECTS;
  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) || null;
  const effectiveSubjectLabel = activeSubject
    ? isHi
      ? activeSubject.labelHi
      : activeSubject.label
    : isHi
    ? 'मिक्स (सभी विषय)'
    : 'Full Mix (All Subjects)';

  const marksPerCorrect = activePreset?.marksPerCorrect ?? 1;
  const negativeMark = negativeMarkEnabled ? (activePreset?.negativeMark ?? 0.25) : 0;
  const secPerQuestion = activePreset?.defaultSecPerQuestion ?? 50;

  const avgAccuracy = useMemo(() => {
    if (mockHistory.length === 0) return 0;
    const sum = mockHistory.reduce((acc, item) => acc + item.accuracyPct, 0);
    return Math.round(sum / mockHistory.length);
  }, [mockHistory]);

  // Subject-wise accuracy analytics from mockHistory
  const subjectAnalytics = useMemo(() => {
    const map = new Map<string, { totalAcc: number; count: number; totalCorrect: number; totalWrong: number }>();
    for (const item of mockHistory) {
      const key = item.subjectLabel || 'Full Mix';
      const cur = map.get(key) || { totalAcc: 0, count: 0, totalCorrect: 0, totalWrong: 0 };
      cur.totalAcc += item.accuracyPct;
      cur.count += 1;
      cur.totalCorrect += item.correct;
      cur.totalWrong += item.wrong;
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .map(([label, stats]) => ({
        label,
        avgAcc: Math.round(stats.totalAcc / stats.count),
        attempts: stats.count,
        correct: stats.totalCorrect,
        wrong: stats.totalWrong,
      }))
      .sort((a, b) => a.avgAcc - b.avgAcc);
  }, [mockHistory]);

  const weakestSubject = subjectAnalytics.length > 0 ? subjectAnalytics[0] : null;
  const recentTrend = useMemo(() => mockHistory.slice(0, 8).reverse(), [mockHistory]);

  const pendingMistakesCount = useMemo(
    () => mistakeBook.filter((m) => !m.mastered).length,
    [mistakeBook]
  );

  const filteredMistakes = useMemo(
    () =>
      mistakeBook.filter((m) => (mistakeFilter === 'mastered' ? m.mastered : !m.mastered)),
    [mistakeBook, mistakeFilter]
  );

  const doneTasksCount = examPlan.tasks.filter((t) => t.done).length;

  useEffect(() => {
    if (caCapsule) {
      try {
        localStorage.setItem(CA_CACHE_KEY, JSON.stringify(caCapsule));
      } catch {
        // ignore storage errors
      }
    }
  }, [caCapsule]);

  const loadCurrentAffairs = useCallback(
    async (categoryOverride?: string) => {
      const cat = categoryOverride ?? caCategory;
      setCaLoading(true);
      setCaError(null);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 32000);
      try {
        const res = await fetch('/api/tutor/govt-current-affairs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            examName: effectiveExamName,
            language,
            focusCategory: cat,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as CurrentAffairsCapsule & {
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.items) || data.items.length === 0) {
          throw new Error(data.error || 'Could not fetch current affairs right now.');
        }
        setCaCapsule(data);
      } catch (err) {
        setCaError(
          err instanceof DOMException && err.name === 'AbortError'
            ? isHi
              ? 'Current Affairs लोड होने में समय ज़्यादा लगा। कृपया दोबारा कोशिश करें।'
              : 'Request timed out. Please retry.'
            : err instanceof Error
            ? err.message
            : 'Failed to load current affairs.'
        );
      } finally {
        window.clearTimeout(timeoutId);
        setCaLoading(false);
      }
    },
    [caCategory, effectiveExamName, isHi, language]
  );

  const launchMock = (topicOverride?: string, subjectLabelOverride?: string) => {
    const subLabel = subjectLabelOverride || effectiveSubjectLabel;
    const topic =
      (topicOverride || customTopic).trim() ||
      (activeSubject ? `${activeSubject.label} (${effectiveExamName})` : `${effectiveExamName} Full Pattern`);
    onStartMockTest({
      examId: selectedExamId,
      examName: effectiveExamName,
      subjectLabel: subLabel,
      topic,
      questionCount,
      difficulty,
      marksPerCorrect,
      negativeMark,
      durationSec: questionCount * secPerQuestion,
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Readiness & Streak Strip */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-2.5">
        <div className="text-center">
          <div className="flex items-center justify-center gap-0.5 font-mono text-sm font-bold text-emerald-300">
            <ClipboardCheck className="h-3.5 w-3.5" />
            {mockHistory.length}
          </div>
          <div className="text-[9px] text-slate-300">
            {isHi ? 'मॉक टेस्ट' : isPa ? 'ਮੌਕ' : 'Mocks'}
          </div>
        </div>
        <div className="border-l border-slate-800 text-center">
          <div className="flex items-center justify-center gap-0.5 font-mono text-sm font-bold text-amber-300">
            <Award className="h-3.5 w-3.5" />
            {avgAccuracy}%
          </div>
          <div className="text-[9px] text-slate-300">
            {isHi ? 'सटीकता' : isPa ? 'ਸ਼ੁੱਧਤਾ' : 'Accuracy'}
          </div>
        </div>
        <div className="border-l border-slate-800 text-center">
          <div className="flex items-center justify-center gap-0.5 font-mono text-sm font-bold text-orange-300">
            <Flame className="h-3.5 w-3.5" />
            {examPlan.streakCount}
          </div>
          <div className="text-[9px] text-slate-300">
            {isHi ? 'स्ट्रीक' : 'Streak'}
          </div>
        </div>
        <div className="border-l border-slate-800 text-center">
          <div className="flex items-center justify-center gap-0.5 pt-0.5 font-mono text-[11px] font-bold text-sky-300">
            {isSignedIn && <Cloud className="h-3 w-3 shrink-0 text-emerald-300" />}
            <span className="truncate">{effectiveShortName}</span>
          </div>
          <div className="text-[9px] text-slate-300">
            {isSignedIn ? (isHi ? 'क्लाउड सेव' : 'Cloud Sync') : isHi ? 'टारगेट' : 'Target'}
          </div>
        </div>
      </div>

      {/* 1. Compact Exam Selector (Any Govt Exam or Custom!) */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Target className="h-3.5 w-3.5 text-amber-400" />
            <span>
              {isHi
                ? '1. परीक्षा चुनें'
                : isPa
                ? '1. ਪੇਪਰ ਚੁਣੋ'
                : '1. Target Exam'}
            </span>
          </h3>
          {activePreset && (
            <span className="text-[10px] font-medium text-emerald-300">
              +{activePreset.marksPerCorrect} / -{activePreset.negativeMark}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {GOVT_EXAM_PRESETS.map((preset) => {
            const active = selectedExamId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onUpdateExamPlan((prev) => ({
                    ...prev,
                    targetExamId: preset.id,
                    updatedAtMs: Date.now(),
                  }));
                  setSelectedSubjectId('all');
                }}
                className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-white'
                    : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-semibold">{preset.shortName}</span>
                  {active && <CheckCircle2 className="h-3 w-3 shrink-0 text-amber-300" />}
                </div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              onUpdateExamPlan((prev) => ({
                ...prev,
                targetExamId: 'custom',
                updatedAtMs: Date.now(),
              }));
              setSelectedSubjectId('all');
            }}
            className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
              isCustomExam
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-dashed border-slate-700 bg-slate-900/60 text-slate-300 hover:border-sky-400/70'
            }`}
          >
            <div className="flex items-center gap-1 text-[11px] font-semibold">
              <Sparkles className="h-3 w-3 shrink-0 text-sky-300" />
              <span className="truncate">{isHi ? 'Custom' : 'Custom'}</span>
            </div>
          </button>
        </div>

        {isCustomExam && (
          <input
            type="text"
            value={customExamName}
            onChange={(e) =>
              onUpdateExamPlan((prev) => ({
                ...prev,
                customExamName: e.target.value,
                updatedAtMs: Date.now(),
              }))
            }
            placeholder={
              isHi
                ? 'जैसे: PSSSB Clerk, Delhi Police, Haryana CET, DRDO...'
                : 'e.g., PSSSB Clerk, Delhi Police, Haryana CET, Forest Guard...'
            }
            className="w-full rounded-lg border border-sky-500/50 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
          />
        )}
      </section>

      {/* 2. Phase 3 Flexible Mode Tabs (4x2 Grid) */}
      <section className="space-y-1.5">
        <div className="grid grid-cols-4 gap-1">
          {[
            { id: 'teach', icon: Zap, label: isHi ? 'Tricks' : 'Tricks' },
            { id: 'mock', icon: Timer, label: isHi ? 'मॉक' : 'Mock' },
            { id: 'current', icon: Newspaper, label: isHi ? 'Current' : 'News' },
            { id: 'analytics', icon: BarChart3, label: isHi ? 'रिपोर्ट' : 'Report' },
            {
              id: 'mistakes',
              icon: BookMarked,
              label: isHi ? 'गलतियाँ' : 'Mistakes',
              badge: pendingMistakesCount > 0 ? pendingMistakesCount : undefined,
            },
            {
              id: 'plan',
              icon: CalendarClock,
              label: isHi ? 'प्लान' : 'Plan',
            },
            {
              id: 'rankings',
              icon: Trophy,
              label: isHi ? 'रैंक' : 'Rank',
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = prepStyle === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPrepStyle(tab.id as GovtPrepTab);
                  if (tab.id === 'rankings' && isSignedIn) {
                    onRefreshLeaderboard(rankFilter);
                  }
                }}
                className={`relative flex items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="absolute -top-1 -right-1 rounded-full bg-rose-500 px-1 text-[8px] font-bold leading-tight text-white">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenSpeedGym}
            className="flex items-center justify-center gap-1 rounded-lg border border-amber-500/50 bg-amber-950/35 px-1 py-2 text-[10px] font-bold text-amber-200 transition-colors hover:border-amber-400 hover:bg-amber-950/55"
          >
            <Gauge className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{isHi ? 'Speed' : 'Speed'}</span>
          </button>
        </div>
      </section>

      {/* Shared Subject Picker & Topic Input (for teach & mock modes) */}
      {(prepStyle === 'teach' || prepStyle === 'mock') && (
        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSubjectId('all')}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                selectedSubjectId === 'all'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
              }`}
            >
              {isHi ? 'सभी विषय' : 'All Mix'}
            </button>
            {subjects.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedSubjectId(sub.id)}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                  selectedSubjectId === sub.id
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
                }`}
              >
                {isHi ? sub.labelHi : sub.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder={
              isHi
                ? 'कोई भी टॉपिक लिखें (जैसे: Percentage short tricks, Constitution...)'
                : 'Type any topic (e.g., Profit & Loss tricks, Fundamental Rights...)'
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
          />

          {activeSubject && (
            <div className="flex flex-wrap gap-1">
              {activeSubject.topics.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCustomTopic(t)}
                  className="rounded border border-slate-800 bg-slate-950 px-2 py-0.5 text-[10px] text-slate-300 hover:border-emerald-400/70 hover:text-emerald-200"
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 1: Tricks / Concept / PYQ / Cheat-Sheet */}
      {prepStyle === 'teach' && (
        <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() =>
              onTeachShortcutTopic({
                examName: effectiveExamName,
                subjectLabel: effectiveSubjectLabel,
                topic:
                  customTopic.trim() ||
                  activeSubject?.topics[0] ||
                  `${effectiveExamName} High-Weightage Topics`,
                mode: 'tricks',
              })
            }
            className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <Zap className="h-4 w-4" />
            <span>{isHi ? 'Shortcut Tricks से सीखें' : 'Learn Shortcut Tricks'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onTeachShortcutTopic({
                examName: effectiveExamName,
                subjectLabel: effectiveSubjectLabel,
                topic:
                  customTopic.trim() ||
                  activeSubject?.topics[0] ||
                  `${effectiveExamName} Important Questions`,
                mode: 'pyq',
              })
            }
            className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            <Play className="h-4 w-4" />
            <span>{isHi ? 'PYQ प्रैक्टिस शुरू करें' : 'Start PYQ Drill'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onTeachShortcutTopic({
                examName: effectiveExamName,
                subjectLabel: effectiveSubjectLabel,
                topic:
                  customTopic.trim() ||
                  activeSubject?.topics[0] ||
                  `${effectiveExamName} Core Concept`,
                mode: 'concept',
              })
            }
            className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-sky-400"
          >
            <BookOpen className="h-4 w-4 text-sky-400" />
            <span>{isHi ? 'बेसिक से समझें' : 'Learn from Basics'}</span>
          </button>

          <button
            type="button"
            disabled={busyAction === 'sheet'}
            onClick={() =>
              onGenerateCheatSheet({
                examName: effectiveExamName,
                subjectLabel: effectiveSubjectLabel,
                topic:
                  customTopic.trim() ||
                  activeSubject?.topics[0] ||
                  `${effectiveExamName} Cheat Sheet`,
              })
            }
            className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-amber-400 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-amber-300" />
            <span>{isHi ? 'Revision Cheat-Sheet' : 'Quick Cheat-Sheet'}</span>
          </button>
        </div>
      )}

      {/* TAB 2: Timed Negative-Marking Mock Test */}
      {prepStyle === 'mock' && (
        <div className="space-y-3 rounded-xl border border-amber-500/35 bg-slate-900/90 p-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {isHi ? 'प्रश्नों की संख्या' : 'Questions'}
              </label>
              <div className="grid grid-cols-4 gap-1">
                {QUESTION_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setQuestionCount(cnt)}
                    className={`rounded-md border py-1.5 font-mono text-xs font-bold ${
                      questionCount === cnt
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {isHi ? 'कठिनाई स्तर' : 'Difficulty'}
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as GovtDifficulty)}
                className="h-[34px] w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs text-white focus:border-amber-400 focus:outline-none"
              >
                <option value="mixed">{isHi ? 'मिक्स (Exam Level)' : 'Mixed (Exam Level)'}</option>
                <option value="easy">{isHi ? 'आसान (Foundation)' : 'Easy (Foundation)'}</option>
                <option value="medium">{isHi ? 'मध्यम (Moderate)' : 'Moderate'}</option>
                <option value="hard">{isHi ? 'कठिन (Tier-2 / PO)' : 'Hard (Tier-2 / PO)'}</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200">
            <span>
              {isHi
                ? `नेगेटिव मार्किंग (+${marksPerCorrect} / -${activePreset?.negativeMark ?? 0.25})`
                : `Negative Marking (+${marksPerCorrect} / -${activePreset?.negativeMark ?? 0.25})`}
            </span>
            <input
              type="checkbox"
              checked={negativeMarkEnabled}
              onChange={(e) => setNegativeMarkEnabled(e.target.checked)}
              className="h-4 w-4 accent-amber-500"
            />
          </label>

          <button
            type="button"
            onClick={() => launchMock()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <Timer className="h-4 w-4" />
            <span>
              {isHi
                ? `मॉक टेस्ट शुरू करें (${questionCount} Q · ${Math.ceil((questionCount * secPerQuestion) / 60)} min)`
                : `Start Timed Mock (${questionCount} Q · ${Math.ceil((questionCount * secPerQuestion) / 60)} min)`}
            </span>
          </button>
        </div>
      )}

      {/* TAB 3: Daily Current Affairs Capsule */}
      {prepStyle === 'current' && (
        <div className="space-y-3 rounded-xl border border-sky-500/30 bg-slate-900/90 p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-white">
                {isHi ? 'दैनिक Current Affairs कैप्सूल' : 'Daily Current Affairs Capsule'}
              </h4>
              <p className="text-[10px] text-slate-400">
                {caCapsule
                  ? `${caCapsule.dateLabel}${caCapsule.grounded ? ' · Web Verified' : ''}`
                  : isHi
                  ? `${effectiveShortName} के लिए ताज़ा परीक्षा खबरें`
                  : `Exam-ready headlines for ${effectiveShortName}`}
              </p>
            </div>
            <button
              type="button"
              disabled={caLoading}
              onClick={() => void loadCurrentAffairs()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {caLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>{caCapsule ? (isHi ? 'ताज़ा करें' : 'Refresh') : isHi ? 'लोड करें' : 'Load Today'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {CA_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCaCategory(cat);
                  if (caCapsule) void loadCurrentAffairs(cat);
                }}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  caCategory === cat
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {caError && <p className="text-xs text-rose-300">{caError}</p>}

          {!caCapsule && !caLoading && !caError && (
            <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center">
              <Newspaper className="mx-auto h-6 w-6 text-sky-400" />
              <p className="mt-2 text-xs text-slate-300">
                {isHi
                  ? 'आज की परीक्षा-उपयोगी Current Affairs सुर्ख़ियाँ, MCQ टिप्स और क्विज़ पाने के लिए "लोड करें" दबाएँ।'
                  : 'Tap "Load Today" to fetch today’s exam-focused Current Affairs highlights and MCQ angles.'}
              </p>
            </div>
          )}

          {caCapsule && (
            <>
              <button
                type="button"
                onClick={() =>
                  onQuizCurrentAffairs({
                    examName: effectiveExamName,
                    capsuleSummary: caCapsule.items.map((it) => it.headline).join('; '),
                  })
                }
                className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>
                  {isHi ? 'इन खबरों पर 5-Q क्विज़ लें' : 'Test Me on Today’s News (5-Q Quiz)'}
                </span>
              </button>

              <div className="space-y-2">
                {caCapsule.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/90 p-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                        {item.category}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onTeachCurrentAffairsItem({
                            examName: effectiveExamName,
                            headline: item.headline,
                            summary: item.summary,
                            examTip: item.examTip,
                          })
                        }
                        className="text-[10px] font-semibold text-amber-300 underline hover:text-amber-200"
                      >
                        {isHi ? 'बोर्ड पर समझें' : 'Teach'}
                      </button>
                    </div>
                    <p className="mt-1.5 font-semibold text-white">{item.headline}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">{item.summary}</p>
                    <p className="mt-1.5 rounded bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
                      <strong>{isHi ? 'MCQ Tip: ' : 'Exam Tip: '}</strong>
                      {item.examTip}
                    </p>
                  </div>
                ))}
              </div>

              {caCapsule.sources.length > 0 && (
                <div className="border-t border-slate-800 pt-2">
                  <p className="mb-1 text-[10px] font-semibold text-slate-400">
                    {isHi ? 'स्रोत (Sources)' : 'Grounded Sources'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {caCapsule.sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-950 px-2 py-0.5 text-[10px] text-sky-300 hover:border-sky-500"
                      >
                        <span className="max-w-[140px] truncate">{src.title}</span>
                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: Exam Analytics & Weak-Subject Mastery */}
      {prepStyle === 'analytics' && (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          {mockHistory.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center">
              <BarChart3 className="mx-auto h-6 w-6 text-amber-400" />
              <p className="mt-2 text-xs text-slate-300">
                {isHi
                  ? 'पहला मॉक टेस्ट देते ही यहाँ आपका स्कोर ग्राफ़ और कमज़ोर विषय रिपोर्ट दिखेगी।'
                  : 'Complete your first mock test to unlock your score trend chart and weak-subject breakdown.'}
              </p>
              <button
                type="button"
                onClick={() => setPrepStyle('mock')}
                className="mt-3 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                {isHi ? 'मॉक टेस्ट शुरू करें' : 'Start First Mock'}
              </button>
            </div>
          ) : (
            <>
              {/* Readiness Card PNG Export */}
              <button
                type="button"
                onClick={() =>
                  downloadReadinessCardPng({
                    studentName: studentName || 'Aspirant',
                    examName: effectiveExamName,
                    mocksDone: mockHistory.length,
                    avgAccuracy,
                    streakCount: examPlan.streakCount,
                    speedBestQpm: speedGymBest.bestQpm,
                  })
                }
                className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {isHi ? 'Readiness Card डाउनलोड करें (PNG)' : 'Download Readiness Card (PNG)'}
                </span>
              </button>

              {/* Weakest Subject 1-Tap Fix Banner */}
              {weakestSubject && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/25 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-300">
                        {isHi ? 'सबसे ज़्यादा ध्यान चाहिए' : 'Needs Most Focus'}
                      </p>
                      <p className="truncate text-xs font-bold text-white">
                        {weakestSubject.label} · {weakestSubject.avgAcc}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        launchMock(
                          `${weakestSubject.label} targeted improvement (${effectiveExamName})`,
                          weakestSubject.label
                        )
                      }
                      className="shrink-0 rounded-md bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-400"
                    >
                      {isHi ? 'Fix Mock' : 'Fix Now'}
                    </button>
                  </div>
                </div>
              )}

              {/* Accuracy Trend Mini-Bar Chart */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-slate-300">
                  {isHi ? 'हाल के मॉक टेस्ट ट्रेंड (%)' : 'Recent Accuracy Trend (%)'}
                </p>
                <div className="flex h-24 items-end gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 pb-2 pt-3">
                  {recentTrend.map((m, idx) => {
                    const barColor =
                      m.accuracyPct >= 75
                        ? 'bg-emerald-400'
                        : m.accuracyPct >= 50
                        ? 'bg-amber-400'
                        : 'bg-rose-400';
                    return (
                      <div key={m.id} className="flex flex-1 flex-col items-center gap-1">
                        <span className="font-mono text-[9px] text-slate-300">
                          {m.accuracyPct}
                        </span>
                        <div className="flex h-14 w-full items-end">
                          <div
                            title={`${m.examName}: ${m.accuracyPct}%`}
                            className={`w-full rounded-t ${barColor}`}
                            style={{ height: `${Math.max(10, m.accuracyPct)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[8px] text-slate-500">M{idx + 1}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Subject-wise Accuracy Bars */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-300">
                  {isHi ? 'विषय के अनुसार सटीकता' : 'Subject-wise Accuracy'}
                </p>
                {subjectAnalytics.map((s) => (
                  <div key={s.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate text-slate-200">{s.label}</span>
                      <span className="shrink-0 font-mono font-bold text-amber-300">
                        {s.avgAcc}% ({s.correct}✓/{s.wrong}✗)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          s.avgAcc >= 75
                            ? 'bg-emerald-400'
                            : s.avgAcc >= 50
                            ? 'bg-amber-400'
                            : 'bg-rose-400'
                        }`}
                        style={{ width: `${Math.max(4, s.avgAcc)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Full Mock History with Delete */}
              <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
                <p className="text-[11px] font-semibold text-slate-300">
                  {isHi ? 'सभी मॉक टेस्ट रिकॉर्ड' : 'Mock History'}
                </p>
                {mockHistory.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{item.examName}</p>
                      <p className="truncate text-[10px] text-slate-400">
                        {item.subjectLabel} · {item.correct}✓ {item.wrong}✗ {item.skipped}−
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right font-mono">
                        <div className="text-[11px] font-bold text-amber-300">
                          {item.netScore}/{item.maxScore}
                        </div>
                        <div className="text-[10px] text-emerald-300">{item.accuracyPct}%</div>
                      </div>
                      <button
                        type="button"
                        aria-label="Delete mock record"
                        onClick={() => onDeleteMockHistory(item.id)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 5: Mistake Book (Saved Wrong & Tricky Questions) */}
      {prepStyle === 'mistakes' && (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setMistakeFilter('pending')}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                  mistakeFilter === 'pending'
                    ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                    : 'border-slate-700 bg-slate-950 text-slate-300'
                }`}
              >
                {isHi ? `रिवीज़न बाकी (${pendingMistakesCount})` : `To Revise (${pendingMistakesCount})`}
              </button>
              <button
                type="button"
                onClick={() => setMistakeFilter('mastered')}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                  mistakeFilter === 'mastered'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-950 text-slate-300'
                }`}
              >
                {isHi
                  ? `पक्का हुआ (${mistakeBook.length - pendingMistakesCount})`
                  : `Mastered (${mistakeBook.length - pendingMistakesCount})`}
              </button>
            </div>
          </div>

          {filteredMistakes.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center text-xs text-slate-300">
              <BookMarked className="mx-auto h-6 w-6 text-slate-500" />
              <p className="mt-2">
                {mistakeFilter === 'pending'
                  ? isHi
                    ? 'मॉक टेस्ट में कोई भी गलत सवाल यहाँ अपने आप सेव हो जाएगा!'
                    : 'Wrong questions from mock tests are automatically saved here for quick revision.'
                  : isHi
                  ? 'अभी कोई प्रश्न Mastered नहीं है।'
                  : 'No mastered mistakes yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredMistakes.slice(0, 15).map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      {m.subjectTag}
                    </span>
                    <button
                      type="button"
                      aria-label="Delete saved mistake"
                      onClick={() => onDeleteMistake(m.id)}
                      className="text-slate-500 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 font-semibold text-white">{m.question}</p>
                  <p className="mt-1 text-[11px] text-emerald-300">
                    {isHi ? 'सही उत्तर: ' : 'Ans: '}
                    <strong>{m.choices[m.correctIndex]}</strong>
                  </p>
                  {m.shortcutTrick && (
                    <p className="mt-1 rounded bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
                      <Sparkles className="mr-1 inline h-3 w-3" />
                      {m.shortcutTrick}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onAskMistakeOnBoard(m)}
                      className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      {isHi ? 'बोर्ड पर समझें' : 'Teach on Board'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleMistakeMastered(m.id)}
                      className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      {m.mastered
                        ? isHi
                          ? 'वापस रिवीज़न में रखें'
                          : 'Move Back'
                        : isHi
                        ? 'पक्का हुआ ✓'
                        : 'Mark Mastered ✓'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: Daily Checklist, Streak, AI Timetable & Oral Interview / Viva */}
      {prepStyle === 'plan' && (
        <div className="space-y-3">
          {/* Interactive Daily Checklist */}
          <section className="space-y-2.5 rounded-xl border border-emerald-500/35 bg-slate-900/90 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-orange-400" />
                <div>
                  <h4 className="text-xs font-bold text-white">
                    {isHi ? 'आज का लक्ष्य (Daily Checklist)' : 'Daily Target Checklist'}
                  </h4>
                  <p className="text-[10px] text-slate-400">
                    {doneTasksCount}/{examPlan.tasks.length} {isHi ? 'पूर्ण' : 'completed'} ·{' '}
                    {examPlan.streakCount} {isHi ? 'दिन की स्ट्रीक' : 'day streak'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onResetDefaultTasks(effectiveShortName)}
                className="text-[10px] font-semibold text-sky-300 underline hover:text-sky-200"
              >
                {isHi ? 'रीसेट करें' : 'Reset'}
              </button>
            </div>

            <div className="space-y-1.5">
              {examPlan.tasks.map((task: GovtDailyTask) => (
                <div
                  key={task.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                    task.done
                      ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
                      : 'border-slate-800 bg-slate-950 text-slate-200'
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={task.done}
                      onChange={() => onToggleDailyTask(task.id)}
                      className="h-4 w-4 shrink-0 accent-emerald-500"
                    />
                    <span className={`truncate ${task.done ? 'line-through opacity-80' : ''}`}>
                      {task.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    aria-label="Remove task"
                    onClick={() => onDeleteDailyTask(task.id)}
                    className="shrink-0 text-slate-500 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {examPlan.tasks.length < 12 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newTaskText.trim();
                  if (!clean) return;
                  onAddDailyTask(clean, activeSubject?.label || effectiveShortName);
                  setNewTaskText('');
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                  placeholder={isHi ? 'नया लक्ष्य जोड़ें...' : 'Add a daily goal...'}
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>
            )}
          </section>

          {/* AI Daily Timetable Builder */}
          <section className="space-y-2.5 rounded-xl border border-sky-500/35 bg-slate-900/90 p-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {isHi ? 'रोज़ का समय' : 'Daily Study Time'}
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {DAILY_HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() =>
                        onUpdateExamPlan((prev) => ({
                          ...prev,
                          dailyHours: h,
                          updatedAtMs: Date.now(),
                        }))
                      }
                      className={`rounded-md border py-1.5 text-xs font-semibold ${
                        dailyHours === h
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-slate-700 bg-slate-950 text-slate-300'
                      }`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {isHi ? 'टारगेट समय' : 'Exam In'}
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {TARGET_WEEKS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() =>
                        onUpdateExamPlan((prev) => ({
                          ...prev,
                          targetWeeks: w,
                          updatedAtMs: Date.now(),
                        }))
                      }
                      className={`rounded-md border py-1.5 text-[11px] font-semibold ${
                        targetWeeks === w
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-slate-950 text-slate-300'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onStartDailyPlan({
                  examName: effectiveExamName,
                  dailyHours,
                  targetWeeks,
                  weakSubject: weakestSubject?.label || customTopic.trim() || undefined,
                })
              }
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 text-xs font-bold text-white hover:bg-sky-500"
            >
              <CalendarClock className="h-4 w-4" />
              <span>
                {isHi
                  ? `${effectiveShortName} का टाइमटेबल बोर्ड पर बनाओ`
                  : `Build ${effectiveShortName} Timetable on Board`}
              </span>
            </button>
          </section>

          {/* Oral Interview / Viva Launch */}
          <section className="space-y-2 rounded-xl border border-amber-500/35 bg-slate-900/90 p-3">
            <p className="text-[11px] leading-relaxed text-slate-300">
              {isHi
                ? `प्रोफेसर नोवा ${effectiveExamName} के लिए असली इंटरव्यू / वाइवा जैसा सवाल पूछेंगी और आपकी आवाज़ सुनकर फीडबैक देंगी।`
                : `Practice realistic spoken mock interviews / viva for ${effectiveExamName} with instant voice evaluation.`}
            </p>
            <button
              type="button"
              disabled={busyAction === 'viva'}
              onClick={() =>
                onStartInterviewViva({
                  examName: effectiveExamName,
                  topic: customTopic.trim() || `${effectiveExamName} Interview & Current Affairs`,
                })
              }
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Mic className="h-4 w-4" />
              <span>{isHi ? 'ओरल इंटरव्यू / वाइवा शुरू करें' : 'Start Oral Interview / Viva'}</span>
            </button>
          </section>
        </div>
      )}

      {/* TAB 7: All-India Live Leaderboard & Daily Rank Challenge */}
      {prepStyle === 'rankings' && (
        <div className="space-y-3 rounded-xl border border-amber-500/35 bg-slate-900/90 p-3">
          {/* Today's Standardized Rank Challenge Banner */}
          <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-r from-emerald-950/45 to-amber-950/30 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  {isHi ? 'डेली रैंक चैलेंज' : 'Daily Rank Challenge'}
                </p>
                <p className="mt-0.5 text-xs font-bold text-white">
                  {effectiveShortName} · 10 Q Timed Mock
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onStartMockTest({
                    examId: selectedExamId,
                    examName: effectiveExamName,
                    subjectLabel: isHi ? 'Daily Challenge' : 'Daily Challenge',
                    topic: `${effectiveExamName} Daily Mixed Rank Challenge`,
                    questionCount: 10,
                    difficulty: 'mixed',
                    marksPerCorrect,
                    negativeMark: activePreset?.negativeMark ?? 0.25,
                    durationSec: 10 * secPerQuestion,
                  })
                }
                className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
              >
                {isHi ? 'चैलेंज लें' : 'Play Now'}
              </button>
            </div>
          </div>

          {/* Exam Filter Chips + Refresh */}
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span>{isHi ? 'लाइव लीडरबोर्ड' : 'Live Leaderboard'}</span>
            </h4>
            {isSignedIn && (
              <button
                type="button"
                disabled={leaderboardLoading}
                onClick={() => onRefreshLeaderboard(rankFilter)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-300 hover:text-sky-200 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${leaderboardLoading ? 'animate-spin' : ''}`} />
                <span>{isHi ? 'ताज़ा करें' : 'Refresh'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {['All', ...GOVT_EXAM_PRESETS.map((p) => p.shortName)].map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setRankFilter(name);
                  if (isSignedIn) onRefreshLeaderboard(name);
                }}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                  rankFilter === name
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:text-white'
                }`}
              >
                {name}
              </button>
            ))}
          </div>

          {!isSignedIn ? (
            <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center">
              <Trophy className="mx-auto h-6 w-6 text-amber-400" />
              <p className="mt-2 text-xs text-slate-300">
                {isHi
                  ? 'All-India रैंक देखने और अपना नाम लीडरबोर्ड पर जोड़ने के लिए Sign in करें।'
                  : 'Sign in with Google to view live rankings and post your mock scores.'}
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="mt-3 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                {isHi ? 'Sign in करें' : 'Sign in'}
              </button>
            </div>
          ) : leaderboardLoading ? (
            <div className="flex items-center justify-center py-8 text-xs text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-amber-400" />
              <span>{isHi ? 'रैंक लोड हो रही हैं...' : 'Loading live rankings...'}</span>
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center text-xs text-slate-300">
              {isHi
                ? 'इस परीक्षा में पहले #1 बनने के लिए अभी Daily Challenge खेलें!'
                : 'No entries yet for this exam. Complete a mock test to claim #1!'}
            </div>
          ) : (
            <div className="space-y-1.5">
              {leaderboard.map((entry, idx) => {
                const isMe = currentUserId && entry.userId === currentUserId;
                const medal =
                  idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                return (
                  <div
                    key={entry.userId}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                      isMe
                        ? 'border-emerald-400/60 bg-emerald-950/30'
                        : 'border-slate-800 bg-slate-950'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-6 shrink-0 text-center font-mono text-xs font-bold text-amber-300">
                        {medal}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {entry.displayName}
                          {isMe ? (isHi ? ' (आप)' : ' (You)') : ''}
                        </p>
                        <p className="truncate text-[10px] text-slate-400">
                          {entry.examShortName} · {entry.totalMocks} mocks · {entry.streakCount}d 🔥
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono">
                      <div className="font-bold text-emerald-300">{entry.bestAccuracyPct}%</div>
                      <div className="text-[10px] text-slate-400">
                        {entry.bestNetScore}/{entry.bestMaxScore}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
