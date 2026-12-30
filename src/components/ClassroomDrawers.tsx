import { useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  FileText,
  Globe2,
  GraduationCap,
  Hand,
  History,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Play,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { GUIDED_LESSONS } from '../data/guidedLessons';
import type {
  GovtExamPlan,
  GovtLeaderboardEntry,
  GovtMistakeItem,
  GovtMockHistoryItem,
  GovtSpeedGymBest,
} from '../data/govtExams';
import { SyllabusHubPanel } from './SyllabusHubPanel';
import { GkHubPanel } from './GkHubPanel';
import {
  GovtExamPrepPanel,
  type GovtPrepTab,
  type StartGovtMockPayload,
} from './GovtExamPrepPanel';
import {
  ALL_PROFESSOR_ANIMATION_STATES,
  type ProfessorAnimationState,
} from '../three/professorAnimationController';
import {
  GRADE_LEVELS,
  TEACHING_LANGUAGES,
  TEACHING_MODES,
  type GkTopicCard,
  type GradeLevel,
  type GuidedLesson,
  type HomeworkAttachment,
  type HomeworkSolveResponse,
  type LearningHistoryItem,
  type SessionMemoryContext,
  type SharedClassroomState,
  type StudentSyllabus,
  type SyllabusChapter,
  type TeachingAnalysisMetadata,
  type TeachingLanguage,
  type TeachingMode,
  type WeakTopicRecord,
} from '../types/classroom';
import type { SocketConnectionStatus } from '../hooks/useClassroomSocket';

export type ActiveDrawerTab =
  | 'syllabus'
  | 'govt_exams'
  | 'gk'
  | 'lessons'
  | 'homework'
  | 'community'
  | 'history'
  | null;

interface ClassroomDrawersProps {
  activeTab: ActiveDrawerTab;
  onClose: () => void;
  user: User | null;
  displayName: string;
  onDisplayNameChange: (name: string) => void;
  onSaveProfile: () => void;
  gradeLevel: GradeLevel;
  onGradeChange: (grade: GradeLevel) => void;
  language: TeachingLanguage;
  onLanguageChange: (lang: TeachingLanguage) => void;
  teachingMode: TeachingMode;
  onTeachingModeChange: (mode: TeachingMode) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  activeLessonId: string | null;
  activeStepIndex: number;
  onStartLesson: (lesson: GuidedLesson, stepIdx?: number) => void;
  roomId: string;
  availableRooms: Array<{
    roomId: string;
    roomTitle: string;
    activeTopic: string;
    participantCount: number;
  }>;
  onJoinRoom: (roomId: string, title?: string) => void;
  socketStatus: SocketConnectionStatus;
  roomState: SharedClassroomState | null;
  clientId: string;
  onCallNextStudent: () => void;
  onReleaseFloor: () => void;
  onVoteQuiz: (choiceIndex: number) => void;
  onRevealQuiz: () => void;
  onEvaluateQuizWithTeacher: () => void;
  historyItems: LearningHistoryItem[];
  historyLoading: boolean;
  onRefreshHistory: () => void;
  stats: { questionsAsked: number; lessonsCompleted: number };
  robotState: ProfessorAnimationState;
  onTriggerRobotState: (state: ProfessorAnimationState) => void;
  // Phase 3 Homework Solver & Session Memory props
  onSolveHomework: (payload: {
    questionText?: string;
    attachment?: HomeworkAttachment;
    followUpStepQuestion?: string;
  }) => Promise<void>;
  homeworkLoading: boolean;
  homeworkResult: HomeworkSolveResponse | null;
  sessionMemory: SessionMemoryContext;
  latestAnalysis: TeachingAnalysisMetadata | null;
  // World No. 1 Tutor Suite (Syllabus, GK, Weak Topics, Study Sheets)
  syllabi: StudentSyllabus[];
  activeSyllabusId: string | null;
  onSelectSyllabus: (syllabusId: string) => void;
  onAddSyllabus: (syllabus: StudentSyllabus) => void;
  onDeleteSyllabus: (syllabusId: string) => void;
  onSelectChapter: (syllabusId: string, chapterId: string) => void;
  onToggleChapterMastered: (syllabusId: string, chapterId: string) => void;
  onTeachChapter: (syllabus: StudentSyllabus, chapter: SyllabusChapter) => void;
  onStartChapterQuiz: (syllabus: StudentSyllabus, chapter: SyllabusChapter) => void;
  onStartChapterViva: (syllabus: StudentSyllabus, chapter: SyllabusChapter) => void;
  onGenerateStudySheet: (params: {
    topic: string;
    subject: string;
    subtopics?: string[];
    weakPoints?: string[];
  }) => void;
  weakTopics: WeakTopicRecord[];
  onReviseWeakTopic: (record: WeakTopicRecord) => void;
  onResolveWeakTopic: (weakTopicId: string) => void;
  gkStats: {
    quizzesCompleted: number;
    bestStreak: number;
    totalCorrect: number;
    totalAnswered: number;
  };
  onTeachGkTopic: (card: GkTopicCard) => void;
  onStartGkQuiz: (params: { topic: string; subject: string; count?: number }) => void;
  onStartGkViva: (params: { topic: string; subject: string }) => void;
  onTeachCustomGk: (topic: string) => void;
  tutorBusyAction: string | null;
  onOpenBoardSelector?: () => void;
  onOpenProgress?: () => void;
  // Govt Exam Prep Hub (Phase 1, 2 & 3)
  govtInitialTab?: GovtPrepTab;
  govtMockHistory: GovtMockHistoryItem[];
  govtMistakeBook: GovtMistakeItem[];
  govtExamPlan: GovtExamPlan;
  govtSpeedGymBest: GovtSpeedGymBest;
  govtLeaderboard: GovtLeaderboardEntry[];
  govtLeaderboardLoading: boolean;
  onRefreshGovtLeaderboard: (examFilter: string) => void;
  onOpenGovtSpeedGym: () => void;
  onUpdateGovtExamPlan: (updater: (prev: GovtExamPlan) => GovtExamPlan) => void;
  onToggleGovtDailyTask: (taskId: string) => void;
  onAddGovtDailyTask: (title: string, subjectTag: string) => void;
  onDeleteGovtDailyTask: (taskId: string) => void;
  onResetGovtDefaultTasks: (examShortName: string) => void;
  onDeleteGovtMockHistory: (mockId: string) => void;
  onToggleGovtMistakeMastered: (mistakeId: string) => void;
  onDeleteGovtMistake: (mistakeId: string) => void;
  onAskGovtMistakeOnBoard: (mistake: GovtMistakeItem) => void;
  onTeachGovtTopic: (params: {
    examName: string;
    subjectLabel: string;
    topic: string;
    mode: 'tricks' | 'pyq' | 'concept';
  }) => void;
  onStartGovtMock: (payload: StartGovtMockPayload) => void;
  onStartGovtDailyPlan: (params: {
    examName: string;
    dailyHours: string;
    targetWeeks: string;
    weakSubject?: string;
  }) => void;
  onStartGovtInterview: (params: { examName: string; topic: string }) => void;
  onGenerateGovtCheatSheet: (params: {
    examName: string;
    subjectLabel: string;
    topic: string;
  }) => void;
  onTeachCurrentAffairsItem: (params: {
    examName: string;
    headline: string;
    summary: string;
    examTip: string;
  }) => void;
  onQuizCurrentAffairs: (params: { examName: string; capsuleSummary: string }) => void;
}

export function ClassroomDrawers({
  activeTab,
  onClose,
  user,
  displayName,
  onDisplayNameChange,
  onSaveProfile,
  gradeLevel,
  onGradeChange,
  language,
  onLanguageChange,
  teachingMode,
  onTeachingModeChange,
  onSignIn,
  onSignOut,
  activeLessonId,
  activeStepIndex,
  onStartLesson,
  roomId,
  availableRooms,
  onJoinRoom,
  socketStatus,
  roomState,
  clientId,
  onCallNextStudent,
  onReleaseFloor,
  onVoteQuiz,
  onRevealQuiz,
  onEvaluateQuizWithTeacher,
  historyItems,
  historyLoading,
  onRefreshHistory,
  stats,
  robotState,
  onTriggerRobotState,
  onSolveHomework,
  homeworkLoading,
  homeworkResult,
  sessionMemory,
  latestAnalysis,
  syllabi,
  activeSyllabusId,
  onSelectSyllabus,
  onAddSyllabus,
  onDeleteSyllabus,
  onSelectChapter,
  onToggleChapterMastered,
  onTeachChapter,
  onStartChapterQuiz,
  onStartChapterViva,
  onGenerateStudySheet,
  weakTopics,
  onReviseWeakTopic,
  onResolveWeakTopic,
  gkStats,
  onTeachGkTopic,
  onStartGkQuiz,
  onStartGkViva,
  onTeachCustomGk,
  tutorBusyAction,
  onOpenBoardSelector,
  onOpenProgress,
  govtInitialTab,
  govtMockHistory,
  govtMistakeBook,
  govtExamPlan,
  govtSpeedGymBest,
  govtLeaderboard,
  govtLeaderboardLoading,
  onRefreshGovtLeaderboard,
  onOpenGovtSpeedGym,
  onUpdateGovtExamPlan,
  onToggleGovtDailyTask,
  onAddGovtDailyTask,
  onDeleteGovtDailyTask,
  onResetGovtDefaultTasks,
  onDeleteGovtMockHistory,
  onToggleGovtMistakeMastered,
  onDeleteGovtMistake,
  onAskGovtMistakeOnBoard,
  onTeachGovtTopic,
  onStartGovtMock,
  onStartGovtDailyPlan,
  onStartGovtInterview,
  onGenerateGovtCheatSheet,
  onTeachCurrentAffairsItem,
  onQuizCurrentAffairs,
}: ClassroomDrawersProps) {
  const [customRoomInput, setCustomRoomInput] = useState('');
  const [historySubView, setHistorySubView] = useState<'log' | 'memory' | 'docs'>('log');

  // Homework Solver local inputs
  const [hwQuestionInput, setHwQuestionInput] = useState('');
  const [hwAttachment, setHwAttachment] = useState<HomeworkAttachment | null>(null);
  const [hwStepFollowUp, setHwStepFollowUp] = useState('');
  const [hwUploadError, setHwUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!activeTab) return null;

  const raisedHands = (roomState?.participants || [])
    .filter((p) => p.handRaised)
    .sort((a, b) => (a.handRaisedAt || 0) - (b.handRaisedAt || 0));

  const activeQuiz = roomState?.activeQuiz || null;
  const totalQuizVotes = activeQuiz ? Object.keys(activeQuiz.votes).length : 0;
  const myVote = activeQuiz ? activeQuiz.votes[clientId] : undefined;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setHwUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setHwUploadError('File is too large (max 8 MB). Please upload a smaller photo or PDF.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64Data = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      setHwAttachment({
        fileName: file.name,
        mimeType: file.type || 'image/png',
        base64Data,
      });
    };
    reader.onerror = () => {
      setHwUploadError('Could not read uploaded file.');
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside
      aria-label="Classroom Panel"
      className="fixed inset-x-2 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950/95 text-slate-100 shadow-2xl sm:inset-x-auto sm:top-16 sm:right-4 sm:bottom-24 sm:w-[min(440px,calc(100vw-2rem))]"
    >
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-2.5">
          {activeTab === 'syllabus' && <GraduationCap className="h-4 w-4 text-sky-400" />}
          {activeTab === 'govt_exams' && <Award className="h-4 w-4 text-amber-400" />}
          {activeTab === 'gk' && <Globe2 className="h-4 w-4 text-amber-400" />}
          {activeTab === 'lessons' && <BookOpen className="h-4 w-4 text-amber-400" />}
          {activeTab === 'homework' && <FileText className="h-4 w-4 text-sky-400" />}
          {activeTab === 'community' && <Users className="h-4 w-4 text-sky-400" />}
          {activeTab === 'history' && <History className="h-4 w-4 text-emerald-400" />}
          <h2 className="font-display text-base font-semibold text-white">
            {activeTab === 'syllabus'
              ? language === 'Hindi'
                ? 'मेरा सिलेबस रोडमैप व कमज़ोर विषय'
                : 'My Syllabus Roadmap & Weak Topics'
              : activeTab === 'govt_exams'
              ? language === 'Hindi'
                ? 'सरकारी परीक्षा तैयारी (Govt Exam Hub)'
                : 'Government Exam Prep Hub'
              : activeTab === 'gk'
              ? language === 'Hindi'
                ? 'सामान्य ज्ञान (GK), ISRO/BrahMos व क्विज़'
                : 'India & World GK · Space/Defence Hub'
              : activeTab === 'lessons'
              ? 'Lessons, Modes & Student Profile'
              : activeTab === 'homework'
              ? 'AI Homework Solver (Photo / PDF / Text)'
              : activeTab === 'community'
              ? 'Shared Virtual Classroom'
              : 'Session Memory, History & System Docs'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Drawer Content */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
        {activeTab === 'syllabus' && (
          <SyllabusHubPanel
            language={language}
            gradeLevel={gradeLevel}
            userId={user?.uid || 'guest'}
            syllabi={syllabi}
            activeSyllabusId={activeSyllabusId}
            onSelectSyllabus={onSelectSyllabus}
            onAddSyllabus={onAddSyllabus}
            onDeleteSyllabus={onDeleteSyllabus}
            onSelectChapter={onSelectChapter}
            onToggleChapterMastered={onToggleChapterMastered}
            onTeachChapter={onTeachChapter}
            onStartChapterQuiz={onStartChapterQuiz}
            onStartChapterViva={onStartChapterViva}
            onGenerateStudySheet={onGenerateStudySheet}
            weakTopics={weakTopics}
            onReviseWeakTopic={onReviseWeakTopic}
            onResolveWeakTopic={onResolveWeakTopic}
            busyAction={tutorBusyAction}
            onOpenBoardSelector={onOpenBoardSelector}
            onOpenProgress={onOpenProgress}
          />
        )}

        {activeTab === 'govt_exams' && (
          <GovtExamPrepPanel
            initialTab={govtInitialTab}
            language={language}
            studentName={displayName}
            currentUserId={user?.uid}
            isSignedIn={Boolean(user)}
            mockHistory={govtMockHistory}
            mistakeBook={govtMistakeBook}
            examPlan={govtExamPlan}
            speedGymBest={govtSpeedGymBest}
            leaderboard={govtLeaderboard}
            leaderboardLoading={govtLeaderboardLoading}
            busyAction={tutorBusyAction}
            onRefreshLeaderboard={onRefreshGovtLeaderboard}
            onOpenSpeedGym={onOpenGovtSpeedGym}
            onSignIn={onSignIn}
            onUpdateExamPlan={onUpdateGovtExamPlan}
            onToggleDailyTask={onToggleGovtDailyTask}
            onAddDailyTask={onAddGovtDailyTask}
            onDeleteDailyTask={onDeleteGovtDailyTask}
            onResetDefaultTasks={onResetGovtDefaultTasks}
            onDeleteMockHistory={onDeleteGovtMockHistory}
            onToggleMistakeMastered={onToggleGovtMistakeMastered}
            onDeleteMistake={onDeleteGovtMistake}
            onAskMistakeOnBoard={onAskGovtMistakeOnBoard}
            onTeachShortcutTopic={onTeachGovtTopic}
            onStartMockTest={onStartGovtMock}
            onStartDailyPlan={onStartGovtDailyPlan}
            onStartInterviewViva={onStartGovtInterview}
            onGenerateCheatSheet={onGenerateGovtCheatSheet}
            onTeachCurrentAffairsItem={onTeachCurrentAffairsItem}
            onQuizCurrentAffairs={onQuizCurrentAffairs}
          />
        )}

        {activeTab === 'gk' && (
          <GkHubPanel
            language={language}
            gkStats={gkStats}
            busyAction={tutorBusyAction}
            onTeachGkTopic={onTeachGkTopic}
            onStartGkQuiz={onStartGkQuiz}
            onStartGkViva={onStartGkViva}
            onGenerateStudySheet={onGenerateStudySheet}
            onTeachCustomGk={onTeachCustomGk}
          />
        )}

        {activeTab === 'lessons' && (
          <div className="space-y-6">
            {/* Phase 3 Teaching Mode Selector */}
            <section className="space-y-2.5 border-b border-slate-800 pb-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Phase 3 Teaching Modes</h3>
                <span className="font-mono text-[11px] text-amber-400">{teachingMode} MODE</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {TEACHING_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onTeachingModeChange(m)}
                    className={`rounded-lg border px-2 py-1.5 text-center font-mono text-[11px] font-semibold transition-colors ${
                      teachingMode === m
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400">
                {teachingMode === 'EXPLAIN' &&
                  'Full 10-step teaching workflow with progressive speech and whiteboard diagrams.'}
                {teachingMode === 'HOMEWORK' &&
                  'Step-by-step assignment guidance without handing over only the final answer.'}
                {teachingMode === 'DOUBT' &&
                  'Deep focus on one difficult concept with fresh analogies and targeted diagrams.'}
                {teachingMode === 'PRACTICE' &&
                  'Interactive questions, answer evaluation, and adaptive remediation.'}
                {teachingMode === 'REVISION' &&
                  'Concise formula & visual concept-map summary for rapid exam revision.'}
              </p>
            </section>

            {/* Student Profile & Adaptation Controls */}
            <section className="space-y-3 border-b border-slate-800 pb-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Adaptive Teaching Profile</h3>
                {user && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                )}
              </div>

              <div>
                <label
                  htmlFor="student-display-name"
                  className="block text-xs font-medium text-slate-400"
                >
                  Display name (Professor Nova addresses you by name)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="student-display-name"
                    type="text"
                    maxLength={60}
                    value={displayName}
                    onChange={(e) => onDisplayNameChange(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    placeholder="Enter your name"
                  />
                  {user && (
                    <button
                      type="button"
                      onClick={onSaveProfile}
                      className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-700"
                    >
                      Save
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="grade-select" className="block text-xs font-medium text-slate-400">
                    Grade Level (Class 1 – Postgrad)
                  </label>
                  <select
                    id="grade-select"
                    value={gradeLevel}
                    onChange={(e) => onGradeChange(e.target.value as GradeLevel)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  >
                    {GRADE_LEVELS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="lang-select" className="block text-xs font-medium text-slate-400">
                    Language
                  </label>
                  <select
                    id="lang-select"
                    value={language}
                    onChange={(e) => onLanguageChange(e.target.value as TeachingLanguage)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  >
                    {TEACHING_LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Professor Animation State Controls */}
            <section className="space-y-2.5 border-b border-slate-800 pb-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Professor Nova Expressions</h3>
                <span className="font-mono text-[11px] text-sky-400">{robotState}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ALL_PROFESSOR_ANIMATION_STATES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onTriggerRobotState(st)}
                    className={`rounded-lg border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                      robotState === st
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </section>

            {/* Guided Multi-Subject Lessons (Math, Biology, Chemistry, Calculus) */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Step-by-Step Interactive Lessons (Math, Biology, Chemistry)
              </h3>
              <div className="space-y-3">
                {GUIDED_LESSONS.map((lesson) => {
                  const isCurrent = activeLessonId === lesson.id;
                  return (
                    <div
                      key={lesson.id}
                      className="rounded-xl border border-slate-800 bg-slate-900/90 p-4"
                    >
                      <div className="text-xs text-slate-400">
                        {lesson.subject} · {lesson.gradeRange} · {lesson.steps.length} steps
                      </div>
                      <h4 className="mt-1 font-display text-sm font-semibold text-white">
                        {lesson.title}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {lesson.description}
                      </p>

                      {isCurrent && (
                        <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-3">
                          {lesson.steps.map((st, idx) => (
                            <button
                              key={st.stepNumber}
                              type="button"
                              onClick={() => onStartLesson(lesson, idx)}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                                idx === activeStepIndex
                                  ? 'bg-amber-500/20 font-medium text-amber-300'
                                  : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">
                                {st.stepNumber}. {st.title}
                              </span>
                              <span className="ml-2 shrink-0 font-mono text-[11px]">
                                {idx === activeStepIndex ? 'Active' : 'Play'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => onStartLesson(lesson, 0)}
                          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
                        >
                          <Play className="h-3.5 w-3.5" />
                          {isCurrent ? 'Restart Lesson' : 'Start Interactive Lesson'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'homework' && (
          <div className="space-y-5">
            <section className="space-y-3 border-b border-slate-800 pb-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Upload Homework Photo, PDF, or Question
                </h3>
                <span className="font-mono text-[11px] text-sky-400">{gradeLevel}</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Upload a photograph or PDF of your assignment, or type/speak the question. Professor
                Nova will identify the subject and teach the solution step by step on the 3D
                whiteboard.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-sky-400 hover:text-white"
                >
                  <Upload className="h-3.5 w-3.5 text-sky-400" />
                  <span>{hwAttachment ? 'Change Photo / PDF' : 'Upload Photo or PDF'}</span>
                </button>

                {hwAttachment && (
                  <div className="flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-950/40 px-3 py-1.5 text-xs text-sky-200">
                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <span className="max-w-[170px] truncate">{hwAttachment.fileName}</span>
                    <button
                      type="button"
                      onClick={() => setHwAttachment(null)}
                      className="text-slate-400 hover:text-white"
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>

              {hwUploadError && (
                <p className="text-xs text-amber-300">{hwUploadError}</p>
              )}

              <div>
                <label htmlFor="hw-question-text" className="block text-xs font-medium text-slate-400">
                  Assignment Question or Instructions (optional if photo/PDF attached)
                </label>
                <textarea
                  id="hw-question-text"
                  rows={3}
                  value={hwQuestionInput}
                  onChange={(e) => setHwQuestionInput(e.target.value)}
                  placeholder="E.g., A right triangle has base 9 cm and height 12 cm. Find the hypotenuse step by step, or balance Fe + O₂ → Fe₂O₃..."
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <button
                type="button"
                disabled={homeworkLoading || (!hwQuestionInput.trim() && !hwAttachment)}
                onClick={() => {
                  void onSolveHomework({
                    questionText: hwQuestionInput.trim() || undefined,
                    attachment: hwAttachment || undefined,
                  });
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:opacity-45"
              >
                {homeworkLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Inspecting Assignment &amp; Planning Steps...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Explain Homework Step by Step on Whiteboard</span>
                  </>
                )}
              </button>
            </section>

            {/* Homework Step-by-Step Solution Breakdown & Per-Step Doubt Asker */}
            {homeworkResult && (
              <section className="space-y-3">
                <div className="rounded-xl border border-sky-800/60 bg-sky-950/30 p-3.5 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-sky-300">
                    <span className="font-semibold">{homeworkResult.detectedSubject}</span>
                    <span>{homeworkResult.detectedGradeLevel}</span>
                  </div>
                  <div className="mt-1 font-medium text-white">
                    Problem: {homeworkResult.extractedQuestion}
                  </div>
                  <div className="mt-1 text-slate-300">
                    Core Concept: {homeworkResult.coreConcept}
                  </div>
                </div>

                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Step-by-Step Walkthrough (Click any step to ask a follow-up)
                </h4>

                <div className="space-y-2.5">
                  {homeworkResult.steps.map((st) => (
                    <div
                      key={st.stepNumber}
                      className="rounded-xl border border-slate-800 bg-slate-900 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-400">
                          Step {st.stepNumber}: {st.title}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setHwStepFollowUp(
                              `Can you explain Step ${st.stepNumber} (${st.title}) in simpler words with another example?`
                            )
                          }
                          className="text-[11px] font-medium text-sky-400 underline hover:text-sky-300"
                        >
                          Ask about Step {st.stepNumber}
                        </button>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-slate-200">{st.explanation}</p>
                      {st.formulaOrKeyRule && (
                        <div className="mt-2 rounded-lg bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-sky-300">
                          {st.formulaOrKeyRule}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Ask about an individual step */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!hwStepFollowUp.trim() || homeworkLoading) return;
                    void onSolveHomework({
                      questionText: homeworkResult.extractedQuestion,
                      followUpStepQuestion: hwStepFollowUp.trim(),
                    });
                    setHwStepFollowUp('');
                  }}
                  className="space-y-2 pt-2"
                >
                  <label htmlFor="hw-step-followup" className="block text-xs font-medium text-slate-300">
                    Have a doubt about a specific step?
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="hw-step-followup"
                      type="text"
                      value={hwStepFollowUp}
                      onChange={(e) => setHwStepFollowUp(e.target.value)}
                      placeholder="Ask Professor Nova about any step above..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={homeworkLoading || !hwStepFollowUp.trim()}
                      className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-45"
                    >
                      Ask Step
                    </button>
                  </div>
                </form>
              </section>
            )}
          </div>
        )}

        {activeTab === 'community' && (
          <div className="space-y-6">
            {/* Room Directory & Switcher */}
            <section className="space-y-3 border-b border-slate-800 pb-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Virtual Classrooms</h3>
                <span className="font-mono text-xs text-slate-400">
                  {socketStatus === 'connected'
                    ? 'Live sync connected'
                    : socketStatus === 'reconnecting'
                    ? 'Reconnecting...'
                    : 'Connecting...'}
                </span>
              </div>

              <div className="space-y-2">
                {availableRooms.map((r) => (
                  <button
                    key={r.roomId}
                    type="button"
                    onClick={() => onJoinRoom(r.roomId, r.roomTitle)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                      roomId === r.roomId
                        ? 'border-sky-500 bg-sky-500/15 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{r.roomTitle}</div>
                      <div className="truncate text-xs text-slate-400">{r.activeTopic}</div>
                    </div>
                    <span className="ml-3 shrink-0 font-mono text-xs tabular-nums text-slate-300">
                      {r.participantCount} online
                    </span>
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const slug = customRoomInput
                    .trim()
                    .toLowerCase()
                    .replace(/[^a-z0-9_-]+/g, '-');
                  if (slug.length >= 2) {
                    onJoinRoom(slug, `Study Room · ${customRoomInput.trim()}`);
                    setCustomRoomInput('');
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={customRoomInput}
                  onChange={(e) => setCustomRoomInput(e.target.value)}
                  placeholder="Create or join room code..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-700"
                >
                  Join
                </button>
              </form>
            </section>

            {/* Raise Hand & Controlled Turn-Taking */}
            <section className="space-y-3 border-b border-slate-800 pb-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Turn-Taking &amp; Students ({roomState?.participants.length || 0})
                </h3>
                {raisedHands.length > 0 && (
                  <button
                    type="button"
                    onClick={onCallNextStudent}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
                  >
                    Call Next ({raisedHands.length})
                  </button>
                )}
              </div>

              {roomState?.activeSpeakerName && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-700/60 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200">
                  <span>Floor granted to: {roomState.activeSpeakerName}</span>
                  <button
                    type="button"
                    onClick={onReleaseFloor}
                    className="font-medium text-emerald-300 underline hover:text-white"
                  >
                    Release
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                {(roomState?.participants || []).map((p) => (
                  <div
                    key={p.clientId}
                    className="flex items-center justify-between rounded-lg bg-slate-900 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-white">
                        {p.displayName}
                        {p.clientId === clientId ? ' (You)' : ''}
                      </span>
                      <span className="ml-2 text-slate-400">
                        {p.gradeLevel} · {p.language}
                      </span>
                    </div>
                    {p.handRaised && (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-400">
                        <Hand className="h-3.5 w-3.5" />
                        Hand raised
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Live Group Quiz */}
            {activeQuiz && (
              <section className="space-y-3 border-b border-slate-800 pb-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Live Group Quiz</h3>
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    {totalQuizVotes} {totalQuizVotes === 1 ? 'vote' : 'votes'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-200">{activeQuiz.question}</p>
                <div className="space-y-2">
                  {activeQuiz.choices.map((choice, idx) => {
                    const count = Object.values(activeQuiz.votes).filter((v) => v === idx).length;
                    const pct =
                      totalQuizVotes > 0 ? Math.round((count / totalQuizVotes) * 100) : 0;
                    const isSelected = myVote === idx;
                    const isCorrect =
                      activeQuiz.revealed && activeQuiz.correctChoiceIndex === idx;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => onVoteQuiz(idx)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          isCorrect
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                            : isSelected
                            ? 'border-sky-500 bg-sky-500/20 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                          {choice}
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">
                          {count} ({pct}%)
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  {!activeQuiz.revealed && (
                    <button
                      type="button"
                      onClick={onRevealQuiz}
                      className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                    >
                      Reveal Answer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onEvaluateQuizWithTeacher}
                    className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
                  >
                    Ask Professor Nova to Explain
                  </button>
                </div>
              </section>
            )}

            {/* Shared Classroom Transcript */}
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-white">Classroom Discussion</h3>
              <div className="space-y-2.5">
                {(roomState?.messages || []).slice(-12).map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      m.role === 'teacher'
                        ? 'border-slate-800 bg-slate-900 text-slate-200'
                        : 'border-sky-900/60 bg-sky-950/40 text-sky-100'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-200">{m.authorName}</span>
                      <span>{m.language}</span>
                    </div>
                    <p className="mt-1 leading-relaxed">{m.content}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-5">
            {/* Segmented Switch: Session Memory vs Personal History vs System Docs */}
            <div className="flex gap-1 rounded-lg bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => setHistorySubView('memory')}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  historySubView === 'memory'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Lesson Memory
              </button>
              <button
                type="button"
                onClick={() => setHistorySubView('log')}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  historySubView === 'log'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Cloud History
              </button>
              <button
                type="button"
                onClick={() => setHistorySubView('docs')}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  historySubView === 'docs'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Phase 3 Report
              </button>
            </div>

            {historySubView === 'memory' ? (
              <div className="space-y-4 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-400">Active Session Memory</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {sessionMemory.teachingMode} MODE
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Current Topic: </span>
                    <span className="font-medium text-white">{sessionMemory.currentTopic}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Subject: </span>
                    <span className="text-slate-200">{sessionMemory.subject}</span>
                  </div>
                  {latestAnalysis && (
                    <div>
                      <span className="text-slate-400">Focus Concept: </span>
                      <span className="text-sky-300">{latestAnalysis.struggleConcept}</span>
                    </div>
                  )}
                </div>

                {sessionMemory.lessonPlanSteps.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
                    <div className="font-semibold text-white">
                      10-Step Teaching Engine · Lesson Plan
                    </div>
                    <ol className="list-decimal space-y-1 pl-4 text-slate-300">
                      {sessionMemory.lessonPlanSteps.map((step, i) => (
                        <li
                          key={step}
                          className={
                            i + 1 === sessionMemory.currentStepNumber
                              ? 'font-semibold text-amber-300'
                              : ''
                          }
                        >
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
                    <div className="font-semibold text-emerald-400">
                      Concepts Mastered ({sessionMemory.conceptsUnderstood.length})
                    </div>
                    {sessionMemory.conceptsUnderstood.length === 0 ? (
                      <p className="mt-1 text-slate-400">
                        Concepts you answer or explore will be tracked here during class.
                      </p>
                    ) : (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-200">
                        {sessionMemory.conceptsUnderstood.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
                    <div className="font-semibold text-amber-400">
                      Misunderstandings &amp; Adaptive Remediation ({sessionMemory.mistakesMade.length})
                    </div>
                    {sessionMemory.mistakesMade.length === 0 ? (
                      <p className="mt-1 text-slate-400">
                        No misunderstandings detected in this session.
                      </p>
                    ) : (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-200">
                        {sessionMemory.mistakesMade.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            ) : historySubView === 'log' ? (
              user ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3 text-xs text-slate-400">
                    <span className="font-mono tabular-nums">
                      {stats.questionsAsked} questions · {stats.lessonsCompleted} lessons
                    </span>
                    <button
                      type="button"
                      onClick={onRefreshHistory}
                      className="font-medium text-sky-400 hover:text-sky-300"
                    >
                      Refresh
                    </button>
                  </div>

                  {historyLoading ? (
                    <p className="text-xs text-slate-400">Loading your study log...</p>
                  ) : historyItems.length === 0 ? (
                    <p className="text-xs leading-relaxed text-slate-400">
                      Your saved study sessions will appear here automatically whenever you ask
                      Professor Nova a question or complete a lesson step.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {historyItems.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 text-xs"
                        >
                          <div className="text-[11px] text-slate-400">
                            {item.gradeLevel} · {item.language} ·{' '}
                            {new Date(item.createdAtMs).toLocaleDateString()}
                          </div>
                          <div className="mt-1 font-semibold text-white">{item.topic}</div>
                          <div className="mt-1 text-slate-300">Q: {item.question}</div>
                          <div className="mt-1.5 text-slate-400">{item.teacherSummary}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 text-center">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Save Your Learning History
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    Sign in with Google to save your student profile, preferred grade &amp;
                    language, and owner-isolated study history in Firebase Firestore.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="mt-4 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
                  >
                    Sign In with Google
                  </button>
                </div>
              )
            ) : (
              <div className="space-y-4 text-xs leading-relaxed text-slate-300">
                <div>
                  <h4 className="font-display text-sm font-semibold text-white">
                    Phase 3 Intelligent AI Teaching Engine &amp; Smart Whiteboard
                  </h4>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-300">
                    <li>
                      10-Step Teaching Workflow (Understand, Analyze, Plan, Explain, Write,
                      Visualize, Interact, Evaluate, Adapt, Summarize) with SSE event streaming
                      (<code className="text-sky-300">/api/teacher/stream</code>).
                    </li>
                    <li>
                      Validated Smart Whiteboard Action Engine supporting all 14 Phase 3 commands:
                      WRITE_TEXT, WRITE_FORMULA, DRAW_LINE, DRAW_SHAPE, DRAW_TRIANGLE, DRAW_GRAPH,
                      DRAW_DIAGRAM, INSERT_LABEL, HIGHLIGHT, ERASE, CLEAR_BOARD, SHOW_IMAGE,
                      SHOW_STEP, and ANIMATE_OBJECT.
                    </li>
                    <li>
                      Multi-subject visualizations across Mathematics, Physics (force diagrams,
                      circuits, waves), Chemistry (balanced equations, molecular geometry, periodic
                      tiles), Biology (annotated eukaryotic cell organelles), CS, Humanities, and
                      Commerce.
                    </li>
                    <li>
                      Multimodal Homework Solver supporting Photo, PDF, Text, and Voice questions
                      with per-step follow-up queries.
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
