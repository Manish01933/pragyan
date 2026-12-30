import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  FileSpreadsheet,
  Flame,
  Globe2,
  IdCard,
  Loader2,
  Maximize2,
  Mic,
  Newspaper,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Timer,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  GOVT_EXAM_PRESETS,
  getLocalIsoDate,
  type CurrentAffairsCapsule,
  type GovtExamPlan,
  type GovtMockHistoryItem,
  type GovtSpeedGymBest,
} from '../data/govtExams';
import type { GovtPrepTab } from './GovtExamPrepPanel';
import {
  GRADE_LEVEL_GROUPS,
  type ActiveSyllabusContext,
  type GradeLevel,
  type TeachingLanguage,
  type WeakTopicRecord,
} from '../types/classroom';

const CA_CACHE_KEY = 'gurugyan_govt_ca_capsule_v1';
const FOCUS_MODE_KEY = 'gurugyan_student_focus_v1';

type StudentFocusMode = 'school' | 'govt';

export interface UnifiedIntroBoardProps {
  studentName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  govtExamPlan: GovtExamPlan;
  govtMockHistory: GovtMockHistoryItem[];
  govtSpeedGymBest: GovtSpeedGymBest;
  activeSyllabusContext?: ActiveSyllabusContext;
  homeworkHistoryCount: number;
  gkStats: {
    quizzesCompleted: number;
    bestStreak: number;
    totalCorrect: number;
    totalAnswered: number;
  };
  stats: { questionsAsked: number; lessonsCompleted: number };
  weakTopics: WeakTopicRecord[];
  busyAction: string | null;
  // Voice & intro status
  introHasStartedSpeaking: boolean;
  autoplayNeedsTap: boolean;
  isSpeaking: boolean;
  voiceMuted: boolean;
  subtitleText: string;
  isRecording: boolean;
  isTranscribing: boolean;
  liveTranscript: string;
  // Actions
  onEnterFullClass: () => void;
  onAskQuestion: (text: string) => void;
  onToggleBoardMic: () => void;
  onToggleFaceToFace: () => void;
  onStartIntroVoice: () => void;
  onSkipIntroVoice: () => void;
  onToggleMute: () => void;
  onReplayWelcome: () => void;
  onLanguageChange: (lang: TeachingLanguage) => void;
  onGradeChange: (grade: GradeLevel) => void;
  onTargetExamChange: (examId: string) => void;
  onToggleDailyTask: (taskId: string) => void;
  onOpenGovtExams: (tab?: GovtPrepTab) => void;
  onStartDailyMock: () => void;
  onOpenSpeedGym: () => void;
  onOpenSyllabus: () => void;
  onOpenGkHub: () => void;
  onOpenHomeworkUpload: () => void;
  onOpenHomeworkHistory: () => void;
  onGenerateNotes: () => void;
  onOpen3DModels: () => void;
  onOpenHdBoard: () => void;
  onOpenStudentId: () => void;
  onOpenAdmin: () => void;
  onReviseWeakTopic: (record: WeakTopicRecord) => void;
  hasStudentId: boolean;
}

function readCachedNewsCapsule(): CurrentAffairsCapsule | null {
  try {
    const raw = localStorage.getItem(CA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CurrentAffairsCapsule>;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    return {
      dateLabel: typeof parsed.dateLabel === 'string' ? parsed.dateLabel : getLocalIsoDate(),
      generatedAtMs: typeof parsed.generatedAtMs === 'number' ? parsed.generatedAtMs : Date.now(),
      grounded: Boolean(parsed.grounded),
      items: parsed.items,
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
    };
  } catch {
    return null;
  }
}

export function UnifiedIntroBoard({
  studentName,
  gradeLevel,
  language,
  govtExamPlan,
  govtMockHistory,
  govtSpeedGymBest,
  activeSyllabusContext,
  homeworkHistoryCount,
  gkStats,
  stats,
  weakTopics,
  busyAction,
  introHasStartedSpeaking,
  autoplayNeedsTap,
  isSpeaking,
  voiceMuted,
  subtitleText,
  isRecording,
  isTranscribing,
  liveTranscript,
  onEnterFullClass,
  onAskQuestion,
  onToggleBoardMic,
  onToggleFaceToFace,
  onStartIntroVoice,
  onSkipIntroVoice,
  onToggleMute,
  onReplayWelcome,
  onLanguageChange,
  onGradeChange,
  onTargetExamChange,
  onToggleDailyTask,
  onOpenGovtExams,
  onStartDailyMock,
  onOpenSpeedGym,
  onOpenSyllabus,
  onOpenGkHub,
  onOpenHomeworkUpload,
  onOpenHomeworkHistory,
  onGenerateNotes,
  onOpen3DModels,
  onOpenHdBoard,
  onOpenStudentId,
  onOpenAdmin,
  onReviseWeakTopic,
  hasStudentId,
}: UnifiedIntroBoardProps) {
  const [quickPrompt, setQuickPrompt] = useState('');
  const [focusMode, setFocusMode] = useState<StudentFocusMode>(() => {
    try {
      const saved = localStorage.getItem(FOCUS_MODE_KEY);
      if (saved === 'school' || saved === 'govt') return saved;
    } catch {
      // ignore
    }
    return govtMockHistory.length > 0 ? 'govt' : 'school';
  });
  const [newsCapsule, setNewsCapsule] = useState<CurrentAffairsCapsule | null>(() =>
    readCachedNewsCapsule()
  );
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [showSkipCue, setShowSkipCue] = useState(false);

  const isHindi = language === 'Hindi';
  const isPunjabi = language === 'Punjabi';
  const isHinglish = language === 'Hinglish';

  useEffect(() => {
    try {
      localStorage.setItem(FOCUS_MODE_KEY, focusMode);
    } catch {
      // ignore
    }
  }, [focusMode]);

  useEffect(() => {
    if (introHasStartedSpeaking || isSpeaking || voiceMuted) {
      setShowSkipCue(false);
      return;
    }
    const timer = window.setTimeout(() => setShowSkipCue(true), 4000);
    return () => window.clearTimeout(timer);
  }, [introHasStartedSpeaking, isSpeaking, voiceMuted]);

  const firstName = useMemo(() => {
    const clean = (studentName || '').trim();
    if (!clean || /^student$/i.test(clean)) {
      return isHindi ? 'छात्र' : isPunjabi ? 'ਵਿਦਿਆਰਥੀ' : 'Student';
    }
    return clean.split(/\s+/)[0].slice(0, 16);
  }, [isHindi, isPunjabi, studentName]);

  const targetExamLabel = useMemo(() => {
    if (govtExamPlan.targetExamId === 'custom') {
      return govtExamPlan.customExamName.trim() || 'Custom Exam';
    }
    const preset = GOVT_EXAM_PRESETS.find((p) => p.id === govtExamPlan.targetExamId);
    return preset ? preset.shortName : 'SSC';
  }, [govtExamPlan.customExamName, govtExamPlan.targetExamId]);

  const completedTasksCount = useMemo(
    () => govtExamPlan.tasks.filter((t) => t.done).length,
    [govtExamPlan.tasks]
  );

  const previewTasks = useMemo(() => {
    const pending = govtExamPlan.tasks.filter((t) => !t.done);
    return (pending.length > 0 ? pending : govtExamPlan.tasks).slice(0, 2);
  }, [govtExamPlan.tasks]);

  const latestAccuracy = useMemo(() => {
    if (govtMockHistory.length === 0) return null;
    return Math.round(govtMockHistory[0].accuracyPct);
  }, [govtMockHistory]);

  const unresolvedWeak = useMemo(
    () => weakTopics.find((w) => !w.resolved) || null,
    [weakTopics]
  );

  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(isHindi ? 'hi-IN' : 'en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(new Date());
    } catch {
      return getLocalIsoDate();
    }
  }, [isHindi]);

  useEffect(() => {
    const syncNews = () => setNewsCapsule(readCachedNewsCapsule());
    window.addEventListener('storage', syncNews);
    return () => window.removeEventListener('storage', syncNews);
  }, []);

  const handleLoadTodayNews = async () => {
    if (newsLoading) return;
    setNewsLoading(true);
    setNewsError(null);
    try {
      const res = await fetch('/api/tutor/govt-current-affairs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examName: targetExamLabel,
          language,
          focusCategory: 'All',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<CurrentAffairsCapsule> & {
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.items) || data.items.length === 0) {
        throw new Error(data.error || 'Could not load today’s brief');
      }
      const capsule: CurrentAffairsCapsule = {
        dateLabel: typeof data.dateLabel === 'string' ? data.dateLabel : formattedDate,
        generatedAtMs: typeof data.generatedAtMs === 'number' ? data.generatedAtMs : Date.now(),
        grounded: Boolean(data.grounded),
        items: data.items,
        sources: Array.isArray(data.sources) ? data.sources : [],
      };
      setNewsCapsule(capsule);
      try {
        localStorage.setItem(CA_CACHE_KEY, JSON.stringify(capsule));
      } catch {
        // ignore quota errors
      }
    } catch {
      setNewsError(
        isHindi
          ? 'आज की न्यूज़ लोड नहीं हो सकी। दोबारा कोशिश करें।'
          : 'Could not load today’s brief. Please retry.'
      );
    } finally {
      setNewsLoading(false);
    }
  };

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (!trimmed) return;
    setQuickPrompt('');
    onAskQuestion(trimmed);
  };

  const greetingHeading = isHindi
    ? `नमस्ते, ${firstName}!`
    : isPunjabi
    ? `ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ${firstName}!`
    : `Namaste, ${firstName}!`;

  const waitingLine = isPunjabi
    ? 'Waiting students, your teacher is coming... · ਅਧਿਆਪਕਾ ਆ ਰਹੀਆਂ ਹਨ'
    : isHinglish
    ? 'Waiting students, your teacher is coming... · Aapki teacher aa rahi hain'
    : 'Waiting students, your teacher is coming... · आपकी शिक्षिका आ रही हैं';

  type HubCard = {
    key: string;
    title: string;
    meta: string;
    description: string;
    icon: typeof Award;
    accent: string;
    onClick: () => void;
    secondaryAction?: { label: string; onClick: () => void };
  };

  const baseHubs: Record<'govt' | 'syllabus' | 'gk' | 'homework' | 'notes' | 'models', HubCard> = {
    govt: {
      key: 'govt',
      title: isHindi ? 'सरकारी परीक्षा तैयारी' : isPunjabi ? 'ਸਰਕਾਰੀ ਪ੍ਰੀਖਿਆ ਤਿਆਰੀ' : 'Govt Exams Prep',
      meta: `${targetExamLabel} · ${govtMockHistory.length} ${isHindi ? 'मॉक' : 'mocks'}`,
      description: isHindi
        ? 'ट्रिक्स, नेगेटिव-मार्किंग मॉक, रैंक व गलतियाँ'
        : 'Shortcut tricks, timed mocks, mistakes & live rank',
      icon: Award,
      accent: 'text-amber-300',
      onClick: () => onOpenGovtExams('teach'),
      secondaryAction:
        govtMockHistory.length > 0
          ? { label: isHindi ? 'रिपोर्ट' : 'Report', onClick: () => onOpenGovtExams('analytics') }
          : undefined,
    },
    syllabus: {
      key: 'syllabus',
      title: isHindi ? 'स्कूल सिलेबस' : isPunjabi ? 'ਸਕੂਲ ਸਿਲੇਬਸ' : 'School Syllabus',
      meta: activeSyllabusContext
        ? activeSyllabusContext.chapterTitle
        : isHindi
        ? 'चैप्टर अपलोड करें'
        : 'Upload your chapters',
      description: activeSyllabusContext
        ? `${activeSyllabusContext.boardOrExam} · ${activeSyllabusContext.subject}`
        : isHindi
        ? 'किताब या सिलेबस फोटो से पूरा प्लान बनाएं'
        : 'Snap your syllabus book for step-by-step lessons',
      icon: BookOpen,
      accent: 'text-emerald-300',
      onClick: onOpenSyllabus,
    },
    gk: {
      key: 'gk',
      title: isHindi ? 'GK व ओरल वाइवा' : isPunjabi ? 'GK ਅਤੇ ਵਾਈਵਾ' : 'GK & Oral Viva',
      meta: `${gkStats.bestStreak} ${isHindi ? 'बेस्ट स्ट्रीक' : 'best streak'} · ${gkStats.quizzesCompleted} ${isHindi ? 'क्विज़' : 'quizzes'}`,
      description: isHindi
        ? 'भारत व विश्व सामान्य ज्ञान और बोलकर प्रैक्टिस'
        : 'India & World GK hub, daily quiz and live viva',
      icon: Globe2,
      accent: 'text-amber-300',
      onClick: onOpenGkHub,
    },
    homework: {
      key: 'homework',
      title: isHindi ? 'होमवर्क लैब' : isPunjabi ? 'ਹੋਮਵਰਕ ਲੈਬ' : 'Homework Lab',
      meta:
        homeworkHistoryCount > 0
          ? isHindi
            ? 'नया फोटो स्कैन करें'
            : 'Scan new photo / PDF'
          : isHindi
          ? 'फ़ोटो व PDF स्कैन'
          : 'Photo, camera & PDF',
      description: isHindi
        ? 'सवाल की फोटो डालें, ब्लैकबोर्ड पर हल समझें'
        : 'Upload any question photo for guided board solutions',
      icon: Camera,
      accent: 'text-emerald-300',
      onClick: onOpenHomeworkUpload,
      secondaryAction:
        homeworkHistoryCount > 0
          ? {
              label: isHindi ? `हिस्ट्री (${homeworkHistoryCount})` : `History (${homeworkHistoryCount})`,
              onClick: onOpenHomeworkHistory,
            }
          : undefined,
    },
    notes: {
      key: 'notes',
      title: isHindi ? 'नोट्स व फॉर्मूला' : isPunjabi ? 'ਨੋਟਸ ਅਤੇ ਫਾਰਮੂਲੇ' : 'Notes & Formulas',
      meta:
        busyAction === 'sheet'
          ? isHindi
            ? 'तैयार हो रहा...'
            : 'Preparing...'
          : isHindi
          ? 'प्रिंट शीट'
          : 'Printable sheet',
      description: isHindi
        ? 'वर्तमान टॉपिक के आसान रिवीज़न नोट्स तुरंत बनाएं'
        : 'Generate crisp study notes and key formulas on demand',
      icon: FileSpreadsheet,
      accent: 'text-amber-300',
      onClick: onGenerateNotes,
    },
    models: {
      key: 'models',
      title: isHindi ? '3D मॉडल व चार्ट' : isPunjabi ? '3D ਮਾਡਲ ਤੇ ਚਾਰਟ' : '3D Models & Charts',
      meta: isHindi ? 'ग्लोब व सोलर सिस्टम' : 'Globe, space & anatomy',
      description: isHindi
        ? 'क्लासरूम के अंदर 3D पृथ्वी व वॉल चार्ट देखें'
        : 'Step inside the room to explore interactive 3D visuals',
      icon: Compass,
      accent: 'text-emerald-300',
      onClick: onOpen3DModels,
    },
  };

  const orderedHubs = (
    focusMode === 'school'
      ? [baseHubs.syllabus, baseHubs.homework, baseHubs.notes, baseHubs.gk, baseHubs.models, baseHubs.govt]
      : [baseHubs.govt, baseHubs.gk, baseHubs.homework, baseHubs.notes, baseHubs.syllabus, baseHubs.models]
  ).map((hub, idx) => ({ ...hub, index: `0${idx + 1}.` }));

  const langOptions: { value: TeachingLanguage; label: string }[] = [
    { value: 'Hindi', label: 'हिंदी' },
    { value: 'Hinglish', label: 'Hinglish' },
    { value: 'Punjabi', label: 'ਪੰਜਾਬੀ' },
    { value: 'English', label: 'EN' },
  ];

  const allGradeOptions = useMemo(
    () => GRADE_LEVEL_GROUPS.flatMap((g) => g.grades),
    []
  );

  const liveStatusText = isRecording
    ? isHindi
      ? 'सुन रही हैं...'
      : isPunjabi
      ? 'ਸੁਣ ਰਹੀਆਂ ਹਨ...'
      : 'Listening...'
    : isTranscribing
    ? isHindi
      ? 'समझ रही हैं...'
      : 'Processing...'
    : isSpeaking
    ? isHindi
      ? 'बोल रही हैं'
      : isPunjabi
      ? 'ਬੋਲ ਰਹੀਆਂ ਹਨ'
      : 'Speaking'
    : introHasStartedSpeaking || voiceMuted
    ? isHindi
      ? 'पढ़ाने के लिए तैयार'
      : isPunjabi
      ? 'ਪੜ੍ਹਾਉਣ ਲਈ ਤਿਆਰ'
      : 'Ready to teach'
    : isHindi
    ? 'कक्षा में आ रही हैं'
    : 'Joining class';

  const liveCaption = isRecording
    ? liveTranscript || (isHindi ? 'अपना सवाल बोलिए...' : 'Speak your question clearly...')
    : isTranscribing
    ? isHindi
      ? 'आपका सवाल समझा जा रहा है...'
      : 'Understanding your question...'
    : !introHasStartedSpeaking && !isSpeaking && !voiceMuted
    ? waitingLine
    : subtitleText;

  return (
    <section
      aria-label="Unified Intro Smart Board"
      className="pointer-events-none fixed inset-x-0 top-[calc(3.25rem+env(safe-area-inset-top))] bottom-0 z-20 flex flex-col lg:grid lg:grid-cols-[minmax(0,63%)_minmax(0,37%)]"
    >
      {/* Mobile / Tablet Live Teacher Open Window (Top Strip) */}
      <div className="pointer-events-none relative flex h-[175px] shrink-0 flex-col justify-end sm:h-[205px] lg:hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0d1d19] via-[#0d1d19]/72 to-transparent"
        />
        <div className="pointer-events-auto relative flex items-end justify-between gap-2 px-3 pb-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-medium text-amber-300">
              <span>Professor Nova</span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-stone-200/85">{liveStatusText}</span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-stone-100">{liveCaption}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {autoplayNeedsTap && !introHasStartedSpeaking && (
              <button
                type="button"
                data-skip-intro-gesture="true"
                onClick={onStartIntroVoice}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-3 text-xs font-semibold text-stone-950 transition-colors duration-150 hover:bg-amber-300 whitespace-nowrap"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{isHindi ? 'आवाज़ सुनें' : 'Start Voice'}</span>
              </button>
            )}
            {(autoplayNeedsTap || showSkipCue) && !introHasStartedSpeaking && !voiceMuted && (
              <button
                type="button"
                onClick={onSkipIntroVoice}
                className="flex h-9 items-center rounded-lg border border-[#305046] bg-[#122621]/90 px-2.5 text-[11px] font-medium text-stone-200 hover:border-amber-400/70 whitespace-nowrap"
              >
                {isHindi ? 'स्किप' : 'Skip'}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={voiceMuted ? 'Unmute teacher voice' : 'Mute teacher voice'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2f4e45] bg-[#122621]/90 text-stone-200 transition-colors duration-150 hover:border-amber-400/80 hover:text-white"
            >
              {voiceMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Left Smart Board (Deep Slate-Emerald + Warm Gold) */}
      <div className="pointer-events-auto relative flex min-h-0 flex-1 flex-col overflow-y-auto border-t border-[#29453d] bg-[#0e1f1b]/96 text-stone-100 lg:border-t-0 lg:border-r lg:border-[#2a473f]/90">
        {/* Subtle matte chalk dot grid backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: 'radial-gradient(#e7e5e4 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />

        <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-4 p-4 sm:gap-5 sm:p-6 xl:p-7">
          {/* 1. Greeting Header + Clickable Class/Exam + Focus & Language Switches */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-semibold tracking-tight text-stone-50 text-balance sm:text-[1.85rem]">
                  {greetingHeading}
                </h1>

                {/* Interactive Unboxed Metadata Line (Class · Target Exam · Date · Student ID) */}
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#b8c7c1]">
                  <label className="inline-flex items-center gap-1">
                    <span className="sr-only">Select Class or Level</span>
                    <select
                      value={gradeLevel}
                      onChange={(e) => onGradeChange(e.target.value as GradeLevel)}
                      aria-label="Select class level"
                      className="cursor-pointer rounded bg-transparent pr-1 font-medium text-stone-100 underline decoration-[#3f6459] underline-offset-2 focus:bg-[#142923] focus:outline-none"
                    >
                      {allGradeOptions.map((g) => (
                        <option key={g} value={g} className="bg-[#122621] text-stone-100">
                          {g}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span aria-hidden="true">·</span>
                  <label className="inline-flex items-center gap-1">
                    <span>{isHindi ? 'लक्ष्य:' : 'Target:'}</span>
                    <select
                      value={govtExamPlan.targetExamId}
                      onChange={(e) => onTargetExamChange(e.target.value)}
                      aria-label="Select target government exam"
                      className="cursor-pointer rounded bg-transparent pr-1 font-medium text-amber-300 underline decoration-amber-400/45 underline-offset-2 focus:bg-[#142923] focus:outline-none"
                    >
                      {GOVT_EXAM_PRESETS.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#122621] text-stone-100">
                          {p.shortName}
                        </option>
                      ))}
                      {govtExamPlan.targetExamId === 'custom' && (
                        <option value="custom" className="bg-[#122621] text-stone-100">
                          {govtExamPlan.customExamName.trim() || 'Custom'}
                        </option>
                      )}
                    </select>
                  </label>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formattedDate}</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={onOpenStudentId}
                    className="inline-flex items-center gap-1 underline decoration-[#3f6459] underline-offset-2 transition-colors hover:text-amber-200 whitespace-nowrap"
                  >
                    <IdCard className="h-3 w-3 text-amber-300" />
                    <span>
                      {hasStudentId
                        ? isHindi
                          ? 'स्टूडेंट ID'
                          : 'Student ID'
                        : isHindi
                        ? 'ID बनाएं'
                        : 'Create ID'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Compact Language Segmented Switch (Hindi / Hinglish / Punjabi / EN) */}
              <div
                role="group"
                aria-label="Teaching language"
                className="flex shrink-0 items-center gap-0.5 rounded-lg bg-[#142923] p-1"
              >
                {langOptions.map((opt) => {
                  const active = language === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onLanguageChange(opt.value)}
                      className={`min-h-[30px] rounded-md px-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap sm:px-2.5 ${
                        active
                          ? 'bg-amber-400 text-stone-950'
                          : 'text-[#b8c7c1] hover:text-stone-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inline Quick Question Input with In-Board Voice Recording */}
            <form
              onSubmit={handlePromptSubmit}
              className={`flex items-center gap-2 rounded-xl border bg-[#132621] p-1.5 transition-colors duration-150 ${
                isRecording
                  ? 'border-rose-400/80'
                  : 'border-[#2c4a41] focus-within:border-amber-400/75'
              }`}
            >
              <button
                type="button"
                onClick={onToggleBoardMic}
                aria-label={isRecording ? 'Stop listening and send' : 'Ask Professor Nova by voice'}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 ${
                  isRecording
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                }`}
              >
                {isRecording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-4 w-4" />}
              </button>
              <input
                type="text"
                value={isRecording ? liveTranscript : quickPrompt}
                readOnly={isRecording}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder={
                  isRecording
                    ? isHindi
                      ? 'सुन रही हैं... बोलकर Stop दबाएं'
                      : 'Listening... speak now, then tap Stop'
                    : isTranscribing
                    ? isHindi
                      ? 'आपकी आवाज़ समझी जा रही है...'
                      : 'Processing your voice...'
                    : focusMode === 'school'
                    ? isHindi
                      ? 'कोई भी सवाल पूछें — जैसे "Photosynthesis समझाओ"'
                      : 'Ask any school doubt — e.g., "Explain Ohm’s Law simply"'
                    : isHindi
                    ? 'कोई भी ट्रिक पूछें — जैसे "Percentage की शॉर्ट ट्रिक"'
                    : 'Ask any exam doubt — e.g., "Teach percentage shortcut tricks"'
                }
                className="min-w-0 flex-1 bg-transparent px-1.5 text-sm text-stone-50 placeholder-[#86a198] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isRecording || !quickPrompt.trim()}
                aria-label="Send question to classroom blackboard"
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#1c3830] px-3.5 text-xs font-semibold text-amber-200 transition-colors duration-150 hover:bg-[#23473d] hover:text-white disabled:opacity-45 whitespace-nowrap"
              >
                <span className="hidden sm:inline">{isHindi ? 'पूछें' : 'Ask'}</span>
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>

            {/* 2. Primary Quick Actions Row */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleFaceToFace}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-400/12 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors duration-150 hover:border-amber-300 hover:bg-amber-400/20 whitespace-nowrap"
              >
                <Video className="h-3.5 w-3.5" />
                <span>{isHindi ? 'आमने-सामने बात' : 'Face-to-Face'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenHomeworkUpload}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2c4a41] bg-[#152b25] px-3 py-1.5 text-xs font-medium text-stone-100 transition-colors duration-150 hover:border-emerald-400/70 hover:text-white whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5 text-emerald-300" />
                <span>{isHindi ? 'होमवर्क अपलोड' : 'Upload Homework'}</span>
              </button>

              <button
                type="button"
                onClick={onStartDailyMock}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2c4a41] bg-[#152b25] px-3 py-1.5 text-xs font-medium text-stone-100 transition-colors duration-150 hover:border-amber-400/70 hover:text-white whitespace-nowrap"
              >
                <Timer className="h-3.5 w-3.5 text-amber-300" />
                <span>{isHindi ? 'डेली मॉक टेस्ट' : 'Daily Mock'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenSpeedGym}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2c4a41] bg-[#152b25] px-3 py-1.5 text-xs font-medium text-stone-100 transition-colors duration-150 hover:border-amber-400/70 hover:text-white whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5 text-amber-300" />
                <span>{isHindi ? 'स्पीड मैथ' : 'Speed-Math'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenHdBoard}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2c4a41] bg-[#152b25] px-3 py-1.5 text-xs font-medium text-stone-100 transition-colors duration-150 hover:border-emerald-400/70 hover:text-white whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5 text-emerald-300" />
                <span>{isHindi ? 'HD बोर्ड' : 'HD Board'}</span>
              </button>
            </div>
          </div>

          {/* 3. Core Study Hubs with Personal Student Focus Mode Toggle (School | Govt Exam) */}
          <div>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-semibold tracking-wide text-[#b8c7c1]">
                  {isHindi ? 'आपके अध्ययन केंद्र' : 'Core Study Hubs'}
                </h2>
                <div
                  role="group"
                  aria-label="Student focus mode"
                  className="flex items-center gap-0.5 rounded-md bg-[#142923] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setFocusMode('school')}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 whitespace-nowrap ${
                      focusMode === 'school'
                        ? 'bg-[#214239] text-emerald-200'
                        : 'text-[#8ea89f] hover:text-stone-100'
                    }`}
                  >
                    {isHindi ? 'स्कूल' : 'School'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusMode('govt')}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 whitespace-nowrap ${
                      focusMode === 'govt'
                        ? 'bg-[#214239] text-amber-200'
                        : 'text-[#8ea89f] hover:text-stone-100'
                    }`}
                  >
                    {isHindi ? 'सरकारी परीक्षा' : 'Govt Exam'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={onEnterFullClass}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 transition-colors hover:text-amber-200 whitespace-nowrap"
              >
                <span>{isHindi ? 'पूरा 3D क्लासरूम' : 'Enter Full Class'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[#2a463f] bg-[#2a463f] sm:grid-cols-2">
              {orderedHubs.map((hub) => {
                const Icon = hub.icon;
                return (
                  <div
                    key={hub.key}
                    className="group relative flex min-h-[96px] flex-col justify-between bg-[#132621] p-3.5 text-left transition-colors duration-150 hover:bg-[#19332c] sm:p-4"
                  >
                    <button
                      type="button"
                      onClick={hub.onClick}
                      className="flex flex-1 flex-col justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-mono text-[11px] text-[#8aa59b] tabular-nums">
                              {hub.index}
                            </span>
                            <span className="font-display text-[15px] font-semibold text-stone-50 transition-colors group-hover:text-amber-200">
                              {hub.title}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-[#9eb6ad]">{hub.meta}</p>
                        </div>
                        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${hub.accent}`} />
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#c6d3ce]">
                        {hub.description}
                      </p>
                    </button>

                    {hub.secondaryAction && (
                      <div className="mt-2 border-t border-[#213b34] pt-1.5">
                        <button
                          type="button"
                          onClick={hub.secondaryAction.onClick}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 transition-colors hover:text-amber-200 whitespace-nowrap"
                        >
                          <span>{hub.secondaryAction.label}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Today on Your Board (Streak & Inline Tasks + Daily News) */}
          <div className="grid grid-cols-1 gap-5 border-t border-[#29453d] pt-4 sm:grid-cols-2 sm:gap-6">
            {/* Left: Adaptive Progress, Streak & Inline Checkable Tasks */}
            <div className="flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#b8c7c1]">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  <span>
                    {focusMode === 'school'
                      ? isHindi
                        ? 'आपकी पढ़ाई प्रोग्रेस'
                        : 'Your Study Progress'
                      : isHindi
                      ? 'आपकी प्रोग्रेस व स्ट्रीक'
                      : 'Daily Streak & Focus'}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenGovtExams(focusMode === 'govt' ? 'analytics' : 'plan')}
                  className="text-[11px] font-medium text-amber-300 transition-colors hover:text-amber-200 whitespace-nowrap"
                >
                  {focusMode === 'govt'
                    ? isHindi
                      ? 'रिपोर्ट देखें'
                      : 'View Report'
                    : isHindi
                    ? 'डेली प्लान'
                    : 'Daily Plan'}
                </button>
              </div>

              {focusMode === 'school' ? (
                <div className="grid grid-cols-3 gap-3 border-b border-[#254038] pb-2.5">
                  <div>
                    <p className="text-[11px] text-[#96b0a6]">{isHindi ? 'सवाल पूछे' : 'Asked'}</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold text-stone-50 tabular-nums">
                      {stats.questionsAsked}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#96b0a6]">{isHindi ? 'GK स्ट्रीक' : 'GK Best'}</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold text-amber-300 tabular-nums">
                      {gkStats.bestStreak}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#96b0a6]">{isHindi ? 'होमवर्क' : 'Saved HW'}</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                      {homeworkHistoryCount}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3 border-b border-[#254038] pb-2.5">
                  <div>
                    <p className="text-[11px] text-[#96b0a6]">{isHindi ? 'स्ट्रीक' : 'Streak'}</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold text-amber-300 tabular-nums">
                      {govtExamPlan.streakCount}
                      <span className="ml-0.5 text-[11px] font-normal text-[#96b0a6]">d</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#96b0a6]">{isHindi ? 'आज के टास्क' : 'Today'}</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold text-stone-50 tabular-nums">
                      {completedTasksCount}
                      <span className="text-xs font-normal text-[#96b0a6]">
                        /{govtExamPlan.tasks.length}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#96b0a6]">
                      {isHindi ? 'मॉक एक्यूरेसी' : 'Accuracy'}
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                      {latestAccuracy !== null ? `${latestAccuracy}%` : '—'}
                    </p>
                  </div>
                </div>
              )}

              {/* Inline Checkable Daily Tasks or Weak-Topic Nudge */}
              {focusMode === 'govt' && previewTasks.length > 0 ? (
                <div className="space-y-1.5">
                  {previewTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onToggleDailyTask(task.id)}
                      className="flex w-full items-center gap-2 text-left text-xs text-[#c6d3ce] transition-colors hover:text-stone-50"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                          task.done
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                            : 'border-[#3d6358] bg-[#132621]'
                        }`}
                      >
                        {task.done && <Check className="h-3 w-3" />}
                      </span>
                      <span className={`truncate ${task.done ? 'line-through text-[#7e9c92]' : ''}`}>
                        {task.title}
                      </span>
                    </button>
                  ))}
                </div>
              ) : unresolvedWeak ? (
                <button
                  type="button"
                  onClick={() => onReviseWeakTopic(unresolvedWeak)}
                  className="inline-flex min-w-0 items-center gap-1.5 text-left text-xs text-amber-200 transition-colors hover:text-amber-100"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span className="truncate">
                    {isHindi ? 'रिवीज़न करें: ' : 'Revise next: '}
                    {unresolvedWeak.topic}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={focusMode === 'school' ? onOpenSyllabus : onStartDailyMock}
                  className="inline-flex items-center gap-1.5 text-xs text-amber-200 transition-colors hover:text-amber-100"
                >
                  <span>
                    {focusMode === 'school'
                      ? isHindi
                        ? 'अपना स्कूल सिलेबस जोड़ें और चैप्टर शुरू करें'
                        : 'Upload your syllabus to start guided chapters'
                      : isHindi
                      ? 'अपना पहला 5 मिनट का मॉक टेस्ट शुरू करें'
                      : 'Start your first 5-minute diagnostic mock'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}
            </div>

            {/* Right: Today's Daily News Capsule (Direct Deep-Link to News Tab) */}
            <div className="flex flex-col justify-between gap-2.5 sm:border-l sm:border-[#29453d] sm:pl-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#b8c7c1]">
                  <Newspaper className="h-3.5 w-3.5 text-emerald-300" />
                  <span>{isHindi ? 'आज के मुख्य करेंट अफेयर्स' : "Today's Top News"}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void handleLoadTodayNews()}
                  disabled={newsLoading}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 transition-colors hover:text-emerald-200 disabled:opacity-50 whitespace-nowrap"
                >
                  {newsLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  <span>
                    {newsCapsule
                      ? isHindi
                        ? 'रिफ्रेश'
                        : 'Refresh'
                      : isHindi
                      ? 'लोड करें'
                      : 'Load Brief'}
                  </span>
                </button>
              </div>

              {newsCapsule && newsCapsule.items.length > 0 ? (
                <div className="space-y-2">
                  {newsCapsule.items.slice(0, 2).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenGovtExams('current')}
                      className="block w-full text-left transition-colors hover:text-amber-200"
                    >
                      <p className="text-[11px] text-[#8ea89f]">{item.category}</p>
                      <p className="line-clamp-1 text-xs font-medium text-stone-100">
                        {item.headline}
                      </p>
                    </button>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-[#9eb6ad]">
                    <span>
                      {newsCapsule.dateLabel}
                      <span aria-hidden="true"> · </span>
                      <button
                        type="button"
                        onClick={() => onOpenGovtExams('current')}
                        className="text-amber-300 underline decoration-amber-400/40 underline-offset-2 hover:text-amber-200"
                      >
                        {isHindi ? 'पूरा कैप्सूल खोलें' : 'Read full brief'}
                      </button>
                    </span>
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      aria-label="Open Admin Portal"
                      className="inline-flex items-center gap-1 text-[#739085] transition-colors hover:text-amber-300"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>Admin</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-between gap-2 text-xs text-[#b8c7c1]">
                  <p>
                    {newsError ||
                      (isHindi
                        ? `${targetExamLabel} के लिए आज की मुख्य खबरें एक टैप में लोड करें।`
                        : `Tap below to fetch today’s exam-focused news brief for ${targetExamLabel}.`)}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLoadTodayNews()}
                      disabled={newsLoading}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-200 transition-colors duration-150 hover:border-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 whitespace-nowrap"
                    >
                      {newsLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Newspaper className="h-3.5 w-3.5" />
                      )}
                      <span>{isHindi ? 'आज की खबरें लोड करें' : "Load Today's Brief"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      aria-label="Open Admin Portal"
                      className="inline-flex items-center gap-1 text-[11px] text-[#739085] transition-colors hover:text-amber-300"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>Admin</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Right Open Live 3D Teacher Stage */}
      <div className="pointer-events-none relative hidden lg:flex lg:flex-col lg:justify-end lg:p-5">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#0b1815]/92 via-[#0b1815]/48 to-transparent"
        />

        <div className="pointer-events-auto relative rounded-xl border border-[#2d4c43]/85 bg-[#0e1f1b]/90 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              {(isSpeaking || isRecording) && (
                <span
                  aria-hidden="true"
                  className={`inline-flex h-2 w-2 shrink-0 rounded-full animate-pulse ${
                    isRecording ? 'bg-rose-400' : 'bg-amber-400'
                  }`}
                />
              )}
              <span className="font-display font-semibold text-stone-50 whitespace-nowrap">
                Professor Nova
              </span>
              <span aria-hidden="true" className="text-[#6f8d83]">
                ·
              </span>
              <span className="truncate text-[#b8c7c1]">{liveStatusText}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onReplayWelcome}
                aria-label="Replay teacher introduction"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b8c7c1] transition-colors hover:bg-[#19332c] hover:text-amber-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={voiceMuted ? 'Unmute teacher voice' : 'Mute teacher voice'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b8c7c1] transition-colors hover:bg-[#19332c] hover:text-white"
              >
                {voiceMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <p className="mt-2 line-clamp-5 text-sm leading-relaxed text-stone-100">{liveCaption}</p>

          <div className="mt-3 flex items-center gap-2">
            {autoplayNeedsTap && !introHasStartedSpeaking ? (
              <button
                type="button"
                data-skip-intro-gesture="true"
                onClick={onStartIntroVoice}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-amber-400 px-3 text-xs font-semibold text-stone-950 transition-colors duration-150 hover:bg-amber-300 whitespace-nowrap"
              >
                <Volume2 className="h-4 w-4" />
                <span>{isHindi ? 'टीचर की आवाज़ शुरू करें' : 'Start Teacher Voice'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleBoardMic}
                className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                  isRecording
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>{isHindi ? 'रुकें व भेजें' : 'Stop & Send'}</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    <span>{isHindi ? 'बोलकर सवाल पूछें' : 'Tap to Speak'}</span>
                  </>
                )}
              </button>
            )}
            {(autoplayNeedsTap || showSkipCue) && !introHasStartedSpeaking && !voiceMuted ? (
              <button
                type="button"
                onClick={onSkipIntroVoice}
                className="flex h-10 items-center justify-center rounded-lg border border-[#305046] bg-[#162d27] px-3 text-xs font-medium text-stone-200 transition-colors duration-150 hover:border-amber-400/70 hover:text-white whitespace-nowrap"
              >
                {isHindi ? 'स्किप करें' : 'Skip Voice'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onEnterFullClass}
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#305046] bg-[#162d27] px-3 text-xs font-semibold text-stone-100 transition-colors duration-150 hover:border-amber-400/70 hover:text-white whitespace-nowrap"
              >
                <span>{isHindi ? 'क्लासरूम' : 'Full Class'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
