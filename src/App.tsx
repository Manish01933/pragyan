import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Camera,
  FileText,
  Hand,
  IdCard,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  PanelLeft,
  PanelRight,
  Paperclip,
  PhoneOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  SwitchCamera,
  Upload,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  BoardColorTheme,
  CameraPreset,
  ClassroomSceneHandle,
  GraphicsQualityTier,
  Interactive3DObjectId,
} from './components/ClassroomScene3D';
import { ClassroomDrawers, type ActiveDrawerTab } from './components/ClassroomDrawers';
import { BlackboardAssessmentHud } from './components/BlackboardAssessmentHud';
import {
  CelebrationConfettiOverlay,
  type CelebrationBurstEvent,
} from './components/CelebrationConfettiOverlay';
import {
  ClassroomConversationDrawer,
  type ConversationTurn,
} from './components/ClassroomConversationDrawer';
import { FullscreenBlackboardModal } from './components/FullscreenBlackboardModal';
import { FaceToFaceCallHud } from './components/FaceToFaceCallHud';
import { HomeworkHistoryDrawer } from './components/HomeworkHistoryDrawer';
import { LeftClassroomSidebar } from './components/LeftClassroomSidebar';
import { RightClassroomSidebar } from './components/RightClassroomSidebar';
import { SequentialHomeworkRibbon } from './components/SequentialHomeworkRibbon';
import { StudySheetModal } from './components/StudySheetModal';
import { StudentIdModal } from './components/StudentIdModal';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { SyllabusOnboardingModal } from './components/SyllabusOnboardingModal';
import { StudentProgressModal } from './components/StudentProgressModal';
import { UploadHomeworkModal } from './components/UploadHomeworkModal';
import { GovtMockTestModal } from './components/GovtMockTestModal';
import { GovtSpeedGymModal } from './components/GovtSpeedGymModal';
import { UnifiedIntroBoard } from './components/UnifiedIntroBoard';
import type { GovtPrepTab, StartGovtMockPayload } from './components/GovtExamPrepPanel';
import {
  GOVT_EXAM_PRESETS,
  createDefaultGovtDailyTasks,
  getLocalIsoDate,
  type GovtExamPlan,
  type GovtLeaderboardEntry,
  type GovtMistakeItem,
  type GovtMockHistoryItem,
  type GovtSpeedGymBest,
} from './data/govtExams';
import { GUIDED_LESSONS } from './data/guidedLessons';
import { playQuizSoundEffect } from './lib/celebrationEffects';
import type { BoardLivePayload } from './three/whiteboardCanvas';
import {
  getBilingualLabels,
  getBilingualPlaceholder,
  getOpeningGreeting,
  getStarterSuggestions,
} from './lib/bilingualCopy';
import { useClassroomSocket } from './hooks/useClassroomSocket';
import { useLiveTeacher } from './hooks/useLiveTeacher';
import { useVoiceRecorder } from './hooks/useVoiceRecorder';
import {
  auth,
  deleteGovtExamMockFromCloud,
  deleteHomeworkHistoryFromCloud,
  deleteStudentSyllabusFromCloud,
  fetchGovtExamMocksFromCloud,
  fetchGovtExamPlanFromCloud,
  fetchGovtLeaderboard,
  fetchHomeworkHistoryFromCloud,
  fetchLearningHistory,
  fetchMyStudentRegistration,
  fetchStudentSyllabiFromCloud,
  fetchWeakTopicsFromCloud,
  generateStudentIdCode,
  getTodayIsoDate,
  incrementStudentCounter,
  loadOrCreateStudentProfile,
  publishGovtLeaderboardEntry,
  saveGovtExamMockToCloud,
  saveGovtExamPlanToCloud,
  saveHomeworkHistoryToCloud,
  saveLearningHistoryEntry,
  saveStudentRegistrationToCloud,
  saveStudentSyllabusToCloud,
  saveWeakTopicToCloud,
  signInWithGoogle,
  signOutStudent,
  updateStudentPreferences,
  updateWeakTopicResolvedInCloud,
} from './lib/firebase';
import { teacherVoiceEngine } from './lib/voiceEngine';
import type { ActiveTtsProviderName } from './lib/voiceProviders';
import {
  mapGestureToAnimationState,
  type ProfessorAnimationState,
} from './three/professorAnimationController';
import {
  CLASSROOM_SUBJECT_CHOICES,
  type AcademicSubject,
  type ActiveSyllabusContext,
  type AutonomousDifficulty,
  type AutonomousSessionState,
  type AutonomousTurnUpdate,
  type GkTopicCard,
  type GradeLevel,
  type GuidedLesson,
  type HomeworkAttachment,
  type HomeworkHistoryRecord,
  type HomeworkSequenceResponse,
  type HomeworkSolveResponse,
  type InteractiveQuizSession,
  type LearningHistoryItem,
  type RobotEmotion,
  type SessionMemoryContext,
  type StudentRegistration,
  type StudentRegistrationFormInput,
  type StudentSyllabus,
  type StudySheetDocument,
  type SyllabusChapter,
  type TeacherLessonResponse,
  type TeachingAction,
  type TeachingAnalysisMetadata,
  type TeachingLanguage,
  type TeachingMode,
  type TutorQuizQuestion,
  type VivaQuestionEvaluation,
  type VivaSessionState,
  type WeakTopicRecord,
} from './types/classroom';

// Lazy-load the Three.js 3D classroom bundle to speed up initial paint on desktop & Android
const LazyClassroomScene3D = lazy(() => import('./components/ClassroomScene3D'));

function detectInitialQualityTier(): GraphicsQualityTier {
  if (typeof window === 'undefined') return 'balanced';
  try {
    const saved = localStorage.getItem('roboclass_quality_tier') as GraphicsQualityTier | null;
    if (saved === 'high' || saved === 'balanced' || saved === 'performance') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }

  const isTouchMobile =
    window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768;
  const deviceMemory =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
      : 8;
  const cpuCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;

  if (isTouchMobile && (deviceMemory <= 4 || cpuCores <= 4)) {
    return 'performance';
  }
  if (isTouchMobile || deviceMemory <= 4) {
    return 'balanced';
  }
  return 'high';
}

function getOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem('roboclass_client_id');
    if (existing) return existing;
    const next = `stu_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    sessionStorage.setItem('roboclass_client_id', next);
    return next;
  } catch {
    return `stu_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }
}

function StudentCameraPreview({
  stream,
  facingMode,
  onFlip,
  onClose,
  label,
}: {
  stream: MediaStream;
  facingMode: 'user' | 'environment';
  onFlip: () => void;
  onClose: () => void;
  label: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = stream;
    const resumePreview = () => {
      if (el.paused && el.srcObject === stream) {
        void el.play().catch(() => {});
      }
    };
    const handleVis = () => {
      if (!document.hidden) resumePreview();
    };
    el.addEventListener('pause', resumePreview);
    document.addEventListener('visibilitychange', handleVis);
    resumePreview();
    return () => {
      el.removeEventListener('pause', resumePreview);
      document.removeEventListener('visibilitychange', handleVis);
      el.srcObject = null;
    };
  }, [stream]);

  return (
    <div className="fixed top-[calc(3.8rem+env(safe-area-inset-top))] right-3 z-20 overflow-hidden rounded-xl border border-emerald-500/50 bg-slate-950 shadow-2xl">
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className={`h-28 w-36 object-cover sm:h-36 sm:w-48 ${
          facingMode === 'user' ? '-scale-x-100' : ''
        }`}
      />
      <div className="flex items-center justify-between gap-1.5 bg-slate-950/95 px-2 py-1 text-[10px] font-medium text-slate-200">
        <span className="truncate">{label}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onFlip}
            aria-label="Flip camera"
            title="Switch front / rear camera"
            className="rounded bg-slate-800 p-1 text-emerald-300 hover:bg-slate-700 hover:text-white"
          >
            <SwitchCamera className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Turn off camera"
            className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-rose-600 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

function isExplicitHomeworkPrompt(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return false;
  if (
    /\b(check\s+(my\s+)?homework|solve\s+(my\s+|this\s+)?homework|homework\s*:|mera\s+homework|home\s*work\s+check)\b/i.test(
      cleaned
    ) ||
    /(होमवर्क\s*(चेक|हल|सॉल्व|देख)|मेरा\s+होमवर्क)/i.test(cleaned)
  ) {
    return true;
  }
  // Multi-line pasted numbered worksheet problems (e.g. "1) ... \n 2) ...")
  if (/\b1[.)]\s+.+\n+\s*2[.)]\s+/i.test(cleaned)) {
    return true;
  }
  return false;
}

async function prepareHomeworkAttachment(file: File): Promise<HomeworkAttachment> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.startsWith('image/');

  if (!isPdf && !isImage) {
    throw new Error('Please upload an image (JPG/PNG/WebP) or PDF homework file.');
  }

  if (isPdf) {
    if (file.size > 8 * 1024 * 1024) {
      throw new Error('PDF is larger than 8 MB. Please upload a smaller homework PDF.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read PDF file.'));
      reader.readAsDataURL(file);
    });
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64Data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: 'application/pdf',
      fileName: file.name || 'homework.pdf',
    };
  }

  // Compress & resize phone/desktop photos to max 1440px JPEG for crisp handwriting + fast upload
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode homework image.'));
      image.src = objectUrl;
    });

    const maxDim = 1440;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not prepare homework image canvas.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64Data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: 'image/jpeg',
      fileName: file.name || `homework_${Date.now()}.jpg`,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function HomeworkWebcamModal({
  open,
  language,
  onCapture,
  onFallbackFilePick,
  onClose,
}: {
  open: boolean;
  language: TeachingLanguage;
  onCapture: (attachment: HomeworkAttachment) => void;
  onFallbackFilePick?: () => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [camError, setCamError] = useState<string | null>(null);
  const [camReady, setCamReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const startCam = async () => {
      setCamError(null);
      setCamReady(false);
      const hadStream = Boolean(streamRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (hadStream) {
        await new Promise((resolve) => window.setTimeout(resolve, 140));
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCamError(
          language === 'Hindi'
            ? 'इस ब्राउज़र में लाइव वेबकैम उपलब्ध नहीं है। नीचे से फ़ोटो चुनें।'
            : 'Live webcam is unavailable in this browser. Use the photo picker below.'
        );
        return;
      }
      try {
        let stream: MediaStream | null = null;
        const attempts: MediaStreamConstraints[] = [
          {
            video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
            audio: false,
          },
          { video: { facingMode: facing }, audio: false },
          { video: true, audio: false },
        ];
        let lastErr: unknown = null;
        for (const constraints of attempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            break;
          } catch (attemptErr) {
            lastErr = attemptErr;
            if (attemptErr instanceof DOMException && attemptErr.name === 'NotAllowedError') {
              throw attemptErr;
            }
          }
        }
        if (!stream) throw lastErr || new Error('Could not open camera.');

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCamReady(true);
        }
      } catch (err) {
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setCamError(
            language === 'Hindi'
              ? 'कैमरा अनुमति ब्लॉक है। कृपया ब्राउज़र में Camera Allow करें या नीचे से फ़ोटो चुनें।'
              : 'Camera permission was blocked. Please allow Camera in your browser or snap/upload a photo below.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCamError(
            language === 'Hindi'
              ? 'इस डिवाइस पर कोई कैमरा नहीं मिला। नीचे से फ़ोटो चुनें।'
              : 'No camera detected on this device. Choose a homework photo below.'
          );
        } else {
          setCamError(
            language === 'Hindi'
              ? 'कैमरा चालू नहीं हो सका। कृपया फिर कोशिश करें या फ़ोटो चुनें।'
              : 'Could not start camera. Try again or upload a homework photo below.'
          );
        }
      }
    };

    void startCam();
    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facing, language, open]);

  if (!open) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const commaIdx = dataUrl.indexOf(',');
    onCapture({
      base64Data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: 'image/jpeg',
      fileName: `homework_photo_${Date.now()}.jpg`,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Camera className="h-4 w-4 text-emerald-400" />
            <span>
              {language === 'Hindi' ? 'होमवर्क पेज की फ़ोटो लें' : 'Snap Homework Page'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative aspect-[4/3] w-full bg-black">
          {camError ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-amber-200">
              <p>{camError}</p>
              {onFallbackFilePick && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFallbackFilePick();
                  }}
                  className="flex h-11 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <Upload className="h-4 w-4" />
                  <span>
                    {language === 'Hindi'
                      ? 'डिवाइस से फ़ोटो चुनें'
                      : 'Choose / Snap Photo Instead'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              onLoadedMetadata={() => setCamReady(true)}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-800 px-4 py-3">
          <button
            type="button"
            onClick={() => setFacing((prev) => (prev === 'environment' ? 'user' : 'environment'))}
            className="flex h-11 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white"
          >
            <SwitchCamera className="h-4 w-4" />
            <span>{language === 'Hindi' ? 'कैमरा बदलें' : 'Flip'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-lg border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-slate-300 hover:text-white"
            >
              {language === 'Hindi' ? 'रद्द करें' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={!!camError || !camReady}
              onClick={handleSnap}
              className="flex h-11 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45"
            >
              <Camera className="h-4 w-4" />
              <span>{language === 'Hindi' ? 'फ़ोटो क्लिक करें' : 'Capture Page'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [clientId] = useState<string>(() => getOrCreateClientId());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Adaptive student preferences & Student ID registration (hydrates immediately from localStorage so AI Tutor knows the student before first word)
  const [studentRegistration, setStudentRegistration] = useState<StudentRegistration | null>(() => {
    try {
      const raw = localStorage.getItem('gurugyan_student_id_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as StudentRegistration;
        if (parsed && typeof parsed.studentName === 'string' && parsed.studentName.trim()) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [studentIdModalOpen, setStudentIdModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [boardSelectorOpen, setBoardSelectorOpen] = useState(false);
  const [progressModalOpen, setProgressModalOpen] = useState(false);
  const [boardSyllabusOverride, setBoardSyllabusOverride] = useState<
    ActiveSyllabusContext | undefined
  >(undefined);
  const [displayName, setDisplayName] = useState(() => {
    try {
      const raw = localStorage.getItem('gurugyan_student_id_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as StudentRegistration;
        if (parsed?.studentName?.trim()) return parsed.studentName.trim();
      }
    } catch {
      // ignore
    }
    return 'Student';
  });
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(() => {
    try {
      const raw = localStorage.getItem('gurugyan_student_id_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as StudentRegistration;
        if (parsed?.className) return parsed.className;
      }
    } catch {
      // ignore
    }
    return 'Class 8';
  });
  const [language, setLanguage] = useState<TeachingLanguage>('English');
  const [teachingMode, setTeachingMode] = useState<TeachingMode>('EXPLAIN');
  const [stats, setStats] = useState({ questionsAsked: 0, lessonsCompleted: 0 });
  const [historyItems, setHistoryItems] = useState<LearningHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Phase 4 Clean Session-Level Lesson Memory (NEVER starts with Pythagoras or hardcoded Math!)
  const [sessionMemory, setSessionMemory] = useState<SessionMemoryContext>({
    currentTopic: '',
    subject: '',
    teachingMode: 'EXPLAIN',
    currentStepNumber: 1,
    lessonPlanSteps: [],
    previousExplanations: [],
    studentAnswers: [],
    mistakesMade: [],
    conceptsUnderstood: [],
  });
  const [latestAnalysis, setLatestAnalysis] = useState<TeachingAnalysisMetadata | null>(null);
  const [workflowStageLabel, setWorkflowStageLabel] = useState<string>('Ready to Teach');
  const [suggestedTopics, setSuggestedTopics] = useState<string[]>([]);
  const [conversationOpen, setConversationOpen] = useState<boolean>(false);
  const [conversationTurns, setConversationTurns] = useState<ConversationTurn[]>(() => [
    {
      id: 'welcome-turn',
      role: 'teacher',
      text: getOpeningGreeting('English'),
      timestamp: Date.now(),
    },
  ]);

  // Phase 5 Persistent Autonomous Teaching State Machine (restores across refresh)
  const createFreshAutonomousSession = useCallback(
    (level: GradeLevel): AutonomousSessionState => ({
      sessionId: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      state: 'WELCOME',
      mode: 'idle',
      subject: '',
      topic: '',
      gradeLevel: level,
      difficulty: 'medium',
      currentQuestionNumber: 0,
      totalQuestions: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      score: 0,
      maxScore: 0,
      currentQuestion: null,
      previousQuestions: [],
      previousExplanations: [],
      updatedAt: Date.now(),
    }),
    []
  );

  const [autonomousSession, setAutonomousSession] = useState<AutonomousSessionState>(() => {
    try {
      const raw = localStorage.getItem('roboclass_autonomous_session_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as AutonomousSessionState;
        if (parsed && parsed.sessionId && parsed.state) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return {
      sessionId: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      state: 'WELCOME',
      mode: 'idle',
      subject: '',
      topic: '',
      gradeLevel: 'Class 8',
      difficulty: 'medium',
      currentQuestionNumber: 0,
      totalQuestions: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      score: 0,
      maxScore: 0,
      currentQuestion: null,
      previousQuestions: [],
      previousExplanations: [],
      updatedAt: Date.now(),
    };
  });
  const autonomousSessionRef = useRef<AutonomousSessionState>(autonomousSession);
  useEffect(() => {
    autonomousSessionRef.current = autonomousSession;
    try {
      localStorage.setItem('roboclass_autonomous_session_v1', JSON.stringify(autonomousSession));
    } catch {
      // ignore storage errors
    }
  }, [autonomousSession]);

  // Phase 3 Homework Solver State
  const [homeworkLoading, setHomeworkLoading] = useState(false);
  const [homeworkResult, setHomeworkResult] = useState<HomeworkSolveResponse | null>(null);

  // Classroom room & navigation state (Clean Open Studio — zero hardcoded Pythagoras!)
  const [roomId, setRoomId] = useState('open-classroom-101');
  const [roomTitle, setRoomTitle] = useState('GURUGYAN AI · Main Studio');
  const [availableRooms, setAvailableRooms] = useState<
    Array<{ roomId: string; roomTitle: string; activeTopic: string; participantCount: number }>
  >([
    {
      roomId: 'open-classroom-101',
      roomTitle: 'GURUGYAN AI · Main Studio',
      activeTopic: '',
      participantCount: 1,
    },
  ]);

  // 3D Viewport, Fullscreen, Quality Tier, Collapsible Sidebars & HD Blackboard Reader state
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('classroom');
  const [qualityTier, setQualityTier] = useState<GraphicsQualityTier>(() =>
    detectInitialQualityTier()
  );
  const [boardColorTheme, setBoardColorTheme] = useState<BoardColorTheme>(() => {
    try {
      const saved = localStorage.getItem('gurugyan_board_color_v2') as BoardColorTheme | null;
      if (saved === 'black' || saved === 'green' || saved === 'red' || saved === 'blue') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'black';
  });
  const [boardZoomOpen, setBoardZoomOpen] = useState(false);
  const [liveBoardData, setLiveBoardData] = useState<BoardLivePayload | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawerTab>(null);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleQualityTierChange = useCallback((nextTier: GraphicsQualityTier) => {
    setQualityTier(nextTier);
    try {
      localStorage.setItem('roboclass_quality_tier', nextTier);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleBoardColorThemeChange = useCallback((nextColor: BoardColorTheme) => {
    setBoardColorTheme(nextColor);
    sceneHandleRef.current?.setBoardColorTheme(nextColor);
    try {
      localStorage.setItem('gurugyan_board_color_v2', nextColor);
    } catch {
      // ignore storage errors
    }
  }, []);

  const openHdBlackboard = useCallback(() => {
    const latest = sceneHandleRef.current?.getBoardLivePayload();
    if (latest) {
      setLiveBoardData(latest);
    }
    setLeftSidebarOpen(false);
    setRightSidebarOpen(false);
    setBoardZoomOpen(true);
  }, []);

  // Human Professor 8-State Animation & Voice State
  const [robotState, setRobotState] = useState<ProfessorAnimationState>('WELCOME');
  const [robotEmotion, setRobotEmotion] = useState<RobotEmotion>('friendly');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [autoTalkEnabled, setAutoTalkEnabled] = useState(false);
  const [handsFreeFaceToFace, setHandsFreeFaceToFace] = useState(false);
  const [homeworkMenuOpen, setHomeworkMenuOpen] = useState(false);
  const [stagedHomework, setStagedHomework] = useState<HomeworkAttachment | null>(null);
  const [webcamModalOpen, setWebcamModalOpen] = useState(false);
  const homeworkFileInputRef = useRef<HTMLInputElement | null>(null);
  const homeworkCameraInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTtsProvider, setActiveTtsProvider] = useState<ActiveTtsProviderName>('gemini-tts');
  const [autoplayNeedsTap, setAutoplayNeedsTap] = useState(false);
  const [introHasStartedSpeaking, setIntroHasStartedSpeaking] = useState(false);
  const [lastSpokenText, setLastSpokenText] = useState<string>(() => getOpeningGreeting('English'));
  const [lastRecognizedQuestion, setLastRecognizedQuestion] = useState<string | null>(null);
  const [subtitleText, setSubtitleText] = useState<string>(() => getOpeningGreeting('English'));
  const [activeActionLabel, setActiveActionLabel] = useState<string>(
    () => getBilingualLabels('English').welcomingStatus
  );
  const [followUps, setFollowUps] = useState<string[]>(() => getStarterSuggestions('English'));
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [showCameraGuideCue, setShowCameraGuideCue] = useState<boolean>(false);

  // Upload Your Homework, Sequential Auto-Teaching Runner & Homework History State
  const [uploadHomeworkOpen, setUploadHomeworkOpen] = useState<boolean>(false);
  const [homeworkHistoryOpen, setHomeworkHistoryOpen] = useState<boolean>(false);
  const [homeworkHistory, setHomeworkHistory] = useState<HomeworkHistoryRecord[]>(() => {
    try {
      const raw = localStorage.getItem('roboclass_homework_history_v1');
      return raw ? (JSON.parse(raw) as HomeworkHistoryRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [activeHomeworkSeq, setActiveHomeworkSeq] = useState<{
    record: HomeworkHistoryRecord;
    currentIndex: number;
    paused: boolean;
    isTeachingItem: boolean;
    isReplay: boolean;
    waitingForUnderstanding?: boolean;
  } | null>(null);
  const [seqCountdownSec, setSeqCountdownSec] = useState<number | null>(null);
  const seqRunTokenRef = useRef<number>(0);
  const seqCountdownTimerRef = useRef<number>(0);
  const activeHomeworkSeqRef = useRef(activeHomeworkSeq);
  activeHomeworkSeqRef.current = activeHomeworkSeq;
  const confirmSeqUnderstoodRef = useRef<() => void>(() => {});
  const repeatSeqItemRef = useRef<() => void>(() => {});

  useEffect(() => {
    try {
      localStorage.setItem(
        'roboclass_homework_history_v1',
        JSON.stringify(homeworkHistory.slice(0, 30))
      );
    } catch {
      // ignore storage quota
    }
  }, [homeworkHistory]);

  // Guided step-by-step lesson tracker
  const [activeLesson, setActiveLesson] = useState<GuidedLesson | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  // World No. 1 Tutor Suite State (Custom Syllabus, GK Stats, Blackboard Quiz, Oral Viva, Weak Topics, Study Sheets)
  const [syllabi, setSyllabi] = useState<StudentSyllabus[]>(() => {
    try {
      const raw = localStorage.getItem('roboclass_syllabi_v1');
      return raw ? (JSON.parse(raw) as StudentSyllabus[]) : [];
    } catch {
      return [];
    }
  });
  const [activeSyllabusId, setActiveSyllabusId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('roboclass_active_syllabus_id');
    } catch {
      return null;
    }
  });
  const [weakTopics, setWeakTopics] = useState<WeakTopicRecord[]>(() => {
    try {
      const raw = localStorage.getItem('roboclass_weak_topics_v1');
      return raw ? (JSON.parse(raw) as WeakTopicRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [gkStats, setGkStats] = useState<{
    quizzesCompleted: number;
    bestStreak: number;
    totalCorrect: number;
    totalAnswered: number;
  }>(() => {
    try {
      const raw = localStorage.getItem('roboclass_gk_stats_v1');
      return raw
        ? (JSON.parse(raw) as {
            quizzesCompleted: number;
            bestStreak: number;
            totalCorrect: number;
            totalAnswered: number;
          })
        : { quizzesCompleted: 0, bestStreak: 0, totalCorrect: 0, totalAnswered: 0 };
    } catch {
      return { quizzesCompleted: 0, bestStreak: 0, totalCorrect: 0, totalAnswered: 0 };
    }
  });
  const [quizSession, setQuizSession] = useState<InteractiveQuizSession | null>(null);
  const [vivaSession, setVivaSession] = useState<VivaSessionState | null>(null);
  const [studySheet, setStudySheet] = useState<StudySheetDocument | null>(null);
  const [tutorBusyAction, setTutorBusyAction] = useState<string | null>(null);
  const [celebrationEvent, setCelebrationEvent] = useState<CelebrationBurstEvent | null>(null);
  const [govtMockOpen, setGovtMockOpen] = useState(false);
  const [govtMockConfig, setGovtMockConfig] = useState<StartGovtMockPayload | null>(null);
  const [govtMockHistory, setGovtMockHistory] = useState<GovtMockHistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem('gurugyan_govt_mocks_v1');
      return raw ? (JSON.parse(raw) as GovtMockHistoryItem[]) : [];
    } catch {
      return [];
    }
  });
  const [govtMistakeBook, setGovtMistakeBook] = useState<GovtMistakeItem[]>(() => {
    try {
      const raw = localStorage.getItem('gurugyan_govt_mistakes_v1');
      return raw ? (JSON.parse(raw) as GovtMistakeItem[]) : [];
    } catch {
      return [];
    }
  });
  const [govtExamPlan, setGovtExamPlan] = useState<GovtExamPlan>(() => {
    try {
      const raw = localStorage.getItem('gurugyan_govt_plan_v1');
      if (raw) return JSON.parse(raw) as GovtExamPlan;
    } catch {
      // ignore
    }
    return {
      targetExamId: 'ssc',
      customExamName: '',
      dailyHours: '2 hrs',
      targetWeeks: '8 weeks',
      streakCount: 0,
      lastActiveDate: getLocalIsoDate(),
      tasks: createDefaultGovtDailyTasks('SSC', false),
      updatedAtMs: Date.now(),
    };
  });
  const govtPlanDirtyRef = useRef(false);
  const [govtSpeedGymOpen, setGovtSpeedGymOpen] = useState(false);
  const [govtSpeedGymBest, setGovtSpeedGymBest] = useState<GovtSpeedGymBest>(() => {
    try {
      const raw = localStorage.getItem('gurugyan_govt_speed_v1');
      return raw
        ? (JSON.parse(raw) as GovtSpeedGymBest)
        : { bestQpm: 0, bestStreak: 0, totalSolved: 0 };
    } catch {
      return { bestQpm: 0, bestStreak: 0, totalSolved: 0 };
    }
  });
  const [govtLeaderboard, setGovtLeaderboard] = useState<GovtLeaderboardEntry[]>([]);
  const [govtLeaderboardLoading, setGovtLeaderboardLoading] = useState(false);
  const [homeViewMode, setHomeViewMode] = useState<'board' | 'classroom'>('board');
  const [govtInitialTab, setGovtInitialTab] = useState<GovtPrepTab>('teach');

  const vivaSessionRef = useRef<VivaSessionState | null>(null);
  const submitVivaAnswerRef = useRef<(answer: string) => void>(() => {});

  useEffect(() => {
    vivaSessionRef.current = vivaSession;
  }, [vivaSession]);

  useEffect(() => {
    try {
      localStorage.setItem('roboclass_syllabi_v1', JSON.stringify(syllabi));
    } catch {
      // ignore storage quota errors
    }
  }, [syllabi]);

  useEffect(() => {
    try {
      if (activeSyllabusId) {
        localStorage.setItem('roboclass_active_syllabus_id', activeSyllabusId);
      } else {
        localStorage.removeItem('roboclass_active_syllabus_id');
      }
    } catch {
      // ignore
    }
  }, [activeSyllabusId]);

  useEffect(() => {
    try {
      localStorage.setItem('roboclass_weak_topics_v1', JSON.stringify(weakTopics));
    } catch {
      // ignore
    }
  }, [weakTopics]);

  useEffect(() => {
    try {
      localStorage.setItem('roboclass_gk_stats_v1', JSON.stringify(gkStats));
    } catch {
      // ignore
    }
  }, [gkStats]);

  useEffect(() => {
    try {
      localStorage.setItem('gurugyan_govt_mocks_v1', JSON.stringify(govtMockHistory));
    } catch {
      // ignore
    }
  }, [govtMockHistory]);

  useEffect(() => {
    try {
      localStorage.setItem('gurugyan_govt_mistakes_v1', JSON.stringify(govtMistakeBook));
    } catch {
      // ignore
    }
  }, [govtMistakeBook]);

  useEffect(() => {
    try {
      localStorage.setItem('gurugyan_govt_plan_v1', JSON.stringify(govtExamPlan));
    } catch {
      // ignore
    }
    if (!user || !govtPlanDirtyRef.current) return;
    const timer = window.setTimeout(() => {
      govtPlanDirtyRef.current = false;
      void saveGovtExamPlanToCloud(user.uid, govtExamPlan).catch(() => {});
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [govtExamPlan, user]);

  useEffect(() => {
    try {
      localStorage.setItem('gurugyan_govt_speed_v1', JSON.stringify(govtSpeedGymBest));
    } catch {
      // ignore
    }
  }, [govtSpeedGymBest]);

  const activeSyllabusContext = useMemo<ActiveSyllabusContext | undefined>(() => {
    if (boardSyllabusOverride) return boardSyllabusOverride;
    const syl = syllabi.find((s) => s.id === activeSyllabusId) || syllabi[0];
    if (!syl || syl.chapters.length === 0) return undefined;
    const ch = syl.chapters.find((c) => c.id === syl.activeChapterId) || syl.chapters[0];
    if (!ch) return undefined;
    return {
      syllabusTitle: syl.title,
      boardOrExam: syl.boardOrExam,
      subject: `${syl.subject} · ${ch.unit}`,
      chapterTitle: ch.title,
      subtopics: ch.subtopics,
    };
  }, [activeSyllabusId, boardSyllabusOverride, syllabi]);

  // Question input
  const [questionInput, setQuestionInput] = useState('');

  // Mutable refs for 60fps 3D sync & async cancellation
  const audioAmplitudeRef = useRef<number>(0);
  const sceneHandleRef = useRef<ClassroomSceneHandle | null>(null);
  const sequenceTokenRef = useRef<number>(0);
  const voiceMutedRef = useRef<boolean>(voiceMuted);
  const autoTalkEnabledRef = useRef<boolean>(autoTalkEnabled);
  const activeDrawerRef = useRef<ActiveDrawerTab>(activeDrawer);
  const hasStartedCustomTopicRef = useRef<boolean>(false);
  const autoTalkTimerRef = useRef<number>(0);
  const startRecordingRef = useRef<() => Promise<void>>(async () => {});
  const welcomeTriggeredRef = useRef<boolean>(false);
  const playOpeningWelcomeRef = useRef<(overrideLanguage?: TeachingLanguage) => Promise<void>>(
    async () => {}
  );
  const introPlayedAudiblyRef = useRef<boolean>(false);
  const isLiveRef = useRef<boolean>(false);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  useEffect(() => {
    autoTalkEnabledRef.current = autoTalkEnabled;
    if (!autoTalkEnabled) {
      window.clearTimeout(autoTalkTimerRef.current);
    }
  }, [autoTalkEnabled]);

  useEffect(() => {
    activeDrawerRef.current = activeDrawer;
  }, [activeDrawer]);

  useEffect(() => {
    return () => {
      window.clearTimeout(autoTalkTimerRef.current);
    };
  }, []);

  // Keep sessionMemory teachingMode synced
  useEffect(() => {
    setSessionMemory((prev) => ({ ...prev, teachingMode }));
  }, [teachingMode]);

  // Keyboard shortcut: 'Escape' closes open sidebars or modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLeftSidebarOpen(false);
        setRightSidebarOpen(false);
        setActiveDrawer(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Track browser fullscreen changes cleanly
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else {
        setLeftSidebarOpen(false);
        setRightSidebarOpen(false);
        setActiveDrawer(null);
      }
    } catch {
      setLeftSidebarOpen(false);
      setRightSidebarOpen(false);
      setActiveDrawer(null);
    }
  }, []);

  // Fetch active rooms list
  const refreshRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as {
          rooms: Array<{
            roomId: string;
            roomTitle: string;
            activeTopic: string;
            participantCount: number;
          }>;
        };
        if (Array.isArray(data.rooms)) {
          setAvailableRooms(data.rooms);
        }
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    void refreshRooms();
  }, [refreshRooms, activeDrawer]);

  // Firebase Auth subscription & student profile hydration (Phase 1 preserved)
  const loadHistory = useCallback(async (uid: string) => {
    setHistoryLoading(true);
    try {
      const items = await fetchLearningHistory(uid);
      setHistoryItems(items);
    } catch (err) {
      console.error('Could not load learning history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          const profile = await loadOrCreateStudentProfile(firebaseUser, {
            gradeLevel,
            preferredLanguage: language,
          });
          setDisplayName(profile.displayName);
          setGradeLevel(profile.gradeLevel);
          setLanguage(profile.preferredLanguage);
          // Sync official Student ID registration from Firestore so Admin PDF records & AI tutor stay consistent
          void fetchMyStudentRegistration(firebaseUser.uid)
            .then((cloudReg) => {
              if (cloudReg) {
                setStudentRegistration(cloudReg);
                setDisplayName(cloudReg.studentName);
                setGradeLevel(cloudReg.className);
                try {
                  localStorage.setItem('gurugyan_student_id_v1', JSON.stringify(cloudReg));
                } catch {
                  // ignore
                }
              }
            })
            .catch(() => {});
          if (!hasStartedCustomTopicRef.current) {
            const greeting = getOpeningGreeting(profile.preferredLanguage, profile.displayName);
            setSubtitleText(greeting);
            setLastSpokenText(greeting);
            setFollowUps(getStarterSuggestions(profile.preferredLanguage));
            sceneHandleRef.current?.setLanguageWelcome(profile.preferredLanguage);
          }
          setStats({
            questionsAsked: profile.questionsAsked,
            lessonsCompleted: profile.lessonsCompleted,
          });
          void loadHistory(firebaseUser.uid);
          // Sync student custom syllabi and weak topics from Firestore
          void fetchStudentSyllabiFromCloud(firebaseUser.uid)
            .then((cloudSyllabi) => {
              if (cloudSyllabi.length > 0) {
                setSyllabi(cloudSyllabi);
                setActiveSyllabusId((cur) =>
                  cur && cloudSyllabi.some((s) => s.id === cur) ? cur : cloudSyllabi[0].id
                );
              }
            })
            .catch(() => {});
          void fetchWeakTopicsFromCloud(firebaseUser.uid)
            .then((cloudWeak) => {
              if (cloudWeak.length > 0) {
                setWeakTopics(cloudWeak);
              }
            })
            .catch(() => {});
          void fetchHomeworkHistoryFromCloud(firebaseUser.uid)
            .then((cloudHw) => {
              if (cloudHw.length > 0) {
                setHomeworkHistory((localPrev) => {
                  const map = new Map<string, HomeworkHistoryRecord>();
                  for (const item of localPrev) map.set(item.id, item);
                  for (const item of cloudHw) map.set(item.id, item);
                  return Array.from(map.values())
                    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
                    .slice(0, 30);
                });
              }
            })
            .catch(() => {});
          void fetchGovtExamMocksFromCloud(firebaseUser.uid)
            .then((cloudMocks) => {
              if (cloudMocks.length > 0) {
                setGovtMockHistory((localPrev) => {
                  const map = new Map<string, GovtMockHistoryItem>();
                  for (const item of localPrev) map.set(item.id, item);
                  for (const item of cloudMocks) map.set(item.id, item);
                  return Array.from(map.values())
                    .sort((a, b) => b.completedAtMs - a.completedAtMs)
                    .slice(0, 30);
                });
              }
            })
            .catch(() => {});
          void fetchGovtExamPlanFromCloud(firebaseUser.uid)
            .then((cloudPlan) => {
              if (cloudPlan) {
                govtPlanDirtyRef.current = false;
                setGovtExamPlan(cloudPlan);
              }
            })
            .catch(() => {});
        } catch (err) {
          console.error('Failed loading profile:', err);
        }
      } else {
        setHistoryItems([]);
      }
    });
    return unsub;
  }, [loadHistory]);

  // Speak helper connected to the 8-state controller with strict single-speaker priority
  const speakUtterance = useCallback(
    async (
      text: string,
      lang: TeachingLanguage,
      stateDuringSpeech: ProfessorAnimationState,
      emotionDuringSpeech: RobotEmotion,
      priority: 'welcome' | 'normal' | 'urgent' = 'normal',
      force = false
    ) => {
      // Priority #1: Never speak via TTS / browser synthesis while Gemini Live Face-to-Face audio is active
      if (isLiveRef.current) {
        return { provider: 'muted' as ActiveTtsProviderName, fallbackReason: 'live-call-active' };
      }

      setLastSpokenText(text);
      setSubtitleText(text);
      setRobotState(stateDuringSpeech);
      setRobotEmotion(emotionDuringSpeech);

      const result = await teacherVoiceEngine.speak(
        text,
        lang,
        voiceMutedRef.current,
        {
          onStart: (provider) => {
            if (isLiveRef.current) {
              teacherVoiceEngine.stop();
              return;
            }
            setActiveTtsProvider(provider);
            setAutoplayNeedsTap(false);
            setIntroHasStartedSpeaking(true);
            setIsSpeaking(true);
          },
          onAmplitude: (amp) => {
            audioAmplitudeRef.current = amp;
          },
          onEnd: () => {
            audioAmplitudeRef.current = 0;
            setIsSpeaking(false);
          },
          onAutoplayBlocked: () => {
            if (priority === 'welcome' && !hasStartedCustomTopicRef.current) {
              setAutoplayNeedsTap(true);
            }
            setIsSpeaking(false);
          },
          onFallbackNotice: (reason) => {
            setBannerNotice(
              reason ||
                'Using browser speech synthesis fallback. Select a billing-enabled API key in Settings > Secrets for higher Gemini TTS quota.'
            );
          },
        },
        { priority, force }
      );
      return result;
    },
    []
  );

  // Automatic classroom opening welcome sequence (lowest priority — never interrupts syllabus, homework, or live call!)
  const playOpeningWelcome = useCallback(
    async (overrideLanguage?: TeachingLanguage, isManualTap = false) => {
      if (
        !isManualTap &&
        (isLiveRef.current ||
          introPlayedAudiblyRef.current ||
          hasStartedCustomTopicRef.current ||
          activeHomeworkSeqRef.current ||
          teacherVoiceEngine.isSpeaking())
      ) {
        return;
      }
      if (isLiveRef.current) return;
      const targetLang = overrideLanguage || language;
      const knownName = studentRegistration?.studentName || (displayName !== 'Student' ? displayName : undefined);
      const greeting = getOpeningGreeting(targetLang, knownName);
      const copyLabels = getBilingualLabels(targetLang);
      const token = ++sequenceTokenRef.current;
      window.clearTimeout(autoTalkTimerRef.current);
      setActiveActionLabel(copyLabels.welcomingStatus);
      sceneHandleRef.current?.setLanguageWelcome(targetLang);
      await teacherVoiceEngine.unlockAudio();
      // Re-check after async unlock so welcome NEVER cuts into syllabus/homework/live audio that started meanwhile!
      if (
        token !== sequenceTokenRef.current ||
        isLiveRef.current ||
        (!isManualTap &&
          (introPlayedAudiblyRef.current ||
            hasStartedCustomTopicRef.current ||
            activeHomeworkSeqRef.current ||
            teacherVoiceEngine.getActivePriority() > 1))
      ) {
        return;
      }
      const res = await speakUtterance(
        greeting,
        targetLang,
        'WELCOME',
        'friendly',
        'welcome',
        isManualTap
      );
      if (res.fallbackReason === 'preempted-by-higher-priority' || res.fallbackReason === 'live-call-active') {
        return;
      }
      if (token === sequenceTokenRef.current) {
        if (res.autoplayBlocked) {
          setAutoplayNeedsTap(true);
          setActiveActionLabel(copyLabels.readyStatus);
          window.setTimeout(() => {
            if (token === sequenceTokenRef.current) {
              setRobotState('IDLE');
            }
          }, 2200);
        } else {
          introPlayedAudiblyRef.current = true;
          setAutoplayNeedsTap(false);
          if (!hasStartedCustomTopicRef.current) {
            setShowCameraGuideCue(true);
          }
          setRobotState('IDLE');
          setActiveActionLabel(copyLabels.readyStatus);
        }
      }
    },
    [displayName, language, speakUtterance, studentRegistration?.studentName]
  );

  playOpeningWelcomeRef.current = playOpeningWelcome;

  const handleSaveStudentRegistration = useCallback(
    async (input: StudentRegistrationFormInput): Promise<StudentRegistration> => {
      const registrationDate = studentRegistration?.registrationDate || getTodayIsoDate();
      const fallbackLocal: StudentRegistration = {
        id: studentRegistration?.id || `local_${Date.now()}`,
        studentIdCode: studentRegistration?.studentIdCode || generateStudentIdCode(registrationDate),
        userId: user?.uid || 'local_student',
        ...input,
        registrationDate,
        createdAtMs: studentRegistration?.createdAtMs || Date.now(),
        updatedAtMs: Date.now(),
        syncedToCloud: false,
      };

      let savedRecord = fallbackLocal;
      if (user) {
        savedRecord = await saveStudentRegistrationToCloud(user.uid, input, studentRegistration);
        void updateStudentPreferences(user.uid, {
          displayName: savedRecord.studentName.slice(0, 60),
          gradeLevel: savedRecord.className,
          preferredLanguage: language,
        }).catch(() => {});
      }

      setStudentRegistration(savedRecord);
      setDisplayName(savedRecord.studentName);
      setGradeLevel(savedRecord.className);
      setAutonomousSession((prev) => ({ ...prev, gradeLevel: savedRecord.className }));
      const nextGreeting = getOpeningGreeting(language, savedRecord.studentName);
      setSubtitleText(nextGreeting);
      setLastSpokenText(nextGreeting);
      try {
        localStorage.setItem('gurugyan_student_id_v1', JSON.stringify(savedRecord));
      } catch {
        // ignore storage errors
      }
      return savedRecord;
    },
    [language, studentRegistration, user]
  );

  // Trigger Professor Nova's opening intro immediately on startup without being cancelled by auth/profile state updates
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (welcomeTriggeredRef.current || hasStartedCustomTopicRef.current || introPlayedAudiblyRef.current) {
        return;
      }
      welcomeTriggeredRef.current = true;
      void playOpeningWelcomeRef.current();
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  // Unlock audio synchronously on the very first tap on blank classroom area so intro starts without colliding with buttons/syllabus
  useEffect(() => {
    if (!autoplayNeedsTap && introPlayedAudiblyRef.current) return;
    let firedIntro = false;
    const handleFirstGesture = (ev: Event) => {
      if (
        firedIntro ||
        introPlayedAudiblyRef.current ||
        hasStartedCustomTopicRef.current ||
        activeHomeworkSeqRef.current ||
        isLiveRef.current ||
        teacherVoiceEngine.isSpeaking() ||
        voiceMutedRef.current
      ) {
        if (
          introPlayedAudiblyRef.current ||
          hasStartedCustomTopicRef.current ||
          activeHomeworkSeqRef.current ||
          isLiveRef.current
        ) {
          setAutoplayNeedsTap(false);
        }
        return;
      }
      // If welcome hasn't even fired yet, just unlock audio early so the startup timer plays immediately
      if (!welcomeTriggeredRef.current) {
        teacherVoiceEngine.unlockAudioSync();
        return;
      }
      if (!autoplayNeedsTap) return;
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        target.closest(
          'button, a, [role="button"], [role="dialog"], [aria-modal="true"], aside, input, textarea, select, [data-skip-intro-gesture="true"]'
        )
      ) {
        return;
      }
      firedIntro = true;
      teacherVoiceEngine.unlockAudioSync();
      setAutoplayNeedsTap(false);
      void playOpeningWelcomeRef.current();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { capture: true });
    window.addEventListener('click', handleFirstGesture, { capture: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, { capture: true });
      window.removeEventListener('click', handleFirstGesture, { capture: true });
      window.removeEventListener('keydown', handleFirstGesture, { capture: true });
    };
  }, [autoplayNeedsTap]);

  const handleLanguageSwitch = useCallback(
    (nextLang: TeachingLanguage) => {
      setLanguage(nextLang);
      if (user) {
        void updateStudentPreferences(user.uid, {
          displayName,
          gradeLevel,
          preferredLanguage: nextLang,
        });
      }
      if (!hasStartedCustomTopicRef.current) {
        const greeting = getOpeningGreeting(nextLang);
        setSubtitleText(greeting);
        setLastSpokenText(greeting);
        setFollowUps(getStarterSuggestions(nextLang));
        setActiveActionLabel(getBilingualLabels(nextLang).readyStatus);
        sceneHandleRef.current?.setLanguageWelcome(nextLang);
        setConversationTurns([
          {
            id: `welcome-${Date.now()}`,
            role: 'teacher',
            text: greeting,
            timestamp: Date.now(),
          },
        ]);
      }
    },
    [displayName, gradeLevel, user]
  );

  // Phase 3 Synchronized AI Teaching Action Sequencer (drives all 8 robot states + all 14 Smart Whiteboard commands progressively)
  const runActionSequence = useCallback(
    async (actions: TeachingAction[], lang: TeachingLanguage) => {
      const token = ++sequenceTokenRef.current;
      teacherVoiceEngine.stop();
      setBannerNotice(null);

      for (const action of actions) {
        if (token !== sequenceTokenRef.current) return;

        const emotion = action.robotEmotion || 'explaining';
        setRobotEmotion(emotion);
        if (action.stage) {
          setWorkflowStageLabel(`Stage: ${action.stage}`);
        }

        if (action.type === 'SPEAK' && action.speech) {
          const speakState: ProfessorAnimationState =
            action.robotGesture === 'wave'
              ? 'WELCOME'
              : action.robotGesture === 'celebrate' || emotion === 'celebrating'
              ? 'CELEBRATING'
              : action.robotGesture === 'write_board'
              ? 'WRITING'
              : action.robotGesture === 'point_board'
              ? 'EXPLAINING'
              : 'SPEAKING';
          setActiveActionLabel(
            speakState === 'CELEBRATING'
              ? 'Celebrating'
              : speakState === 'WELCOME'
              ? 'Welcoming'
              : 'Speaking (Step 4: Explain)'
          );
          await speakUtterance(action.speech, lang, speakState, emotion);
        } else if (
          action.type === 'WRITE' ||
          action.type === 'WRITE_TEXT' ||
          action.type === 'WRITE_FORMULA' ||
          action.type === 'SHOW_STEP' ||
          action.type === 'INSERT_LABEL'
        ) {
          setActiveActionLabel(
            action.type === 'WRITE_FORMULA'
              ? 'Writing formula (Step 5: Write)'
              : action.type === 'SHOW_STEP'
              ? `Writing Step ${action.stepNumber || ''}`
              : 'Writing on whiteboard'
          );
          setRobotState('WRITING');
          sceneHandleRef.current?.applyWhiteboardAction(action);
          await new Promise((r) => window.setTimeout(r, 1150));
        } else if (action.type === 'CLEAR_BOARD' || action.type === 'ERASE') {
          setActiveActionLabel(
            action.type === 'CLEAR_BOARD' ? 'Clearing whiteboard' : 'Erasing board section'
          );
          setRobotState('WRITING');
          sceneHandleRef.current?.applyWhiteboardAction(action);
          await new Promise((r) => window.setTimeout(r, 650));
        } else if (
          action.type === 'DRAW' ||
          action.type === 'DRAW_DIAGRAM' ||
          action.type === 'DRAW_TRIANGLE' ||
          action.type === 'DRAW_GRAPH' ||
          action.type === 'DRAW_LINE' ||
          action.type === 'DRAW_SHAPE' ||
          action.type === 'SHOW_IMAGE'
        ) {
          setActiveActionLabel('Drawing diagram (Step 6: Visualize)');
          setRobotState('EXPLAINING');
          sceneHandleRef.current?.applyWhiteboardAction(action);
          await new Promise((r) => window.setTimeout(r, 1350));
        } else if (action.type === 'HIGHLIGHT') {
          setActiveActionLabel('Pointing & highlighting');
          setRobotState('EXPLAINING');
          sceneHandleRef.current?.applyWhiteboardAction(action);
          await new Promise((r) => window.setTimeout(r, 950));
        } else if (action.type === 'ANIMATE' || action.type === 'ANIMATE_OBJECT') {
          setActiveActionLabel('Animating visual proof');
          setRobotState('EXPLAINING');
          sceneHandleRef.current?.applyWhiteboardAction(action);
          await new Promise((r) => window.setTimeout(r, 1200));
        } else if (action.type === 'ASK_QUESTION') {
          setActiveActionLabel('Asking question (Step 7: Interact)');
          setRobotState('LISTENING');
          setRobotEmotion('curious');
          sceneHandleRef.current?.applyWhiteboardAction(action);
          if (action.question) {
            setSubtitleText(action.question);
          }
          await new Promise((r) => window.setTimeout(r, 750));
        } else if (action.type === 'WAIT_FOR_ANSWER') {
          setActiveActionLabel(
            lang === 'Hindi' ? 'आपके उत्तर की प्रतीक्षा' : 'Listening for your answer'
          );
          setRobotEmotion('curious');
          setRobotState('LISTENING');
          if (action.text) setSubtitleText(action.text);
          if (autoTalkEnabledRef.current && !voiceMutedRef.current && !activeDrawerRef.current) {
            window.clearTimeout(autoTalkTimerRef.current);
            autoTalkTimerRef.current = window.setTimeout(() => {
              if (token === sequenceTokenRef.current && autoTalkEnabledRef.current) {
                void startRecordingRef.current();
              }
            }, 550);
          }
          return;
        } else if (action.type === 'EXPLAIN_NEXT_STEP') {
          setActiveActionLabel('Summarizing next step (Step 10)');
          setRobotState(
            mapGestureToAnimationState(action.robotGesture || 'explain', false, emotion)
          );
          sceneHandleRef.current?.applyWhiteboardAction(action);
          if (action.text) setSubtitleText(action.text);
          await new Promise((r) => window.setTimeout(r, 750));
        }
      }

      if (token === sequenceTokenRef.current) {
        setRobotState('IDLE');
        setRobotEmotion('friendly');
        setActiveActionLabel(getBilingualLabels(lang).readyStatus);
        if (autoTalkEnabledRef.current && !voiceMutedRef.current && !activeDrawerRef.current) {
          window.clearTimeout(autoTalkTimerRef.current);
          autoTalkTimerRef.current = window.setTimeout(() => {
            if (token === sequenceTokenRef.current && autoTalkEnabledRef.current) {
              void startRecordingRef.current();
            }
          }, 600);
        }
      }
    },
    [speakUtterance]
  );

  // Update Session Memory whenever Professor Nova completes a teaching analysis
  const updateSessionMemoryFromResponse = useCallback(
    (question: string, data: TeacherLessonResponse) => {
      if (data.analysis) {
        setLatestAnalysis(data.analysis);
      }
      setSessionMemory((prev) => {
        const evalInfo = data.analysis?.studentEvaluation;
        const nextAnswers = evalInfo?.wasAnswerAttempt
          ? [
              ...prev.studentAnswers.slice(-9),
              {
                question: prev.currentTopic,
                answer: question,
                correct: Boolean(evalInfo.isCorrect),
              },
            ]
          : prev.studentAnswers;

        const nextMistakes =
          evalInfo?.misunderstandingDetected &&
          !prev.mistakesMade.includes(evalInfo.misunderstandingDetected)
            ? [...prev.mistakesMade.slice(-7), evalInfo.misunderstandingDetected]
            : prev.mistakesMade;

        const nextUnderstood =
          evalInfo?.isCorrect && data.topic && !prev.conceptsUnderstood.includes(data.topic)
            ? [...prev.conceptsUnderstood.slice(-9), data.topic]
            : !evalInfo?.wasAnswerAttempt &&
              data.topic &&
              !prev.conceptsUnderstood.includes(data.topic)
            ? [...prev.conceptsUnderstood.slice(-9), data.topic]
            : prev.conceptsUnderstood;

        return {
          currentTopic: data.topic || prev.currentTopic,
          subject: data.analysis?.subject || prev.subject,
          teachingMode: data.teachingMode || prev.teachingMode,
          currentStepNumber: data.analysis?.currentStepNumber || prev.currentStepNumber,
          lessonPlanSteps:
            data.analysis?.lessonPlanSteps && data.analysis.lessonPlanSteps.length > 0
              ? data.analysis.lessonPlanSteps
              : prev.lessonPlanSteps,
          previousExplanations: [...prev.previousExplanations.slice(-7), data.summary],
          studentAnswers: nextAnswers,
          mistakesMade: nextMistakes,
          conceptsUnderstood: nextUnderstood,
        };
      });
    },
    []
  );

  // WebSocket shared classroom synchronization (Phase 1 preserved)
  const {
    status: socketStatus,
    roomState,
    toggleHand,
    callNextStudent,
    releaseFloor,
    submitQuizVote,
    revealQuiz,
    broadcastLessonActions,
  } = useClassroomSocket({
    roomId,
    roomTitle,
    clientId,
    uid: user?.uid || 'guest',
    displayName,
    gradeLevel,
    language,
    onRemoteActions: (payload) => {
      if (payload.originClientId && payload.originClientId === clientId) return;
      void runActionSequence(payload.actions, payload.language);
    },
    onTeacherAcknowledge: (payload) => {
      if (payload.speech) {
        void runActionSequence(
          [
            {
              type: 'SPEAK',
              speech: payload.speech,
              robotEmotion: 'friendly',
              robotGesture: 'listen',
            },
          ],
          payload.language
        );
      }
    },
  });

  // Submit question or student answer via SSE Streaming endpoint (/api/teacher/stream) with fallback to /api/teacher/respond
  const askProfessorNova = useCallback(
    async (rawQuestion: string, fromVoice = false) => {
      const cleanQ = rawQuestion.trim();
      if (!cleanQ || isThinking) return;
      setHomeViewMode('classroom');

      // If Professor Nova just paused after a homework question to check understanding, handle quick natural replies directly!
      const hwSeqNow = activeHomeworkSeqRef.current;
      if (hwSeqNow?.waitingForUnderstanding) {
        const lower = cleanQ.toLowerCase();
        const wordCount = cleanQ.split(/\s+/).length;
        const confirmsUnderstood =
          wordCount <= 8 &&
          /(\bsamajh\s*(aa|a)\s*gay|\bsamajh\s*gaya|\bsamajh\s*gayi|\bunderstood\b|\bgot it\b|\bclear hai\b|\ball clear\b|\baage\s*badh|\baage\s*chalo|\bnext\b|\bhaan\b|\bha ji\b|\byes\b|\bokay\b|\bok\b|समझ\s*आ\s*गया|समझ\s*आ\s*गई|आगे\s*बढ़|अगला|हाँ|ਹਾਂ|ਸਮਝ\s*ਆ\s*ਗਿਆ|ਅੱਗੇ\s*ਵਧ)/i.test(
            lower
          ) &&
          !/(nahi|nahin|not|no|नहीं|ਨਹੀਂ)/i.test(lower);
        const saysNotUnderstood =
          wordCount <= 10 &&
          /(\bsamajh\s*nahi|\bnahi\s*samajh|\bnot\s*clear|\bdidn'?t\s*understand|\bdid\s*not\s*understand|\brepeat\b|\bdobara\b|\bdubara\b|\bphir\s*se\b|\bfir\s*se\b|\bexplain\s*again\b|समझ\s*नहीं|दोबारा|फिर\s*से|ਸਮਝ\s*ਨਹੀਂ|ਦੁਬਾਰਾ)/i.test(
            lower
          );
        if (confirmsUnderstood) {
          setQuestionInput('');
          confirmSeqUnderstoodRef.current();
          return;
        }
        if (saysNotUnderstood) {
          setQuestionInput('');
          repeatSeqItemRef.current();
          return;
        }
      }

      // Immediately stop any active teacher speech and pause sequential homework if student asks a specific doubt
      sequenceTokenRef.current++;
      seqRunTokenRef.current++;
      window.clearInterval(seqCountdownTimerRef.current);
      setSeqCountdownSec(null);
      setActiveHomeworkSeq((prev) =>
        prev ? { ...prev, paused: true, isTeachingItem: false, waitingForUnderstanding: false } : null
      );
      window.clearTimeout(autoTalkTimerRef.current);
      teacherVoiceEngine.stop();
      setIsSpeaking(false);

      await teacherVoiceEngine.unlockAudio();
      introPlayedAudiblyRef.current = true;
      hasStartedCustomTopicRef.current = true;
      setAutoplayNeedsTap(false);
      setIntroHasStartedSpeaking(true);
      setQuestionInput('');
      setBannerNotice(null);
      if (fromVoice) setLastRecognizedQuestion(cleanQ);
      setIsThinking(true);
      setActiveActionLabel(
        language === 'Hindi' ? 'सवाल समझ रहे हैं...' : 'Understanding your response...'
      );
      setWorkflowStageLabel('UNDERSTAND → ANALYZE');
      setRobotEmotion('thinking');
      setRobotState('THINKING');
      setSubtitleText(`${displayName}: "${cleanQ}"`);
      setConversationTurns((prev) => [
        ...prev.slice(-29),
        {
          id: `stu_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          role: 'student',
          text: cleanQ,
          subject: sessionMemory.subject || autonomousSessionRef.current.subject || undefined,
          timestamp: Date.now(),
        },
      ]);

      const requestPayload = {
        question: cleanQ,
        studentName: displayName,
        studentUid: user?.uid || 'guest',
        clientId,
        gradeLevel,
        language,
        teachingMode,
        roomId,
        currentTopic:
          sessionMemory.currentTopic ||
          autonomousSessionRef.current.topic ||
          roomState?.activeTopic ||
          '',
        syllabusContext: activeSyllabusContext,
        sessionMemory,
        autonomousSession: autonomousSessionRef.current,
      };

      const applyCompletedResponse = async (finalResponse: TeacherLessonResponse) => {
        const speakLang = finalResponse.detectedLanguage || language;
        if (finalResponse.detectedLanguage && finalResponse.detectedLanguage !== language) {
          setLanguage(finalResponse.detectedLanguage);
        }

        const spokenSummary =
          finalResponse.actions
            .filter((a) => a.speech)
            .map((a) => a.speech)
            .join(' ') || finalResponse.summary;

        setConversationTurns((prev) => [
          ...prev.slice(-29),
          {
            id: `tch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            role: 'teacher',
            text: spokenSummary,
            subject: finalResponse.analysis?.subject,
            topic: finalResponse.topic,
            timestamp: Date.now(),
          },
        ]);

        if (finalResponse.followUpSuggestions?.length) {
          setFollowUps(finalResponse.followUpSuggestions);
        }

        if (finalResponse.conversationPhase === 'ask_topic') {
          const subjectPreset = CLASSROOM_SUBJECT_CHOICES.find(
            (s) => s.id.toLowerCase() === (finalResponse.analysis?.subject || '').toLowerCase()
          );
          const fallbackTopics = subjectPreset
            ? speakLang === 'Hindi'
              ? subjectPreset.hindiStarterTopics
              : subjectPreset.starterTopics
            : [];
          setSuggestedTopics(
            finalResponse.suggestedTopics && finalResponse.suggestedTopics.length > 0
              ? finalResponse.suggestedTopics
              : fallbackTopics
          );
        } else {
          setSuggestedTopics([]);
        }

        // Update Phase 5 Persistent Autonomous Session State
        const autoUpd = finalResponse.autonomousUpdate;
        if (autoUpd) {
          setAutonomousSession((prev) => {
            if (autoUpd.intent === 'start_session') {
              return {
                sessionId: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                state: autoUpd.nextState,
                mode: autoUpd.mode,
                subject: autoUpd.subject || finalResponse.analysis?.subject || 'General Knowledge',
                topic: autoUpd.topic || finalResponse.topic,
                gradeLevel,
                difficulty: autoUpd.difficulty || prev.difficulty || 'medium',
                currentQuestionNumber: autoUpd.currentQuestionNumber || 1,
                totalQuestions: autoUpd.totalQuestions || 10,
                correctAnswers: 0,
                incorrectAnswers: 0,
                score: 0,
                maxScore: autoUpd.totalQuestions || 10,
                currentQuestion: autoUpd.nextQuestion || null,
                previousQuestions: autoUpd.nextQuestion?.text ? [autoUpd.nextQuestion.text] : [],
                previousExplanations: [],
                updatedAt: Date.now(),
              };
            }

            if (autoUpd.preserveCurrentQuestion) {
              // Interruption / Doubt / Hint / Language Switch: preserve exact question, number & score!
              return {
                ...prev,
                state: autoUpd.nextState || 'WAITING_FOR_STUDENT',
                difficulty: autoUpd.difficulty || prev.difficulty,
                previousExplanations: autoUpd.explanationGiven
                  ? [...prev.previousExplanations.slice(-9), autoUpd.explanationGiven]
                  : prev.previousExplanations,
                updatedAt: Date.now(),
              };
            }

            if (autoUpd.wasAnswerAttempt) {
              const isCorrect = Boolean(autoUpd.isCorrect);
              const nextCorrect = prev.correctAnswers + (isCorrect ? 1 : 0);
              const nextIncorrect = prev.incorrectAnswers + (isCorrect ? 0 : 1);
              const nextScore = prev.score + (typeof autoUpd.marksAwarded === 'number' ? autoUpd.marksAwarded : isCorrect ? 1 : 0);
              const nextPrevQuestions =
                autoUpd.nextQuestion?.text &&
                !prev.previousQuestions.includes(autoUpd.nextQuestion.text)
                  ? [...prev.previousQuestions.slice(-14), autoUpd.nextQuestion.text]
                  : prev.previousQuestions;

              if (isCorrect) {
                playQuizSoundEffect('correct', nextCorrect);
              }
              if (autoUpd.sessionComplete && nextCorrect >= Math.ceil((prev.totalQuestions || 5) * 0.6)) {
                playQuizSoundEffect('perfect_finish', nextCorrect);
              }

              return {
                ...prev,
                state: autoUpd.nextState,
                mode: autoUpd.mode || prev.mode,
                subject: autoUpd.subject || prev.subject,
                topic: autoUpd.topic || prev.topic,
                difficulty: autoUpd.difficulty || prev.difficulty,
                currentQuestionNumber: autoUpd.currentQuestionNumber,
                totalQuestions: autoUpd.totalQuestions || prev.totalQuestions,
                correctAnswers: nextCorrect,
                incorrectAnswers: nextIncorrect,
                score: nextScore,
                maxScore: autoUpd.totalQuestions || prev.totalQuestions,
                currentQuestion: autoUpd.sessionComplete ? null : autoUpd.nextQuestion || null,
                previousQuestions: nextPrevQuestions,
                previousExplanations: autoUpd.explanationGiven
                  ? [...prev.previousExplanations.slice(-9), autoUpd.explanationGiven]
                  : prev.previousExplanations,
                lastEvaluation: {
                  studentAnswer: cleanQ,
                  isCorrect,
                  explanation: autoUpd.explanationGiven || finalResponse.summary,
                },
                updatedAt: Date.now(),
              };
            }

            // Standard subject teaching / subject selection update
            return {
              ...prev,
              state: autoUpd.nextState,
              mode: autoUpd.mode,
              subject: autoUpd.subject || finalResponse.analysis?.subject || prev.subject,
              topic: autoUpd.topic || finalResponse.topic,
              gradeLevel,
              currentQuestionNumber: autoUpd.currentQuestionNumber || 0,
              totalQuestions: autoUpd.totalQuestions || 0,
              currentQuestion: autoUpd.nextQuestion || null,
              updatedAt: Date.now(),
            };
          });
        }

        updateSessionMemoryFromResponse(cleanQ, finalResponse);
        setIsThinking(false);

        if (
          finalResponse.autonomousUpdate?.wasAnswerAttempt ||
          finalResponse.analysis?.studentEvaluation?.wasAnswerAttempt
        ) {
          const isRight = Boolean(
            finalResponse.autonomousUpdate?.isCorrect ??
              finalResponse.analysis?.studentEvaluation?.isCorrect
          );
          if (isRight) {
            setRobotState('CELEBRATING');
            setRobotEmotion('celebrating');
          } else {
            setRobotEmotion('encouraging');
          }
        }

        setStats((prev) => ({ ...prev, questionsAsked: prev.questionsAsked + 1 }));
        void runActionSequence(finalResponse.actions, speakLang);

        if (user) {
          try {
            const saved = await saveLearningHistoryEntry({
              userId: user.uid,
              roomId,
              topic: finalResponse.topic,
              gradeLevel,
              language: speakLang,
              question: cleanQ,
              teacherSummary: finalResponse.summary,
            });
            setHistoryItems((prev) => [saved, ...prev.slice(0, 24)]);
            await incrementStudentCounter(user.uid, 'questionsAsked');
          } catch (fsErr) {
            console.error('Learning history save error:', fsErr);
          }
        }
      };

      const streamController = new AbortController();
      const streamTimeout = window.setTimeout(() => streamController.abort(), 38000);
      try {
        const res = await fetch('/api/teacher/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: streamController.signal,
          body: JSON.stringify(requestPayload),
        });

        if (!res.ok || !res.body) {
          window.clearTimeout(streamTimeout);
          const fallbackController = new AbortController();
          const fallbackTimeout = window.setTimeout(() => fallbackController.abort(), 30000);
          try {
            const fallbackRes = await fetch('/api/teacher/respond', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: fallbackController.signal,
              body: JSON.stringify(requestPayload),
            });
            if (!fallbackRes.ok) {
              const errJson = await fallbackRes.json().catch(() => ({}));
              throw new Error(errJson.error || `Teacher server error (${fallbackRes.status})`);
            }
            const data = (await fallbackRes.json()) as TeacherLessonResponse;
            await applyCompletedResponse(data);
            return;
          } finally {
            window.clearTimeout(fallbackTimeout);
          }
        }

        // Parse Server-Sent Events stream progressively with per-chunk idle timeout so mobile drops never freeze UI
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let completedData: TeacherLessonResponse | null = null;
        let streamedPhase: TeacherLessonResponse['conversationPhase'];
        let streamedLang: TeachingLanguage | undefined;
        let streamedSuggested: string[] = [];
        let streamedAutonomousUpdate: AutonomousTurnUpdate | undefined;
        const streamedActions: TeachingAction[] = [];

        while (true) {
          let readTimer = 0;
          const { value, done } = await Promise.race([
            reader.read(),
            new Promise<never>((_, reject) => {
              readTimer = window.setTimeout(() => {
                streamController.abort();
                reject(new Error('Response connection stalled — please try again.'));
              }, 22000);
            }),
          ]).finally(() => window.clearTimeout(readTimer));
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            const lines = block.split('\n');
            let eventType = 'message';
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataStr += line.slice(5).trim();
              }
            }
            if (!dataStr) continue;
            const parsed = JSON.parse(dataStr);

            if (eventType === 'workflow') {
              setActiveActionLabel(parsed.label || 'Analyzing...');
              setWorkflowStageLabel(parsed.stage || 'ANALYZE');
            } else if (eventType === 'analysis') {
              if (parsed.analysis) {
                setLatestAnalysis(parsed.analysis as TeachingAnalysisMetadata);
                setWorkflowStageLabel(`PLAN: ${parsed.analysis.subject} · ${parsed.topic}`);
              }
              if (parsed.conversationPhase) streamedPhase = parsed.conversationPhase;
              if (parsed.detectedLanguage) streamedLang = parsed.detectedLanguage;
              if (Array.isArray(parsed.suggestedTopics)) streamedSuggested = parsed.suggestedTopics;
              if (parsed.autonomousUpdate) {
                streamedAutonomousUpdate = parsed.autonomousUpdate as AutonomousTurnUpdate;
              }
              if (Array.isArray(parsed.followUpSuggestions) && parsed.followUpSuggestions.length > 0) {
                setFollowUps(parsed.followUpSuggestions);
              }
            } else if (eventType === 'action' && parsed.action) {
              streamedActions.push(parsed.action as TeachingAction);
            } else if (eventType === 'complete') {
              completedData = parsed as TeacherLessonResponse;
            } else if (eventType === 'error') {
              throw new Error(parsed.error || 'Streaming teaching error.');
            }
          }
        }

        const finalResponse: TeacherLessonResponse = completedData || {
          topic: latestAnalysis?.topic || sessionMemory.currentTopic || 'Interactive Lesson',
          summary: 'Explained step by step on the smart blackboard.',
          teachingMode,
          conversationPhase: streamedPhase,
          detectedLanguage: streamedLang,
          suggestedTopics: streamedSuggested,
          analysis: latestAnalysis || undefined,
          autonomousUpdate: streamedAutonomousUpdate,
          actions: streamedActions,
        };

        await applyCompletedResponse(finalResponse);
      } catch (err) {
        setIsThinking(false);
        setRobotEmotion('friendly');
        setRobotState('IDLE');
        setActiveActionLabel('Ready');
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const msg = isAbort
          ? language === 'Hindi'
            ? 'नेटवर्क धीमा होने से जवाब रुक गया था — कृपया दोबारा पूछें।'
            : 'Reply timed out due to slow network — please ask again.'
          : err instanceof Error
          ? err.message
          : 'Unable to reach Professor Nova.';
        setBannerNotice(msg);
      } finally {
        window.clearTimeout(streamTimeout);
      }
    },
    [
      activeSyllabusContext,
      clientId,
      displayName,
      gradeLevel,
      isThinking,
      language,
      latestAnalysis,
      roomId,
      roomState?.activeTopic,
      runActionSequence,
      sessionMemory,
      teachingMode,
      updateSessionMemoryFromResponse,
      user,
    ]
  );

  // Phase 4 Natural Subject Selection Handler (updates 3D classroom subject theme & starts subject-specific dialogue)
  const handleSelectSubject = useCallback(
    (subject: AcademicSubject) => {
      setActiveLesson(null);
      setSessionMemory((prev) => ({
        ...prev,
        subject,
        currentTopic: '',
        lessonPlanSteps: [],
        currentStepNumber: 1,
      }));
      const preset = CLASSROOM_SUBJECT_CHOICES.find((s) => s.id === subject);
      if (preset) {
        setSuggestedTopics(
          language === 'Hindi' ? preset.hindiStarterTopics : preset.starterTopics
        );
      }
      const prompt =
        subject === 'History'
          ? language === 'Hindi'
            ? 'मैं इतिहास (History) पढ़ना चाहता हूँ — कृपया एक प्रमुख ऐतिहासिक कालक्रम (timeline) के साथ शुरुआत करें।'
            : 'I would like to study History today. Please begin with a clear historical explanation and timeline on the blackboard.'
          : language === 'Hindi'
          ? `मैं आज ${preset?.hindiLabel || subject} पढ़ना चाहता हूँ।`
          : `I would like to study ${subject} today.`;
      void askProfessorNova(prompt, false);
    },
    [askProfessorNova, language]
  );

  // Phase 3 Multimodal Homework Solver handler
  const handleSolveHomework = useCallback(
    async (payload: {
      questionText?: string;
      attachment?: HomeworkAttachment;
      followUpStepQuestion?: string;
    }) => {
      await teacherVoiceEngine.unlockAudio();
      setHomeworkLoading(true);
      setBannerNotice(null);
      setTeachingMode('HOMEWORK');
      setRobotState('THINKING');
      setRobotEmotion('thinking');
      setActiveActionLabel('Inspecting homework assignment...');

      try {
        const res = await fetch('/api/teacher/homework', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            studentName: displayName,
            gradeLevel,
            language,
            roomId,
            clientId,
          }),
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Homework solver error (${res.status})`);
        }

        const solution = (await res.json()) as HomeworkSolveResponse;
        setHomeworkResult(solution);
        setHomeworkLoading(false);

        setSessionMemory((prev) => ({
          ...prev,
          currentTopic: `Homework: ${solution.coreConcept}`,
          subject: solution.detectedSubject,
          teachingMode: 'HOMEWORK',
          lessonPlanSteps: solution.steps.map((s) => `Step ${s.stepNumber}: ${s.title}`),
          currentStepNumber: 1,
        }));

        if (solution.actions && solution.actions.length > 0) {
          void runActionSequence(solution.actions, language);
        }

        // Also save into dedicated Homework History so student can view steps & replay anytime
        const quickHwId = `hw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const quickHwRecord: HomeworkHistoryRecord = {
          id: quickHwId,
          userId: user?.uid || 'guest',
          title: `${solution.detectedSubject} · ${solution.coreConcept}`.slice(0, 118),
          subject: solution.detectedSubject || 'General Studies',
          gradeLevel: solution.detectedGradeLevel || gradeLevel,
          language,
          uploadKind: 'homework',
          completionSource: payload.attachment ? 'student_completed' : 'tutor_guided',
          status: 'completed',
          totalItems: Math.max(1, solution.steps.length || 1),
          completedItems: Math.max(1, solution.steps.length || 1),
          items:
            solution.steps.length > 0
              ? solution.steps.map((st, idx) => ({
                  index: idx + 1,
                  questionOrTopic:
                    idx === 0
                      ? `${solution.extractedQuestion.slice(0, 120)} — ${st.title}`
                      : st.title,
                  needsBoard: true,
                  checkVerdict: 'guided' as const,
                  spokenExplanation: st.explanation,
                  boardNotes: [
                    ...(st.formulaOrKeyRule ? [st.formulaOrKeyRule] : []),
                    st.explanation.slice(0, 120),
                  ],
                  boardActions: idx === 0 ? solution.actions.slice(0, 8) : [],
                  completed: true,
                }))
              : [
                  {
                    index: 1,
                    questionOrTopic: solution.extractedQuestion,
                    needsBoard: true,
                    checkVerdict: 'guided' as const,
                    spokenExplanation: solution.finalSummary,
                    boardNotes: [solution.coreConcept],
                    boardActions: solution.actions.slice(0, 8),
                    completed: true,
                  },
                ],
          teacherSummary: solution.finalSummary,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };
        setHomeworkHistory((prev) => [quickHwRecord, ...prev.filter((r) => r.id !== quickHwId).slice(0, 29)]);
        if (user) {
          void saveHomeworkHistoryToCloud(user.uid, quickHwRecord, true).catch(() => {});
        }

        if (user) {
          try {
            const saved = await saveLearningHistoryEntry({
              userId: user.uid,
              roomId,
              topic: `Homework · ${solution.detectedSubject}: ${solution.coreConcept}`,
              gradeLevel,
              language,
              question:
                payload.followUpStepQuestion ||
                payload.questionText ||
                solution.extractedQuestion,
              teacherSummary: solution.finalSummary,
            });
            setHistoryItems((prev) => [saved, ...prev.slice(0, 24)]);
            await incrementStudentCounter(user.uid, 'questionsAsked');
            setStats((prev) => ({ ...prev, questionsAsked: prev.questionsAsked + 1 }));
          } catch (fsErr) {
            console.error('Homework history save error:', fsErr);
          }
        }
      } catch (err) {
        setHomeworkLoading(false);
        setRobotState('IDLE');
        setRobotEmotion('friendly');
        setActiveActionLabel('Ready');
        setBannerNotice(
          err instanceof Error ? err.message : 'Could not analyze homework assignment.'
        );
      }
    },
    [clientId, displayName, gradeLevel, language, roomId, runActionSequence, user]
  );

  // ============================================================================
  // Autonomous Sequential Homework / Syllabus Runner (Auto-Continue + History Save)
  // ============================================================================

  const persistHomeworkRecord = useCallback(
    (record: HomeworkHistoryRecord, isNew: boolean) => {
      const updated: HomeworkHistoryRecord = {
        ...record,
        completedItems: record.items.filter((it) => it.completed).length,
        status:
          record.items.every((it) => it.completed) || record.status === 'completed'
            ? 'completed'
            : 'in_progress',
        updatedAtMs: Date.now(),
      };
      setHomeworkHistory((prev) => {
        const rest = prev.filter((r) => r.id !== updated.id);
        return [updated, ...rest].slice(0, 30);
      });
      if (user) {
        void saveHomeworkHistoryToCloud(user.uid, updated, isNew).catch(() => {});
      }
      return updated;
    },
    [user]
  );

  const clearSeqCountdown = useCallback(() => {
    window.clearInterval(seqCountdownTimerRef.current);
    setSeqCountdownSec(null);
  }, []);

  const pauseActiveHomeworkSequence = useCallback(() => {
    clearSeqCountdown();
    setActiveHomeworkSeq((prev) => (prev ? { ...prev, paused: true, isTeachingItem: false } : null));
  }, [clearSeqCountdown]);

  const runSequentialHomeworkItem = useCallback(
    async (record: HomeworkHistoryRecord, index: number, isReplay: boolean) => {
      const item = record.items[index];
      if (!item) return;

      clearSeqCountdown();
      const runToken = ++seqRunTokenRef.current;
      sequenceTokenRef.current++;
      teacherVoiceEngine.stop();
      setShowCameraGuideCue(false);
      introPlayedAudiblyRef.current = true;
      hasStartedCustomTopicRef.current = true;
      setAutoplayNeedsTap(false);
      setIntroHasStartedSpeaking(true);
      setTeachingMode('HOMEWORK');

      setActiveHomeworkSeq({
        record,
        currentIndex: index,
        paused: false,
        isTeachingItem: true,
        isReplay,
        waitingForUnderstanding: false,
      });

      const prefix = record.uploadKind === 'syllabus' ? `Topic ${item.index}` : `Q${item.index}`;
      setActiveActionLabel(`${prefix} of ${record.items.length} · ${record.subject}`);
      setSessionMemory((prev) => ({
        ...prev,
        currentTopic: `${record.title} (${prefix})`,
        subject: record.subject,
        teachingMode: 'HOMEWORK',
        currentStepNumber: index + 1,
        lessonPlanSteps: record.items.map((it) => `${record.uploadKind === 'syllabus' ? 'Topic' : 'Q'}${it.index}: ${it.questionOrTopic.slice(0, 48)}`),
      }));

      // Step 1: Write/draw cleanly on the 3D blackboard at a calm, readable teacher pace
      if (item.needsBoard && item.boardActions.length > 0) {
        setCameraPreset('classroom');
        setRobotState('WRITING');
        setRobotEmotion('explaining');
        for (const act of item.boardActions) {
          if (seqRunTokenRef.current !== runToken) return;
          sceneHandleRef.current?.applyWhiteboardAction(act);
          if (act.robotGesture) {
            setRobotState(mapGestureToAnimationState(act.robotGesture, false, 'explaining'));
          }
          await new Promise((r) => window.setTimeout(r, 650));
        }
      } else {
        setCameraPreset('teacher');
      }

      if (seqRunTokenRef.current !== runToken) return;

      // Append to conversation panel so student can also read every step
      const spokenLine = `${prefix}: ${item.spokenExplanation}`;
      setConversationTurns((prev) => [
        ...prev.slice(-24),
        {
          id: `hw-turn-${Date.now()}-${index}`,
          role: 'teacher',
          text: spokenLine,
          timestamp: Date.now(),
        },
      ]);

      // Step 2: Speak warm natural explanation with lip-sync & expressive gestures
      const emotionForItem: RobotEmotion =
        item.checkVerdict === 'correct'
          ? 'celebrating'
          : item.checkVerdict === 'needs_correction'
          ? 'encouraging'
          : 'explaining';

      await teacherVoiceEngine.unlockAudio();
      await speakUtterance(
        item.spokenExplanation,
        record.language || language,
        item.needsBoard ? 'EXPLAINING' : 'SPEAKING',
        emotionForItem
      );

      if (seqRunTokenRef.current !== runToken) return;

      // Step 3: Warmly check understanding like a real teacher and wait for student response before moving on
      const activeLang = record.language || language;
      const isLastItem = index >= record.items.length - 1;
      const checkInLine =
        activeLang === 'Punjabi'
          ? isLastItem
            ? 'ਕੀ ਤੁਹਾਨੂੰ ਇਹ ਆਖਰੀ ਸਵਾਲ ਚੰਗੀ ਤਰ੍ਹਾਂ ਸਮਝ ਆ ਗਿਆ? ਜੇ ਸਮਝ ਆ ਗਿਆ ਤਾਂ ਦੱਸੋ, ਅਤੇ ਜੇ ਕਿਤੇ ਵੀ ਸਮਝ ਨਹੀਂ ਆ ਰਿਹਾ ਤਾਂ ਮੈਨੂੰ ਜ਼ਰੂਰ ਦੱਸੋ — ਮੈਂ ਦੁਬਾਰਾ ਸਮਝਾ ਦਿਆਂਗੀ!'
            : 'ਕੀ ਤੁਹਾਨੂੰ ਇਹ ਸਵਾਲ ਚੰਗੀ ਤਰ੍ਹਾਂ ਸਮਝ ਆ ਗਿਆ? ਜੇ ਸਮਝ ਆ ਗਿਆ ਹੈ ਤਾਂ ਦੱਸੋ, ਆਪਾਂ ਅੱਗੇ ਵਧੀਏ — ਅਤੇ ਜੇ ਸਮਝ ਨਹੀਂ ਆ ਰਿਹਾ ਤਾਂ ਮੈਨੂੰ ਜ਼ਰੂਰ ਦੱਸੋ!'
          : activeLang === 'Hinglish'
          ? isLastItem
            ? 'Kya aapko ye aakhiri sawal achhe se samajh aa gaya? Agar samajh aa gaya hai to batayein, aur agar kahin samajh nahi aa raha to mujhe zaroor batayein — main dobara samjha doongi!'
            : 'Kya aapko ye sawal achhe se samajh aa gaya? Agar samajh aa gaya hai to batayein, hum aage badhte hain — aur agar aapko samajh nahi aa raha hai to mujhe zaroor batayein!'
          : isLastItem
          ? 'क्या आपको यह आखिरी सवाल अच्छे से समझ आ गया? अगर समझ आ गया है तो बताएं, और अगर कहीं भी समझ नहीं आ रहा है तो मुझे ज़रूर बताएं — मैं दोबारा आसान तरीके से समझा दूँगी!'
          : 'क्या आपको यह सवाल अच्छे से समझ आ गया? अगर समझ आ गया है तो बताएं, हम आगे बढ़ते हैं — और अगर आपको समझ नहीं आ रहा है तो मुझे ज़रूर बताएं!';

      setConversationTurns((prev) => [
        ...prev.slice(-24),
        {
          id: `hw-check-${Date.now()}-${index}`,
          role: 'teacher',
          text: checkInLine,
          timestamp: Date.now(),
        },
      ]);

      await speakUtterance(checkInLine, activeLang, 'SPEAKING', 'friendly');
      if (seqRunTokenRef.current !== runToken) return;

      // Mark item completed and persist progress to Homework History
      const nextItems = record.items.map((it, idx) =>
        idx === index ? { ...it, completed: true } : it
      );
      const updatedRecord: HomeworkHistoryRecord = {
        ...record,
        items: nextItems,
        completedItems: nextItems.filter((it) => it.completed).length,
        status: nextItems.every((it) => it.completed) ? 'completed' : 'in_progress',
        updatedAtMs: Date.now(),
      };

      if (!isReplay) {
        persistHomeworkRecord(updatedRecord, false);
      }

      setSeqCountdownSec(null);
      setRobotState('LISTENING');
      setRobotEmotion('curious');
      setActiveActionLabel(
        activeLang === 'Hindi'
          ? 'समझ आ गया? बताएं या डाउट पूछें'
          : activeLang === 'Punjabi'
          ? 'ਸਮਝ ਆ ਗਿਆ? ਦੱਸੋ ਜਾਂ ਸਵਾਲ ਪੁੱਛੋ'
          : 'Got it? Tap Next or tell me if unclear'
      );

      setActiveHomeworkSeq((prev) =>
        prev
          ? {
              ...prev,
              record: updatedRecord,
              currentIndex: index,
              paused: false,
              isTeachingItem: false,
              waitingForUnderstanding: true,
            }
          : null
      );
    },
    [clearSeqCountdown, language, persistHomeworkRecord, speakUtterance]
  );

  const handleHomeworkSequenceReady = useCallback(
    async (plan: HomeworkSequenceResponse) => {
      const recordId = `hw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const now = Date.now();
      const newRecord: HomeworkHistoryRecord = {
        id: recordId,
        userId: user?.uid || 'guest',
        title: plan.title,
        subject: plan.subject,
        gradeLevel: plan.gradeLevel || gradeLevel,
        language,
        uploadKind: plan.uploadKind,
        completionSource: plan.detectedCompletionSource,
        status: 'in_progress',
        totalItems: plan.items.length,
        completedItems: 0,
        items: plan.items,
        teacherSummary: plan.teacherSummary,
        createdAtMs: now,
        updatedAtMs: now,
      };

      const savedRecord = persistHomeworkRecord(newRecord, true);

      // If student uploaded a Syllabus, also add it directly to their Syllabus Hub!
      if (plan.uploadKind === 'syllabus' && plan.syllabusChapters && plan.syllabusChapters.length > 0) {
        const newSyllabus: StudentSyllabus = {
          id: `syl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: user?.uid || 'guest',
          title: plan.title,
          boardOrExam: `${plan.gradeLevel || gradeLevel} Uploaded Syllabus`,
          subject: plan.subject,
          gradeLevel: plan.gradeLevel || gradeLevel,
          chapters: plan.syllabusChapters,
          activeChapterId: plan.syllabusChapters[0]?.id,
          createdAtMs: now,
          updatedAtMs: now,
        };
        setSyllabi((prev) => [newSyllabus, ...prev.slice(0, 14)]);
        setActiveSyllabusId(newSyllabus.id);
        if (user) {
          void saveStudentSyllabusToCloud(user.uid, newSyllabus, true).catch(() => {});
        }
      }

      // Speak brief warm intro, then immediately begin sequential teaching from Item #1!
      clearSeqCountdown();
      const introToken = ++seqRunTokenRef.current;
      sequenceTokenRef.current++;
      window.clearTimeout(autoTalkTimerRef.current);
      teacherVoiceEngine.stop();
      introPlayedAudiblyRef.current = true;
      hasStartedCustomTopicRef.current = true;
      setAutoplayNeedsTap(false);
      setIntroHasStartedSpeaking(true);
      setShowCameraGuideCue(false);
      setActiveHomeworkSeq({
        record: savedRecord,
        currentIndex: 0,
        paused: false,
        isTeachingItem: true,
        isReplay: false,
      });

      await teacherVoiceEngine.unlockAudio();
      await speakUtterance(plan.introSpeech, language, 'SPEAKING', 'friendly', 'normal', true);
      if (seqRunTokenRef.current !== introToken) return;
      void runSequentialHomeworkItem(savedRecord, 0, false);
    },
    [clearSeqCountdown, gradeLevel, language, persistHomeworkRecord, runSequentialHomeworkItem, speakUtterance, user]
  );

  const handleToggleSeqPause = useCallback(() => {
    const cur = activeHomeworkSeqRef.current;
    if (!cur) return;
    if (cur.paused) {
      // Resume: if still on current item or ready for next
      const nextIdx =
        cur.record.items[cur.currentIndex]?.completed &&
        cur.currentIndex + 1 < cur.record.items.length
          ? cur.currentIndex + 1
          : cur.currentIndex;
      void runSequentialHomeworkItem(cur.record, nextIdx, cur.isReplay);
    } else {
      seqRunTokenRef.current++;
      teacherVoiceEngine.stop();
      clearSeqCountdown();
      setRobotState('IDLE');
      setActiveHomeworkSeq((prev) =>
        prev ? { ...prev, paused: true, isTeachingItem: false } : null
      );
    }
  }, [clearSeqCountdown, runSequentialHomeworkItem]);

  const handleRepeatSeqItem = useCallback(() => {
    const cur = activeHomeworkSeqRef.current;
    if (!cur) return;
    void runSequentialHomeworkItem(cur.record, cur.currentIndex, cur.isReplay);
  }, [runSequentialHomeworkItem]);

  const handleNextSeqItem = useCallback(() => {
    const cur = activeHomeworkSeqRef.current;
    if (!cur) return;
    const nextIdx = Math.min(cur.record.items.length - 1, cur.currentIndex + 1);
    void runSequentialHomeworkItem(cur.record, nextIdx, cur.isReplay);
  }, [runSequentialHomeworkItem]);

  const handleConfirmSeqUnderstood = useCallback(() => {
    const cur = activeHomeworkSeqRef.current;
    if (!cur) return;
    const isLast = cur.currentIndex >= cur.record.items.length - 1;
    if (!isLast) {
      void runSequentialHomeworkItem(cur.record, cur.currentIndex + 1, cur.isReplay);
      return;
    }
    // Finish last item warmly with celebration
    seqRunTokenRef.current++;
    clearSeqCountdown();
    setSeqCountdownSec(null);
    setActiveHomeworkSeq((prev) =>
      prev ? { ...prev, waitingForUnderstanding: false, isTeachingItem: false, paused: false } : null
    );
    setRobotState('CELEBRATING');
    setRobotEmotion('celebrating');
    setActiveActionLabel(
      language === 'Hindi'
        ? 'होमवर्क पूर्ण · हिस्ट्री में सेव'
        : 'Homework finished · Saved to History'
    );
    if (!cur.isReplay && user) {
      void incrementStudentCounter(user.uid, 'lessonsCompleted')
        .then(() =>
          setStats((prev) => ({ ...prev, lessonsCompleted: prev.lessonsCompleted + 1 }))
        )
        .catch(() => {});
    }
    const praiseLine =
      language === 'Punjabi'
        ? 'ਸ਼ਾਬਾਸ਼! ਤੁਸੀਂ ਸਾਰਾ ਹੋਮਵਰਕ ਵਧੀਆ ਢੰਗ ਨਾਲ ਸਮਝ ਕੇ ਪੂਰਾ ਕਰ ਲਿਆ ਹੈ!'
        : language === 'Hinglish'
        ? 'Shabaash! Aapne poora homework achhe se samajh kar complete kar liya hai!'
        : 'शाबाश! आपने पूरा होमवर्क अच्छे से समझकर पूरा कर लिया है — बहुत बढ़िया!';
    void speakUtterance(praiseLine, cur.record.language || language, 'CELEBRATING', 'celebrating');
  }, [clearSeqCountdown, language, runSequentialHomeworkItem, speakUtterance, user]);

  confirmSeqUnderstoodRef.current = handleConfirmSeqUnderstood;
  repeatSeqItemRef.current = handleRepeatSeqItem;

  const handleStopSeqSession = useCallback(() => {
    seqRunTokenRef.current++;
    clearSeqCountdown();
    teacherVoiceEngine.stop();
    const cur = activeHomeworkSeqRef.current;
    if (cur && !cur.isReplay) {
      persistHomeworkRecord(cur.record, false);
    }
    setActiveHomeworkSeq(null);
    setRobotState('IDLE');
    setRobotEmotion('friendly');
    setActiveActionLabel(getBilingualLabels(language).readyStatus);
  }, [clearSeqCountdown, language, persistHomeworkRecord]);

  const handleReplayHomeworkRecord = useCallback(
    (record: HomeworkHistoryRecord, startIndex = 0) => {
      const clampedIdx = Math.max(0, Math.min(record.items.length - 1, startIndex));
      void runSequentialHomeworkItem(record, clampedIdx, true);
    },
    [runSequentialHomeworkItem]
  );

  const handleResumeHomeworkRecord = useCallback(
    (record: HomeworkHistoryRecord) => {
      const firstIncomplete = record.items.findIndex((it) => !it.completed);
      const startIdx = firstIncomplete >= 0 ? firstIncomplete : 0;
      void runSequentialHomeworkItem(record, startIdx, false);
    },
    [runSequentialHomeworkItem]
  );

  const handleDeleteHomeworkRecord = useCallback(
    (recordId: string) => {
      setHomeworkHistory((prev) => prev.filter((r) => r.id !== recordId));
      if (activeHomeworkSeqRef.current?.record.id === recordId) {
        handleStopSeqSession();
      }
      if (user) {
        void deleteHomeworkHistoryFromCloud(recordId).catch(() => {});
      }
    },
    [handleStopSeqSession, user]
  );

  // Clean up sequential countdown interval on unmount
  useEffect(() => {
    return () => {
      window.clearInterval(seqCountdownTimerRef.current);
    };
  }, []);

  // Modular microphone voice input (routes to Oral Viva grading when Viva Mode is active!)
  const {
    isRecording,
    isTranscribing,
    speechDetected,
    micLevel,
    liveTranscript,
    micError,
    startRecording,
    stopRecording,
    clearMicError,
  } = useVoiceRecorder(
    language,
    (transcript) => {
      const currentViva = vivaSessionRef.current;
      if (currentViva && !currentViva.finished && !currentViva.latestEvaluation) {
        submitVivaAnswerRef.current(transcript);
        return;
      }
      void askProfessorNova(transcript, true);
    },
    { autoStopOnSilence: true, silenceMs: 1450 }
  );

  useEffect(() => {
    startRecordingRef.current = startRecording;
  }, [startRecording]);

  const liveStudentMeta = useMemo(
    () =>
      studentRegistration
        ? {
            age: studentRegistration.age,
            schoolName: studentRegistration.schoolName,
            city: studentRegistration.city,
            state: studentRegistration.state,
            studentIdCode: studentRegistration.studentIdCode,
          }
        : undefined,
    [studentRegistration]
  );

  // Real-time Gemini Live API Face-to-Face voice & notebook video conversation with automatic Hands-Free Voice fallback
  const liveTeacher = useLiveTeacher({
    studentName: studentRegistration?.studentName || displayName,
    gradeLevel,
    language,
    currentTopic: roomState?.activeTopic || sessionMemory.currentTopic,
    syllabusContext: activeSyllabusContext,
    hasStudentId: Boolean(studentRegistration),
    studentMeta: liveStudentMeta,
    onAudioAmplitude: (amp) => {
      audioAmplitudeRef.current = amp;
    },
    onWhiteboardActions: (actions) => {
      hasStartedCustomTopicRef.current = true;
      setRobotState('WRITING');
      setRobotEmotion('explaining');
      setCameraPreset('classroom');
      for (const act of actions) {
        sceneHandleRef.current?.applyWhiteboardAction(act);
      }
    },
    onTeacherSpeakingChange: (speaking) => {
      setIsSpeaking(speaking);
      if (speaking) {
        setRobotState('SPEAKING');
        setActiveActionLabel(getBilingualLabels(language).liveSpeakingStatus);
      } else {
        setRobotState('LISTENING');
        setRobotEmotion('friendly');
        setActiveActionLabel(getBilingualLabels(language).liveListeningStatus);
      }
    },
    onTeacherEmotion: (emotion) => {
      setRobotEmotion(emotion);
    },
    onUserTranscript: (text) => {
      if (text) {
        setLastRecognizedQuestion(text);
      }
    },
    onTeacherTranscript: (text) => {
      if (text) {
        setSubtitleText(text);
        setLastSpokenText(text);
      }
    },
    onFallbackRequested: (reason, hadConversation) => {
      // Seamless automatic fallback to Hands-Free Turn-Based Voice mode so conversation never breaks
      setHandsFreeFaceToFace(true);
      setAutoTalkEnabled(true);
      setVoiceMuted(false);
      setCameraPreset('teacher');
      setRobotEmotion('friendly');
      setActiveActionLabel(
        language === 'Hindi'
          ? 'हैंड्स-फ़्री आमने-सामने बात जारी'
          : 'Hands-Free Face-to-Face active'
      );
      setBannerNotice(reason);

      // CRITICAL: If conversation was already underway, NEVER replay the intro or trigger a sudden different fallback voice!
      if (hadConversation) {
        setRobotState('LISTENING');
        window.setTimeout(() => {
          void startRecordingRef.current();
        }, 250);
        return;
      }

      setRobotState('SPEAKING');
      const knownStudentName = studentRegistration?.studentName?.trim();
      const cameraIntro = knownStudentName
        ? language === 'Hindi'
          ? `हेलो ${knownStudentName}! आज आप किस टॉपिक पर पढ़ना चाहते हो या फिर होमवर्क करना चाहते हो?`
          : `Hello ${knownStudentName}! Welcome back! Aaj kis topic par padhna chahte ho ya phir homework karna chahte ho?`
        : language === 'Hindi'
        ? 'हेलो स्टूडेंट! क्या मैं तुम्हारा नाम जान सकती हूँ? अपना नाम बताओ, और आज किस टॉपिक पर पढ़ना चाहते हो या फिर होमवर्क करना चाहते हो?'
        : 'Hello student! Kya main tumhara naam jaan sakti hoon? Apna naam batao, aur aaj kis topic par padhna chahte ho ya phir homework karna chahte ho?';
      sequenceTokenRef.current++;
      seqRunTokenRef.current++;
      void speakUtterance(cameraIntro, language, 'SPEAKING', 'friendly', 'urgent', true).then(() => {
        setRobotState('LISTENING');
        window.setTimeout(() => {
          void startRecordingRef.current();
        }, 280);
      });
    },
  });

  // Enforce strict single-speaker Priority #1: whenever Live Call is active, silence all TTS/browser speech & cancel queued tokens
  useEffect(() => {
    isLiveRef.current = liveTeacher.isLive;
    if (liveTeacher.isLive) {
      sequenceTokenRef.current++;
      seqRunTokenRef.current++;
      window.clearTimeout(autoTalkTimerRef.current);
      window.clearInterval(seqCountdownTimerRef.current);
      setSeqCountdownSec(null);
      setAutoplayNeedsTap(false);
      setIntroHasStartedSpeaking(true);
      teacherVoiceEngine.stop();
    }
  }, [liveTeacher.isLive]);

  const handleToggleFaceToFace = useCallback(() => {
    setHomeworkMenuOpen(false);
    setShowCameraGuideCue(false);
    if (liveTeacher.isLive || handsFreeFaceToFace) {
      if (liveTeacher.isLive) {
        liveTeacher.stopLive();
      }
      if (handsFreeFaceToFace) {
        setHandsFreeFaceToFace(false);
        setAutoTalkEnabled(false);
        window.clearTimeout(autoTalkTimerRef.current);
        teacherVoiceEngine.stop();
        if (isRecording) stopRecording();
      }
      audioAmplitudeRef.current = 0;
      setIsSpeaking(false);
      setRobotState('IDLE');
      setRobotEmotion('friendly');
      setActiveActionLabel(getBilingualLabels(language).readyStatus);
      setCameraPreset('classroom');
      return;
    }

    // Stop any turn-based speech/recording and zoom in eye-to-eye with Professor Nova
    sequenceTokenRef.current++;
    window.clearTimeout(autoTalkTimerRef.current);
    teacherVoiceEngine.stop();
    if (isRecording) stopRecording();
    setHandsFreeFaceToFace(false);
    setAutoTalkEnabled(false);
    setVoiceMuted(false);
    setIsSpeaking(false);
    setActiveDrawer(null);
    setLeftSidebarOpen(false);
    setRightSidebarOpen(false);
    setCameraPreset('teacher');
    setRobotState('LISTENING');
    setRobotEmotion('friendly');
    setActiveActionLabel(getBilingualLabels(language).connectingLive);
    void liveTeacher.startLive({
      withCamera: true,
      facingMode: 'user',
      cameraOptional: true,
    });
  }, [handsFreeFaceToFace, isRecording, language, liveTeacher, stopRecording]);

  const handleStartNotebookLiveCamera = useCallback(() => {
    setHomeworkMenuOpen(false);
    if (liveTeacher.isLive) {
      void liveTeacher.toggleCamera('environment');
      return;
    }
    sequenceTokenRef.current++;
    window.clearTimeout(autoTalkTimerRef.current);
    teacherVoiceEngine.stop();
    if (isRecording) stopRecording();
    setHandsFreeFaceToFace(false);
    setAutoTalkEnabled(false);
    setVoiceMuted(false);
    setIsSpeaking(false);
    setActiveDrawer(null);
    setLeftSidebarOpen(false);
    setRightSidebarOpen(false);
    setCameraPreset('teacher');
    setRobotState('LISTENING');
    setRobotEmotion('friendly');
    setActiveActionLabel(
      language === 'Hindi'
        ? 'लाइव नोटबुक कैमरा शुरू हो रहा है...'
        : 'Starting Live Notebook Camera...'
    );
    void liveTeacher.startLive({ withCamera: true, facingMode: 'environment' });
  }, [isRecording, language, liveTeacher, stopRecording]);

  const handleHomeworkFilePicked = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      setHomeworkMenuOpen(false);
      try {
        const prepared = await prepareHomeworkAttachment(file);
        if (liveTeacher.isLive || handsFreeFaceToFace) {
          void handleSolveHomework({ attachment: prepared });
          return;
        }
        setStagedHomework(prepared);
        setBannerNotice(
          language === 'Hindi'
            ? `"${prepared.fileName}" जुड़ गया है — अब Send दबाएं या अपना सवाल लिखें।`
            : `Attached "${prepared.fileName}" — press Send (or add a note) for Professor Nova to check.`
        );
      } catch (err) {
        setBannerNotice(
          err instanceof Error ? err.message : 'Could not attach homework file.'
        );
      }
    },
    [handleSolveHomework, handsFreeFaceToFace, language, liveTeacher.isLive]
  );

  // Switch Professor Nova into attentive LISTENING posture whenever student is speaking into mic
  useEffect(() => {
    if (liveTeacher.isLive) return;
    if (isRecording) {
      sequenceTokenRef.current++;
      window.clearTimeout(autoTalkTimerRef.current);
      teacherVoiceEngine.stop();
      setIsSpeaking(false);
      setRobotState('LISTENING');
      setRobotEmotion('curious');
      setActiveActionLabel(language === 'Hindi' ? 'आपकी बात सुन रहे हैं' : 'Listening to you');
    } else if (isTranscribing) {
      setRobotState('THINKING');
      setRobotEmotion('thinking');
      setActiveActionLabel(language === 'Hindi' ? 'आवाज़ समझ रहे हैं' : 'Understanding speech');
    }
  }, [isRecording, isTranscribing, language, liveTeacher.isLive]);

  // Launch or advance step-by-step guided lessons (Math, Biology, Chemistry, Calculus)
  const playGuidedLessonStep = useCallback(
    async (lesson: GuidedLesson, stepIdx: number) => {
      await teacherVoiceEngine.unlockAudio();
      hasStartedCustomTopicRef.current = true;
      const clampedIdx = Math.max(0, Math.min(lesson.steps.length - 1, stepIdx));
      const step = lesson.steps[clampedIdx];
      setActiveLesson(lesson);
      setActiveStepIndex(clampedIdx);
      setActiveDrawer(null);
      setLeftSidebarOpen(false);
      setRightSidebarOpen(false);
      setSuggestedTopics([]);

      setSessionMemory((prev) => ({
        ...prev,
        currentTopic: lesson.title,
        subject: lesson.subject,
        currentStepNumber: step.stepNumber,
        lessonPlanSteps: lesson.steps.map((s) => `${s.stepNumber}. ${s.title}`),
      }));

      broadcastLessonActions(`${lesson.title} · Step ${step.stepNumber}`, language, step.actions);
      await runActionSequence(step.actions, language);

      if (user && clampedIdx === lesson.steps.length - 1) {
        try {
          await saveLearningHistoryEntry({
            userId: user.uid,
            roomId,
            topic: lesson.title,
            gradeLevel,
            language,
            question: `Completed guided lesson: ${lesson.title}`,
            teacherSummary: lesson.description,
          });
          await incrementStudentCounter(user.uid, 'lessonsCompleted');
          setStats((prev) => ({ ...prev, lessonsCompleted: prev.lessonsCompleted + 1 }));
        } catch (err) {
          console.error('Lesson completion log error:', err);
        }
      }
    },
    [broadcastLessonActions, gradeLevel, language, roomId, runActionSequence, user]
  );

  // Interactive 3D Classroom Object click handler (Globe & Wall Charts)
  const handleInspect3DObject = useCallback(
    (objectId: Interactive3DObjectId) => {
      const prompts: Record<Interactive3DObjectId, string> = {
        left_wall_charts:
          language === 'Hindi'
            ? 'सौर मंडल, मानव शरीर संरचना और आवर्त सारणी में से सबसे महत्वपूर्ण वैज्ञानिक सिद्धांत समझाइए।'
            : 'Explain key concepts from our Solar System, Human Anatomy, and Periodic Table classroom wall charts.',
        right_wall_charts:
          language === 'Hindi'
            ? 'भौतिकी, गणित और भारतीय अंतरिक्ष विज्ञान के प्रमुख नियम ब्लैकबोर्ड पर समझाइए।'
            : 'Explain key concepts from Physics, Indian Space Technology, and Geography on the blackboard.',
        globe:
          language === 'Hindi'
            ? 'पृथ्वी के ग्लोब के आधार पर अक्षांश, देशांतर और भारत की भौगोलिक स्थिति समझाइए।'
            : 'Using the Earth globe, explain latitudes, longitudes, continents, and key Indian & World Geography facts.',
      };
      void askProfessorNova(prompts[objectId], false);
    },
    [askProfessorNova, language]
  );

  // Manual trigger to preview any of the 8 animation states smoothly
  const handleTriggerRobotState = useCallback(
    (nextState: ProfessorAnimationState) => {
      sequenceTokenRef.current++;
      teacherVoiceEngine.stop();
      setIsSpeaking(false);
      setRobotState(nextState);
      setActiveActionLabel(`State: ${nextState}`);

      if (nextState === 'WELCOME') {
        void playOpeningWelcome(undefined, true);
      } else if (nextState === 'CELEBRATING') {
        setRobotEmotion('celebrating');
        setSubtitleText('Wonderful job! You solved that accurately — keep up the brilliant thinking!');
      } else if (nextState === 'THINKING') {
        setRobotEmotion('thinking');
        setSubtitleText('Let me think through the clearest step-by-step explanation for you...');
      } else if (nextState === 'LISTENING') {
        setRobotEmotion('curious');
        setSubtitleText('I am listening attentively. Ask me anything by microphone or text.');
      } else if (nextState === 'EXPLAINING') {
        setRobotEmotion('explaining');
        setSubtitleText('Standing beside the whiteboard to point out key visual relationships.');
      } else if (nextState === 'WRITING') {
        setRobotEmotion('explaining');
        setSubtitleText('Writing step-by-step formulas with the digital whiteboard marker.');
      } else if (nextState === 'SPEAKING') {
        void speakUtterance(
          lastSpokenText || getOpeningGreeting(language),
          language,
          'SPEAKING',
          'explaining'
        );
      } else {
        setRobotEmotion('friendly');
        setSubtitleText('Seated comfortably and ready for your next question.');
      }
    },
    [language, lastSpokenText, playOpeningWelcome, speakUtterance]
  );

  const handleStopSpeaking = useCallback(() => {
    sequenceTokenRef.current++;
    window.clearTimeout(autoTalkTimerRef.current);
    teacherVoiceEngine.stop();
    audioAmplitudeRef.current = 0;
    setIsSpeaking(false);
    setRobotState('IDLE');
    setRobotEmotion('friendly');
    setActiveActionLabel(getBilingualLabels(language).readyStatus);
  }, [language]);

  const handleReplaySpeech = useCallback(async () => {
    if (!lastSpokenText) return;
    await teacherVoiceEngine.unlockAudio();
    const token = ++sequenceTokenRef.current;
    setActiveActionLabel('Replaying response');
    await speakUtterance(lastSpokenText, language, 'SPEAKING', 'explaining');
    if (token === sequenceTokenRef.current) {
      setRobotState('IDLE');
      setActiveActionLabel('Ready');
    }
  }, [language, lastSpokenText, speakUtterance]);

  const handleSignIn = useCallback(async () => {
    try {
      setBannerNotice(null);
      await signInWithGoogle();
    } catch (err) {
      setBannerNotice(err instanceof Error ? err.message : 'Google Sign-In was cancelled.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutStudent();
    setDisplayName('Student');
  }, []);

  const handleSaveProfile = useCallback(async () => {
    if (!user) return;
    try {
      await updateStudentPreferences(user.uid, {
        displayName,
        gradeLevel,
        preferredLanguage: language,
      });
      setBannerNotice('Student profile saved.');
      window.setTimeout(() => setBannerNotice(null), 2600);
    } catch (err) {
      setBannerNotice(err instanceof Error ? err.message : 'Could not save profile.');
    }
  }, [displayName, gradeLevel, language, user]);

  // ============================================================================
  // World No. 1 Tutor Suite Handlers (Syllabus, GK, Blackboard Quiz, Viva, Weak Topics, Study Sheets)
  // ============================================================================

  const recordWeakTopic = useCallback(
    (params: {
      topic: string;
      subject: string;
      source: 'quiz' | 'viva' | 'lesson';
      score: number;
      reason: string;
    }) => {
      const id = `wt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const nextRecord: WeakTopicRecord = {
        id,
        topic: params.topic.slice(0, 140),
        subject: params.subject.slice(0, 80),
        source: params.source,
        score: Math.max(0, Math.min(100, Math.round(params.score))),
        reason: params.reason.slice(0, 280),
        detectedAtMs: Date.now(),
        resolved: false,
      };
      setWeakTopics((prev) => {
        const alreadyOpen = prev.find(
          (w) => !w.resolved && w.topic.toLowerCase() === nextRecord.topic.toLowerCase()
        );
        if (alreadyOpen) {
          return prev.map((w) =>
            w.id === alreadyOpen.id
              ? { ...w, score: nextRecord.score, reason: nextRecord.reason }
              : w
          );
        }
        return [nextRecord, ...prev.slice(0, 29)];
      });
      if (user) {
        void saveWeakTopicToCloud(user.uid, nextRecord).catch(() => {});
      }
    },
    [user]
  );

  const handleAddSyllabus = useCallback(
    (created: StudentSyllabus) => {
      sequenceTokenRef.current++;
      introPlayedAudiblyRef.current = true;
      hasStartedCustomTopicRef.current = true;
      setAutoplayNeedsTap(false);
      setIntroHasStartedSpeaking(true);
      setShowCameraGuideCue(false);
      teacherVoiceEngine.stop();
      setSyllabi((prev) => [created, ...prev]);
      setActiveSyllabusId(created.id);
      setBannerNotice(
        language === 'Hindi'
          ? `सिलेबस "${created.title}" जोड़ा गया! प्रोफेसर नोवा अब आपके सिलेबस के अनुसार पढ़ाएँगे।`
          : `Syllabus "${created.title}" loaded! Professor Nova is now synced to your chapters.`
      );
      if (user) {
        void saveStudentSyllabusToCloud(user.uid, created, true).catch(() => {});
      }
    },
    [language, user]
  );

  const handleDeleteSyllabus = useCallback(
    (syllabusId: string) => {
      setSyllabi((prev) => {
        const next = prev.filter((s) => s.id !== syllabusId);
        if (activeSyllabusId === syllabusId) {
          setActiveSyllabusId(next[0]?.id || null);
        }
        return next;
      });
      if (user) {
        void deleteStudentSyllabusFromCloud(syllabusId).catch(() => {});
      }
    },
    [activeSyllabusId, user]
  );

  const mutateSyllabus = useCallback(
    (syllabusId: string, updater: (s: StudentSyllabus) => StudentSyllabus) => {
      setSyllabi((prev) =>
        prev.map((s) => {
          if (s.id !== syllabusId) return s;
          const updated = { ...updater(s), updatedAtMs: Date.now() };
          if (user) {
            void saveStudentSyllabusToCloud(user.uid, updated, false).catch(() => {});
          }
          return updated;
        })
      );
    },
    [user]
  );

  const handleSelectChapter = useCallback(
    (syllabusId: string, chapterId: string) => {
      setActiveSyllabusId(syllabusId);
      mutateSyllabus(syllabusId, (s) => ({ ...s, activeChapterId: chapterId }));
    },
    [mutateSyllabus]
  );

  const handleToggleChapterMastered = useCallback(
    (syllabusId: string, chapterId: string) => {
      mutateSyllabus(syllabusId, (s) => ({
        ...s,
        chapters: s.chapters.map((c) =>
          c.id === chapterId
            ? {
                ...c,
                status: c.status === 'mastered' ? 'in_progress' : 'mastered',
                masteryScore: c.status === 'mastered' ? c.masteryScore : 100,
              }
            : c
        ),
      }));
    },
    [mutateSyllabus]
  );

  const handleTeachChapter = useCallback(
    (syllabus: StudentSyllabus, chapter: SyllabusChapter) => {
      setActiveSyllabusId(syllabus.id);
      mutateSyllabus(syllabus.id, (s) => ({
        ...s,
        activeChapterId: chapter.id,
        chapters: s.chapters.map((c) =>
          c.id === chapter.id
            ? {
                ...c,
                status: c.status === 'mastered' ? 'mastered' : 'in_progress',
                lastStudiedAt: Date.now(),
              }
            : c
        ),
      }));
      setActiveDrawer(null);
      setQuizSession(null);
      setVivaSession(null);
      setCameraPreset('classroom');
      const prompt =
        language === 'Hindi'
          ? `मेरे सिलेबस "${syllabus.title}" का अध्याय ${chapter.chapterNumber}: "${chapter.title}" (${chapter.subtopics.join(', ')}) ब्लैकबोर्ड पर डायग्राम और सूत्रों के साथ आसान हिंदी में पढ़ाइए।`
          : `Teach Chapter ${chapter.chapterNumber}: "${chapter.title}" from my syllabus "${syllabus.title}" covering ${chapter.subtopics.join(', ')} step-by-step on the chalk blackboard with formulas and a visual diagram.`;
      void askProfessorNova(prompt, false);
    },
    [askProfessorNova, language, mutateSyllabus]
  );

  const renderQuizQuestionOnBoard = useCallback(
    (title: string, q: TutorQuizQuestion, index: number, total: number) => {
      const letters = ['A', 'B', 'C', 'D'];
      const boardActions: TeachingAction[] = [
        {
          type: 'CLEAR_BOARD',
          title: `Quiz ${index + 1}/${total} · ${title.slice(0, 34)}`,
          clearBoard: true,
          robotGesture: 'write_board',
        },
        {
          type: 'WRITE_TEXT',
          text: q.question.slice(0, 74),
          color: 'ink',
          emphasis: 'step',
          robotGesture: 'write_board',
        },
        ...q.choices.map((ch, i) => ({
          type: 'WRITE_TEXT' as const,
          text: `${letters[i]}) ${ch}`.slice(0, 68),
          color: i % 2 === 0 ? ('blue' as const) : ('amber' as const),
          emphasis: 'note' as const,
          robotGesture: 'point_board' as const,
        })),
      ];
      for (const act of boardActions) {
        sceneHandleRef.current?.applyWhiteboardAction(act);
      }
      setSubtitleText(`Q${index + 1}/${total}: ${q.question}`);
      void speakUtterance(q.question, language, 'SPEAKING', 'curious');
    },
    [language, speakUtterance]
  );

  const handleStartTutorQuiz = useCallback(
    async (params: {
      topic: string;
      subject: string;
      source: 'gk' | 'syllabus';
      chapterId?: string;
      subtopics?: string[];
      count?: number;
    }) => {
      await teacherVoiceEngine.unlockAudio();
      hasStartedCustomTopicRef.current = true;
      setTutorBusyAction('quiz');
      setBannerNotice(null);
      setVivaSession(null);
      setActiveDrawer(null);
      setCameraPreset('classroom');
      setRobotState('THINKING');
      setRobotEmotion('thinking');
      setActiveActionLabel(
        language === 'Hindi' ? 'ब्लैकबोर्ड क्विज़ तैयार हो रहा है...' : 'Preparing Blackboard Quiz...'
      );

      try {
        const res = await fetch('/api/tutor/quiz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: params.topic,
            subject: params.subject,
            source: params.source,
            gradeLevel,
            language,
            count: params.count || 5,
            subtopics: params.subtopics,
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || 'Could not generate quiz.');
        }
        const data = (await res.json()) as {
          quizTitle: string;
          questions: TutorQuizQuestion[];
        };
        const session: InteractiveQuizSession = {
          id: `quiz_${Date.now()}`,
          title: data.quizTitle,
          subject: params.subject,
          source: params.source,
          chapterId: params.chapterId,
          questions: data.questions,
          currentIndex: 0,
          score: 0,
          streak: 0,
          bestStreak: 0,
          selectedIndex: null,
          revealed: false,
          answers: [],
          finished: false,
        };
        setQuizSession(session);
        renderQuizQuestionOnBoard(session.title, session.questions[0], 0, session.questions.length);
      } catch (err) {
        setRobotState('IDLE');
        setBannerNotice(err instanceof Error ? err.message : 'Quiz generation failed.');
      } finally {
        setTutorBusyAction(null);
      }
    },
    [gradeLevel, language, renderQuizQuestionOnBoard]
  );

  const triggerStreakCelebration = useCallback(
    (streakCount: number, isVictory = false, pctScore = 100) => {
      const isHi = language === 'Hindi';
      if (!voiceMuted) {
        playQuizSoundEffect(isVictory ? 'perfect_finish' : 'high_streak', streakCount);
      }

      const tierTitle = isVictory
        ? isHi
          ? `क्विज़ चैंपियन! ${pctScore}% स्कोर · ${streakCount}x बेस्ट स्ट्रीक!`
          : `QUIZ CHAMPION! ${pctScore}% Score · ${streakCount}x Best Streak!`
        : streakCount >= 5
        ? isHi
          ? `${streakCount}x अजेय मेगा स्ट्रीक! · UNSTOPPABLE!`
          : `${streakCount}x UNSTOPPABLE MEGA STREAK!`
        : streakCount === 4
        ? isHi
          ? `${streakCount}x सुपर स्ट्रीक धमाका! · ON FIRE!`
          : `${streakCount}x SUPER STREAK ON FIRE!`
        : isHi
        ? `${streakCount}x हाई स्ट्रीक हैट्रिक! · HIGH STREAK!`
        : `${streakCount}x HIGH STREAK HAT-TRICK!`;

      const subtitle = isVictory
        ? isHi
          ? `प्रोफेसर नोवा को आप पर गर्व है, ${displayName}! शानदार प्रदर्शन!`
          : `Professor Nova is proud of you, ${displayName}! Stellar blackboard mastery!`
        : isHi
        ? `लगातार ${streakCount} बिल्कुल सही उत्तर! ऐसे ही आगे बढ़ते रहें, ${displayName}!`
        : `${streakCount} correct answers in a row on the blackboard! Keep going, ${displayName}!`;

      setCelebrationEvent({
        id: Date.now() + Math.floor(Math.random() * 1000),
        streak: Math.max(3, streakCount),
        title: tierTitle,
        subtitle,
        soundLabel: isHi ? 'उत्सव साउंड' : 'Fanfare SFX',
        variant: isVictory ? 'victory' : 'streak',
      });
    },
    [displayName, language, voiceMuted]
  );

  const handleSelectQuizChoice = useCallback(
    (choiceIndex: number) => {
      if (!quizSession || quizSession.revealed || quizSession.finished) return;
      const currentQ = quizSession.questions[quizSession.currentIndex];
      if (!currentQ) return;
      const isCorrect = choiceIndex === currentQ.correctIndex;
      const nextStreak = isCorrect ? quizSession.streak + 1 : 0;
      const nextBestStreak = Math.max(quizSession.bestStreak, nextStreak);
      const nextScore = quizSession.score + (isCorrect ? 1 : 0);

      setQuizSession({
        ...quizSession,
        selectedIndex: choiceIndex,
        revealed: true,
        score: nextScore,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        answers: [
          ...quizSession.answers,
          {
            questionIndex: quizSession.currentIndex,
            chosenIndex: choiceIndex,
            correct: isCorrect,
            topicTag: currentQ.topicTag,
          },
        ],
      });

      setGkStats((prev) => ({
        ...prev,
        bestStreak: Math.max(prev.bestStreak, nextBestStreak),
        totalCorrect: prev.totalCorrect + (isCorrect ? 1 : 0),
        totalAnswered: prev.totalAnswered + 1,
      }));

      // Procedural Web Audio sound effects & celebratory confetti burst on high streaks (>= 3)
      if (isCorrect) {
        if (nextStreak >= 3) {
          triggerStreakCelebration(nextStreak, false);
        } else if (!voiceMuted) {
          playQuizSoundEffect('correct', nextStreak);
        }
      } else {
        if (!voiceMuted) {
          playQuizSoundEffect('wrong', 0);
        }
        recordWeakTopic({
          topic: currentQ.topicTag,
          subject: quizSession.subject,
          source: 'quiz',
          score: 40,
          reason: `Missed quiz question: "${currentQ.question.slice(0, 120)}"`,
        });
      }

      const streakPraiseHi =
        nextStreak >= 3
          ? ` अद्भुत! लगातार ${nextStreak} सही उत्तर — हाई स्ट्रीक!`
          : '';
      const streakPraiseEn =
        nextStreak >= 3
          ? ` Amazing ${nextStreak}x high streak in a row!`
          : '';

      const praise = isCorrect
        ? language === 'Hindi'
          ? `शाबाश ${displayName}! बिल्कुल सही उत्तर!${streakPraiseHi} ${currentQ.explanation}`
          : `Brilliant ${displayName}! Correct answer!${streakPraiseEn} ${currentQ.explanation}`
        : language === 'Hindi'
        ? `कोई बात नहीं ${displayName}, सही उत्तर है "${currentQ.choices[currentQ.correctIndex]}". ${currentQ.explanation}`
        : `Nice try ${displayName}! The right answer is "${currentQ.choices[currentQ.correctIndex]}". ${currentQ.explanation}`;

      sceneHandleRef.current?.applyWhiteboardAction({
        type: 'WRITE_FORMULA',
        text: (
          nextStreak >= 3
            ? `★ ${nextStreak}x HIGH STREAK! ✓ ${currentQ.choices[currentQ.correctIndex]}`
            : `${isCorrect ? '✓ CORRECT' : '✗ ANS'}: ${currentQ.choices[currentQ.correctIndex]}`
        ).slice(0, 68),
        color: isCorrect ? (nextStreak >= 3 ? 'amber' : 'emerald') : 'crimson',
        emphasis: 'formula',
        robotGesture: isCorrect ? 'celebrate' : 'point_board',
      });
      void speakUtterance(
        praise,
        language,
        isCorrect ? 'CELEBRATING' : 'EXPLAINING',
        isCorrect ? 'celebrating' : 'encouraging'
      );
    },
    [
      displayName,
      language,
      quizSession,
      recordWeakTopic,
      speakUtterance,
      triggerStreakCelebration,
      voiceMuted,
    ]
  );

  const handleNextQuizQuestion = useCallback(() => {
    if (!quizSession) return;
    const nextIdx = quizSession.currentIndex + 1;
    if (nextIdx >= quizSession.questions.length) {
      const pct = Math.round((quizSession.score / quizSession.questions.length) * 100);
      setQuizSession({ ...quizSession, finished: true });
      setGkStats((prev) => ({ ...prev, quizzesCompleted: prev.quizzesCompleted + 1 }));

      if (pct >= 80 || quizSession.bestStreak >= 3) {
        triggerStreakCelebration(Math.max(3, quizSession.bestStreak), true, pct);
      }

      if (quizSession.chapterId && activeSyllabusId) {
        mutateSyllabus(activeSyllabusId, (s) => ({
          ...s,
          chapters: s.chapters.map((c) =>
            c.id === quizSession.chapterId
              ? {
                  ...c,
                  masteryScore: pct,
                  status: pct >= 75 ? 'mastered' : 'needs_revision',
                }
              : c
          ),
        }));
      }

      const closingSpeech =
        language === 'Hindi'
          ? `बहुत बढ़िया ${displayName}! आपने क्विज़ में ${quizSession.questions.length} में से ${quizSession.score} सही उत्तर दिए (${pct}%)।`
          : `Well done ${displayName}! You scored ${quizSession.score} out of ${quizSession.questions.length} (${pct}%) on the blackboard quiz!`;
      void speakUtterance(
        closingSpeech,
        language,
        pct >= 75 ? 'CELEBRATING' : 'SPEAKING',
        pct >= 75 ? 'celebrating' : 'encouraging'
      );
      return;
    }

    const updated: InteractiveQuizSession = {
      ...quizSession,
      currentIndex: nextIdx,
      selectedIndex: null,
      revealed: false,
    };
    setQuizSession(updated);
    renderQuizQuestionOnBoard(
      updated.title,
      updated.questions[nextIdx],
      nextIdx,
      updated.questions.length
    );
  }, [
    activeSyllabusId,
    displayName,
    language,
    mutateSyllabus,
    quizSession,
    renderQuizQuestionOnBoard,
    speakUtterance,
    triggerStreakCelebration,
  ]);

  // Voice Oral Exam / Viva Mode
  const fetchAndAskVivaQuestion = useCallback(
    async (
      baseSession: VivaSessionState,
      questionNumber: number,
      previousQuestions: string[]
    ) => {
      setVivaSession({
        ...baseSession,
        currentQuestionNumber: questionNumber,
        loadingQuestion: true,
        latestEvaluation: null,
      });
      setRobotState('THINKING');
      setRobotEmotion('thinking');

      try {
        const res = await fetch('/api/tutor/viva/question', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: baseSession.topic,
            subject: baseSession.subject,
            gradeLevel,
            language,
            questionNumber,
            totalQuestions: baseSession.totalQuestions,
            previousQuestions,
            syllabusContext: activeSyllabusContext,
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || 'Could not generate Viva question.');
        }
        const data = (await res.json()) as {
          question: string;
          boardPrompt: string;
          hint: string;
        };

        setVivaSession((prev) =>
          prev
            ? {
                ...prev,
                currentQuestionNumber: questionNumber,
                currentQuestion: data.question,
                currentHint: data.hint,
                loadingQuestion: false,
                latestEvaluation: null,
              }
            : null
        );

        sceneHandleRef.current?.applyWhiteboardAction({
          type: 'CLEAR_BOARD',
          title: `Oral Viva (${questionNumber}/${baseSession.totalQuestions}) · ${baseSession.topic.slice(0, 28)}`,
          clearBoard: true,
          robotGesture: 'write_board',
        });
        sceneHandleRef.current?.applyWhiteboardAction({
          type: 'WRITE_TEXT',
          text: data.boardPrompt,
          color: 'amber',
          emphasis: 'step',
          robotGesture: 'point_board',
        });

        await speakUtterance(data.question, language, 'SPEAKING', 'curious');
        setRobotState('LISTENING');
        setRobotEmotion('curious');
      } catch (err) {
        setVivaSession(null);
        setRobotState('IDLE');
        setBannerNotice(err instanceof Error ? err.message : 'Viva session failed.');
      }
    },
    [activeSyllabusContext, gradeLevel, language, speakUtterance]
  );

  const handleStartViva = useCallback(
    async (params: { topic: string; subject: string; chapterId?: string }) => {
      await teacherVoiceEngine.unlockAudio();
      hasStartedCustomTopicRef.current = true;
      setQuizSession(null);
      setActiveDrawer(null);
      setCameraPreset('classroom');
      const freshSession: VivaSessionState = {
        id: `viva_${Date.now()}`,
        topic: params.topic,
        subject: params.subject,
        chapterId: params.chapterId,
        totalQuestions: 3,
        currentQuestionNumber: 1,
        currentQuestion: '',
        currentHint: '',
        loadingQuestion: true,
        evaluatingAnswer: false,
        latestEvaluation: null,
        results: [],
        finished: false,
      };
      await fetchAndAskVivaQuestion(freshSession, 1, []);
    },
    [fetchAndAskVivaQuestion]
  );

  const handleSubmitVivaAnswer = useCallback(
    async (answerText: string) => {
      const current = vivaSessionRef.current;
      if (!current || current.finished || current.evaluatingAnswer) return;
      setVivaSession((prev) => (prev ? { ...prev, evaluatingAnswer: true } : null));
      setRobotState('THINKING');
      setRobotEmotion('thinking');
      setSubtitleText(`${displayName}: "${answerText}"`);

      try {
        const res = await fetch('/api/tutor/viva/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: current.topic,
            subject: current.subject,
            gradeLevel,
            language,
            studentName: displayName,
            question: current.currentQuestion,
            studentAnswer: answerText,
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || 'Could not evaluate oral answer.');
        }
        const evalRes = (await res.json()) as VivaQuestionEvaluation;

        setVivaSession((prev) =>
          prev
            ? {
                ...prev,
                evaluatingAnswer: false,
                latestEvaluation: evalRes,
                results: [...prev.results, evalRes],
              }
            : null
        );

        if (evalRes.score < 70) {
          recordWeakTopic({
            topic: current.topic,
            subject: current.subject,
            source: 'viva',
            score: evalRes.score,
            reason:
              evalRes.missingKeywords.length > 0
                ? `Viva missed key terms: ${evalRes.missingKeywords.join(', ')}`
                : `Viva oral score was ${evalRes.score}% on "${current.currentQuestion.slice(0, 90)}"`,
          });
        }

        if (evalRes.boardActions?.length) {
          void runActionSequence(evalRes.boardActions, language);
        } else {
          void speakUtterance(
            evalRes.spokenFeedback,
            language,
            evalRes.score >= 85 ? 'CELEBRATING' : 'EXPLAINING',
            evalRes.score >= 85 ? 'celebrating' : 'encouraging'
          );
        }
      } catch (err) {
        setVivaSession((prev) => (prev ? { ...prev, evaluatingAnswer: false } : null));
        setRobotState('IDLE');
        setBannerNotice(err instanceof Error ? err.message : 'Viva evaluation failed.');
      }
    },
    [displayName, gradeLevel, language, recordWeakTopic, runActionSequence, speakUtterance]
  );

  useEffect(() => {
    submitVivaAnswerRef.current = (ans: string) => {
      void handleSubmitVivaAnswer(ans);
    };
  }, [handleSubmitVivaAnswer]);

  const handleNextVivaQuestion = useCallback(() => {
    if (!vivaSession) return;
    if (vivaSession.currentQuestionNumber >= vivaSession.totalQuestions) {
      const avg =
        vivaSession.results.length > 0
          ? Math.round(
              vivaSession.results.reduce((s, r) => s + r.score, 0) / vivaSession.results.length
            )
          : 0;
      setVivaSession({ ...vivaSession, finished: true });
      if (vivaSession.chapterId && activeSyllabusId) {
        mutateSyllabus(activeSyllabusId, (s) => ({
          ...s,
          chapters: s.chapters.map((c) =>
            c.id === vivaSession.chapterId
              ? {
                  ...c,
                  masteryScore: avg,
                  status: avg >= 75 ? 'mastered' : 'needs_revision',
                }
              : c
          ),
        }));
      }
      return;
    }
    const prevQs = vivaSession.results.map((r) => r.question);
    void fetchAndAskVivaQuestion(vivaSession, vivaSession.currentQuestionNumber + 1, prevQs);
  }, [activeSyllabusId, fetchAndAskVivaQuestion, mutateSyllabus, vivaSession]);

  const handleGenerateStudySheet = useCallback(
    async (params: {
      topic: string;
      subject: string;
      subtopics?: string[];
      weakPoints?: string[];
    }) => {
      setTutorBusyAction('sheet');
      setBannerNotice(null);
      try {
        const res = await fetch('/api/tutor/study-sheet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: params.topic,
            subject: params.subject,
            gradeLevel,
            language,
            subtopics: params.subtopics,
            weakPoints: params.weakPoints,
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || 'Could not generate study sheet.');
        }
        const docData = (await res.json()) as StudySheetDocument;
        setStudySheet(docData);
      } catch (err) {
        setBannerNotice(err instanceof Error ? err.message : 'Study sheet generation failed.');
      } finally {
        setTutorBusyAction(null);
      }
    },
    [gradeLevel, language]
  );

  // ============================================================================
  // Government Exam Prep Hub Handlers (Flexible Modes + Timed Negative-Marking Mock)
  // ============================================================================

  const handleTeachGovtTopic = useCallback(
    (params: {
      examName: string;
      subjectLabel: string;
      topic: string;
      mode: 'tricks' | 'pyq' | 'concept';
    }) => {
      setActiveDrawer(null);
      setCameraPreset('classroom');
      const isHi = language === 'Hindi';
      const prompt =
        params.mode === 'tricks'
          ? isHi
            ? `${params.examName} (${params.subjectLabel}) परीक्षा के लिए "${params.topic}" को ब्लैकबोर्ड पर सबसे तेज़ शॉर्टकट ट्रिक्स (shortcut tricks), फॉर्मूला शॉर्टकट और 2 उदाहरणों के साथ आसान हिंदी में समझाइए।`
            : `Teach "${params.topic}" for ${params.examName} (${params.subjectLabel}) on the chalk blackboard focusing on the fastest exam shortcut tricks, formulas, and 2 quick solved examples.`
          : params.mode === 'pyq'
          ? isHi
            ? `${params.examName} (${params.subjectLabel}) के पिछले वर्षों के पैटर्न (PYQ) के आधार पर "${params.topic}" से एक-एक करके प्रश्न पूछिए। अभी प्रश्न 1 ब्लैकबोर्ड पर लिखिए और मेरे जवाब का इंतज़ार कीजिए।`
            : `Start a PYQ-style practice drill for ${params.examName} (${params.subjectLabel}) on "${params.topic}". Write Question 1 with 4 options on the blackboard and wait for my answer.`
          : isHi
          ? `${params.examName} (${params.subjectLabel}) की तैयारी के लिए "${params.topic}" को बिल्कुल बेसिक (zero level) से स्टेप-बाय-स्टेप ब्लैकबोर्ड पर समझाइए।`
          : `Teach "${params.topic}" for ${params.examName} (${params.subjectLabel}) strictly from basics step-by-step on the chalk blackboard with a clear example.`;
      void askProfessorNova(prompt, false);
    },
    [askProfessorNova, language]
  );

  const handleStartGovtMock = useCallback((payload: StartGovtMockPayload) => {
    setActiveDrawer(null);
    setGovtMockConfig(payload);
    setGovtMockOpen(true);
  }, []);

  const bumpGovtStreak = useCallback((prev: GovtExamPlan): { streakCount: number; lastActiveDate: string } => {
    const today = getLocalIsoDate();
    if (prev.lastActiveDate === today && prev.streakCount > 0) {
      return { streakCount: prev.streakCount, lastActiveDate: today };
    }
    const yesterdayObj = new Date();
    yesterdayObj.setDate(yesterdayObj.getDate() - 1);
    const yesterday = getLocalIsoDate(yesterdayObj);
    const nextStreak = prev.lastActiveDate === yesterday ? prev.streakCount + 1 : 1;
    return { streakCount: nextStreak, lastActiveDate: today };
  }, []);

  const handleUpdateGovtExamPlan = useCallback(
    (updater: (prev: GovtExamPlan) => GovtExamPlan) => {
      govtPlanDirtyRef.current = true;
      setGovtExamPlan((prev) => updater(prev));
    },
    []
  );

  const handleToggleGovtDailyTask = useCallback(
    (taskId: string) => {
      govtPlanDirtyRef.current = true;
      setGovtExamPlan((prev) => {
        const nextTasks = prev.tasks.map((t) =>
          t.id === taskId ? { ...t, done: !t.done } : t
        );
        const becameDone = nextTasks.some((t) => t.id === taskId && t.done);
        const streakPatch = becameDone ? bumpGovtStreak(prev) : {};
        return {
          ...prev,
          ...streakPatch,
          tasks: nextTasks,
          updatedAtMs: Date.now(),
        };
      });
    },
    [bumpGovtStreak]
  );

  const handleAddGovtDailyTask = useCallback((title: string, subjectTag: string) => {
    govtPlanDirtyRef.current = true;
    setGovtExamPlan((prev) => ({
      ...prev,
      tasks: [
        ...prev.tasks.slice(0, 11),
        {
          id: `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          title: title.slice(0, 120),
          subjectTag: subjectTag.slice(0, 40),
          done: false,
        },
      ],
      updatedAtMs: Date.now(),
    }));
  }, []);

  const handleDeleteGovtDailyTask = useCallback((taskId: string) => {
    govtPlanDirtyRef.current = true;
    setGovtExamPlan((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
      updatedAtMs: Date.now(),
    }));
  }, []);

  const handleResetGovtDefaultTasks = useCallback(
    (examShortName: string) => {
      govtPlanDirtyRef.current = true;
      setGovtExamPlan((prev) => ({
        ...prev,
        tasks: createDefaultGovtDailyTasks(examShortName, language === 'Hindi'),
        updatedAtMs: Date.now(),
      }));
    },
    [language]
  );

  const handleSaveGovtMistake = useCallback((item: GovtMistakeItem) => {
    setGovtMistakeBook((prev) => {
      const exists = prev.some((m) => m.question.trim() === item.question.trim());
      if (exists) return prev;
      return [item, ...prev.slice(0, 39)];
    });
  }, []);

  const handleToggleGovtMistakeMastered = useCallback((mistakeId: string) => {
    setGovtMistakeBook((prev) =>
      prev.map((m) => (m.id === mistakeId ? { ...m, mastered: !m.mastered } : m))
    );
  }, []);

  const handleDeleteGovtMistake = useCallback((mistakeId: string) => {
    setGovtMistakeBook((prev) => prev.filter((m) => m.id !== mistakeId));
  }, []);

  const handleAskGovtMistakeOnBoard = useCallback(
    (mistake: GovtMistakeItem) => {
      setActiveDrawer(null);
      setCameraPreset('classroom');
      const isHi = language === 'Hindi';
      const prompt = isHi
        ? `${mistake.examName} (${mistake.subjectTag}) के इस सवाल को शॉर्टकट ट्रिक के साथ ब्लैकबोर्ड पर दोबारा समझाइए: "${mistake.question}" (सही उत्तर: ${mistake.choices[mistake.correctIndex]})`
        : `Re-teach this ${mistake.examName} (${mistake.subjectTag}) question on the blackboard with a clear shortcut trick: "${mistake.question}" (Correct answer: ${mistake.choices[mistake.correctIndex]})`;
      void askProfessorNova(prompt, false);
    },
    [askProfessorNova, language]
  );

  const handleDeleteGovtMockHistory = useCallback(
    (mockId: string) => {
      setGovtMockHistory((prev) => prev.filter((item) => item.id !== mockId));
      if (user) {
        void deleteGovtExamMockFromCloud(mockId).catch(() => {});
      }
    },
    [user]
  );

  const handleRefreshGovtLeaderboard = useCallback(
    (examFilter: string) => {
      if (!user) return;
      setGovtLeaderboardLoading(true);
      void fetchGovtLeaderboard(examFilter)
        .then((rows) => setGovtLeaderboard(rows))
        .catch(() => setGovtLeaderboard([]))
        .finally(() => setGovtLeaderboardLoading(false));
    },
    [user]
  );

  const handleGovtMockComplete = useCallback(
    (
      result: GovtMockHistoryItem,
      wrongTopics: string[],
      wrongQuestions: GovtMistakeItem[]
    ) => {
      const nextHistory = [result, ...govtMockHistory.slice(0, 29)];
      setGovtMockHistory(nextHistory);
      const streakPatch = bumpGovtStreak(govtExamPlan);
      if (user) {
        void saveGovtExamMockToCloud(user.uid, result).catch(() => {});
        const preset = GOVT_EXAM_PRESETS.find((p) => p.id === govtExamPlan.targetExamId);
        const examShortName =
          govtExamPlan.targetExamId === 'custom'
            ? govtExamPlan.customExamName.trim().slice(0, 24) || 'Custom'
            : preset?.shortName || 'SSC';
        const bestMock = nextHistory.reduce(
          (best, item) => (item.accuracyPct >= best.accuracyPct ? item : best),
          result
        );
        void publishGovtLeaderboardEntry(user.uid, {
          displayName: displayName || user.displayName || 'Aspirant',
          examShortName,
          bestAccuracyPct: bestMock.accuracyPct,
          totalMocks: nextHistory.length,
          streakCount: streakPatch.streakCount,
          bestNetScore: bestMock.netScore,
          bestMaxScore: bestMock.maxScore,
        }).catch(() => {});
      }
      govtPlanDirtyRef.current = true;
      setGovtExamPlan((prev) => ({
        ...prev,
        ...streakPatch,
        updatedAtMs: Date.now(),
      }));
      if (wrongQuestions.length > 0) {
        setGovtMistakeBook((prev) => {
          const seen = new Set(prev.map((m) => m.question.trim()));
          const fresh = wrongQuestions.filter((q) => !seen.has(q.question.trim()));
          return [...fresh, ...prev].slice(0, 40);
        });
      }
      if (result.accuracyPct >= 80) {
        const isHi = language === 'Hindi';
        setCelebrationEvent({
          id: Date.now(),
          streak: Math.max(3, result.correct),
          title: isHi ? `${result.examName} मॉक टेस्ट शानदार!` : `${result.examName} Mock Mastered!`,
          subtitle: `${result.netScore}/${result.maxScore} · ${result.accuracyPct}% ${isHi ? 'सटीकता' : 'Accuracy'}`,
          soundLabel: isHi ? 'उत्सव साउंड' : 'Fanfare SFX',
          variant: 'victory',
        });
      }
      wrongTopics.slice(0, 3).forEach((tag) => {
        recordWeakTopic({
          topic: `${tag} (${result.examName})`,
          subject: result.subjectLabel,
          source: 'quiz',
          score: result.accuracyPct,
          reason: `Missed during ${result.examName} timed mock (${result.correct}✓ / ${result.wrong}✗).`,
        });
      });
    },
    [bumpGovtStreak, displayName, govtExamPlan, govtMockHistory, language, recordWeakTopic, user]
  );

  const handleStartGovtDailyPlan = useCallback(
    (params: {
      examName: string;
      dailyHours: string;
      targetWeeks: string;
      weakSubject?: string;
    }) => {
      setActiveDrawer(null);
      setCameraPreset('classroom');
      const isHi = language === 'Hindi';
      const weakNote = params.weakSubject
        ? isHi
          ? ` मेरा कमज़ोर विषय "${params.weakSubject}" है, इसे अतिरिक्त समय दीजिए।`
          : ` Give extra focus to my weakest area: "${params.weakSubject}".`
        : '';
      const prompt = isHi
        ? `${params.examName} परीक्षा के लिए मेरे पास रोज़ ${params.dailyHours} हैं और परीक्षा ${params.targetWeeks} में है।${weakNote} ब्लैकबोर्ड पर एक स्पष्ट दैनिक टाइमटेबल (daily study plan) और साप्ताहिक रिवीज़न व मॉक टेस्ट रणनीति बनाइए।`
        : `Build a clean, realistic daily study timetable on the blackboard for ${params.examName}. I can study ${params.dailyHours} per day and my target exam is in ${params.targetWeeks}.${weakNote} Include revision and mock test slots.`;
      void askProfessorNova(prompt, false);
    },
    [askProfessorNova, language]
  );

  const handleStartGovtInterview = useCallback(
    (params: { examName: string; topic: string }) => {
      void handleStartViva({
        topic: params.topic,
        subject: `${params.examName} Interview`,
      });
    },
    [handleStartViva]
  );

  const handleGenerateGovtCheatSheet = useCallback(
    (params: { examName: string; subjectLabel: string; topic: string }) => {
      void handleGenerateStudySheet({
        topic: params.topic,
        subject: `${params.examName} · ${params.subjectLabel}`,
      });
    },
    [handleGenerateStudySheet]
  );

  const handleTeachCurrentAffairsItem = useCallback(
    (params: { examName: string; headline: string; summary: string; examTip: string }) => {
      setActiveDrawer(null);
      setCameraPreset('classroom');
      const isHi = language === 'Hindi';
      const prompt = isHi
        ? `${params.examName} Current Affairs के लिए इस खबर को ब्लैकबोर्ड पर मुख्य बिंदुओं और जुड़े Static GK के साथ समझाइए: "${params.headline}". विवरण: ${params.summary}. Exam Tip: ${params.examTip}`
        : `Explain this ${params.examName} Current Affairs update on the blackboard with key facts and linked static GK: "${params.headline}". Summary: ${params.summary}. Exam Tip: ${params.examTip}`;
      void askProfessorNova(prompt, false);
    },
    [askProfessorNova, language]
  );

  const handleQuizCurrentAffairs = useCallback(
    (params: { examName: string; capsuleSummary: string }) => {
      setActiveDrawer(null);
      setCameraPreset('classroom');
      void handleStartTutorQuiz({
        topic: `Current Affairs (${params.examName}): ${params.capsuleSummary.slice(0, 90)}`,
        subject: 'Current Affairs',
        source: 'gk',
        count: 5,
      });
    },
    [handleStartTutorQuiz]
  );

  const handleTeachGkTopic = useCallback(
    (card: GkTopicCard) => {
      setActiveDrawer(null);
      setQuizSession(null);
      setVivaSession(null);
      setCameraPreset('classroom');
      void askProfessorNova(language === 'Hindi' ? card.promptHi : card.prompt, false);
    },
    [askProfessorNova, language]
  );

  const handleReviseWeakTopic = useCallback(
    (record: WeakTopicRecord) => {
      setActiveDrawer(null);
      setQuizSession(null);
      setVivaSession(null);
      setTeachingMode('REVISION');
      setCameraPreset('classroom');
      const prompt =
        language === 'Hindi'
          ? `मुझे "${record.topic}" (${record.subject}) में कठिनाई आई (${record.reason})। कृपया इसे ब्लैकबोर्ड पर एकदम सरल उदाहरण, आसान ट्रिक और मुख्य सूत्र के साथ दोबारा समझाइए।`
          : `I struggled with "${record.topic}" (${record.subject}) because: ${record.reason}. Please teach a super clear remedial breakdown on the chalk blackboard with a memory trick and example.`;
      void askProfessorNova(prompt, false);
    },
    [askProfessorNova, language]
  );

  const handleResolveWeakTopic = useCallback(
    (weakTopicId: string) => {
      setWeakTopics((prev) =>
        prev.map((w) => (w.id === weakTopicId ? { ...w, resolved: true, score: 100 } : w))
      );
      if (user) {
        void updateWeakTopicResolvedInCloud(weakTopicId, true, 100).catch(() => {});
      }
    },
    [user]
  );

  const ui = getBilingualLabels(language);
  const myParticipant = roomState?.participants.find((p) => p.clientId === clientId);
  const isHandRaised = Boolean(myParticipant?.handRaised);
  const activeQuiz = roomState?.activeQuiz || null;
  const myQuizVote = activeQuiz ? activeQuiz.votes[clientId] : undefined;

  const showIntroBoard =
    homeViewMode === 'board' &&
    !liveTeacher.isLive &&
    !handsFreeFaceToFace &&
    !activeHomeworkSeq &&
    !quizSession &&
    !vivaSession &&
    !leftSidebarOpen &&
    !rightSidebarOpen &&
    activeDrawer === null;

  return (
    <div className="relative h-dvh w-full max-w-full overflow-hidden bg-[#0e1f1b] select-none">
      {/* 1. Lazy-Loaded Full-Viewport 3D Sunlit Architectural Studio & Living Professor Nova */}
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center bg-[#182723] text-stone-100">
            <div className="flex items-center gap-3 rounded-xl border border-[#2d4a42] bg-[#132420] px-5 py-3.5 text-sm">
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
              <span>
                {language === 'Hindi'
                  ? '3D स्टूडियो क्लासरूम और प्रोफेसर नोवा तैयार हो रहे हैं...'
                  : 'Preparing 3D Classroom & Professor Nova...'}
              </span>
            </div>
          </div>
        }
      >
        <LazyClassroomScene3D
          cameraPreset={cameraPreset}
          onCameraPresetChange={setCameraPreset}
          qualityTier={qualityTier}
          boardColorTheme={boardColorTheme}
          robotState={robotState}
          robotEmotion={robotEmotion}
          isSpeaking={isSpeaking}
          studentSpeaking={
            liveTeacher.isStudentSpeaking || (handsFreeFaceToFace && speechDetected)
          }
          activeSubject={autonomousSession.subject || sessionMemory.subject || undefined}
          audioAmplitudeRef={audioAmplitudeRef}
          sceneHandleRef={sceneHandleRef}
          splitBoardActive={showIntroBoard}
          initialLanguage={language}
          onInspect3DObject={handleInspect3DObject}
          onBoardStateChange={setLiveBoardData}
        />
      </Suspense>

      {/* 1B. Instant-Load Unified Intro Smart Board beside Live 3D Professor Nova */}
      {showIntroBoard && (
        <UnifiedIntroBoard
          studentName={studentRegistration?.studentName || displayName}
          gradeLevel={gradeLevel}
          language={language}
          govtExamPlan={govtExamPlan}
          govtMockHistory={govtMockHistory}
          govtSpeedGymBest={govtSpeedGymBest}
          activeSyllabusContext={activeSyllabusContext}
          homeworkHistoryCount={homeworkHistory.length}
          gkStats={gkStats}
          stats={stats}
          weakTopics={weakTopics}
          busyAction={tutorBusyAction}
          introHasStartedSpeaking={introHasStartedSpeaking}
          autoplayNeedsTap={autoplayNeedsTap}
          isSpeaking={isSpeaking}
          voiceMuted={voiceMuted}
          subtitleText={subtitleText}
          isRecording={isRecording}
          isTranscribing={isTranscribing}
          liveTranscript={liveTranscript}
          hasStudentId={Boolean(studentRegistration)}
          onEnterFullClass={() => {
            setHomeViewMode('classroom');
            setCameraPreset('classroom');
          }}
          onAskQuestion={(text) => {
            setHomeViewMode('classroom');
            setCameraPreset('classroom');
            void askProfessorNova(text, false);
          }}
          onToggleBoardMic={() => {
            teacherVoiceEngine.unlockAudioSync();
            if (voiceMuted) setVoiceMuted(false);
            if (isRecording) {
              stopRecording();
            } else if (!isTranscribing && !isThinking) {
              void startRecording();
            }
          }}
          onToggleFaceToFace={() => {
            setHomeViewMode('classroom');
            handleToggleFaceToFace();
          }}
          onStartIntroVoice={() => {
            teacherVoiceEngine.unlockAudioSync();
            setAutoplayNeedsTap(false);
            void playOpeningWelcome(undefined, true);
          }}
          onSkipIntroVoice={() => {
            teacherVoiceEngine.stop();
            setAutoplayNeedsTap(false);
            setVoiceMuted(true);
            setIntroHasStartedSpeaking(true);
          }}
          onToggleMute={() => setVoiceMuted((prev) => !prev)}
          onReplayWelcome={() => {
            teacherVoiceEngine.unlockAudioSync();
            setAutoplayNeedsTap(false);
            void playOpeningWelcome(undefined, true);
          }}
          onLanguageChange={handleLanguageSwitch}
          onGradeChange={(nextGrade) => {
            setGradeLevel(nextGrade);
            setAutonomousSession((prev) => ({ ...prev, gradeLevel: nextGrade }));
            if (user) {
              void updateStudentPreferences(user.uid, {
                displayName,
                gradeLevel: nextGrade,
                preferredLanguage: language,
              });
            }
          }}
          onTargetExamChange={(examId) => {
            const preset = GOVT_EXAM_PRESETS.find((p) => p.id === examId);
            handleUpdateGovtExamPlan((prev) => ({
              ...prev,
              targetExamId: examId,
              tasks: preset
                ? createDefaultGovtDailyTasks(preset.shortName, language === 'Hindi')
                : prev.tasks,
            }));
          }}
          onToggleDailyTask={handleToggleGovtDailyTask}
          onOpenGovtExams={(tab = 'teach') => {
            setGovtInitialTab(tab);
            setActiveDrawer('govt_exams');
          }}
          onStartDailyMock={() => {
            const preset = GOVT_EXAM_PRESETS.find((p) => p.id === govtExamPlan.targetExamId);
            const examName =
              govtExamPlan.targetExamId === 'custom'
                ? govtExamPlan.customExamName.trim() || 'Govt Exam'
                : preset?.shortName || 'SSC';
            const questionCount = 10;
            handleStartGovtMock({
              examId: preset?.id || govtExamPlan.targetExamId || 'ssc',
              examName,
              subjectLabel: 'Mixed Full Test',
              topic: `${examName} Mixed Practice Set`,
              questionCount,
              difficulty: 'medium',
              marksPerCorrect: preset?.marksPerCorrect ?? 2,
              negativeMark: preset?.negativeMark ?? 0.5,
              durationSec: questionCount * (preset?.defaultSecPerQuestion ?? 60),
            });
          }}
          onOpenSpeedGym={() => setGovtSpeedGymOpen(true)}
          onOpenSyllabus={() => setActiveDrawer('syllabus')}
          onOpenGkHub={() => setActiveDrawer('gk')}
          onOpenHomeworkUpload={() => setUploadHomeworkOpen(true)}
          onOpenHomeworkHistory={() => setHomeworkHistoryOpen(true)}
          onGenerateNotes={() =>
            void handleGenerateStudySheet({
              topic:
                activeSyllabusContext?.chapterTitle ||
                autonomousSession.topic ||
                sessionMemory.currentTopic ||
                'General Knowledge Essentials',
              subject:
                activeSyllabusContext?.subject ||
                autonomousSession.subject ||
                sessionMemory.subject ||
                'General Studies',
              subtopics: activeSyllabusContext?.subtopics,
            })
          }
          onOpen3DModels={() => {
            setHomeViewMode('classroom');
            setCameraPreset('classroom');
            handleInspect3DObject('globe');
          }}
          onOpenHdBoard={openHdBlackboard}
          onOpenStudentId={() => setStudentIdModalOpen(true)}
          onOpenAdmin={() => setAdminModalOpen(true)}
          onReviseWeakTopic={(wt) => {
            setHomeViewMode('classroom');
            setCameraPreset('classroom');
            handleReviseWeakTopic(wt);
          }}
        />
      )}

      {/* Optional Floating Student Self-View / Notebook Camera during Face-to-Face Live Session */}
      {liveTeacher.isLive && liveTeacher.cameraEnabled && liveTeacher.cameraStream && (
        <StudentCameraPreview
          stream={liveTeacher.cameraStream}
          facingMode={liveTeacher.cameraFacingMode}
          onFlip={() => void liveTeacher.flipCamera()}
          onClose={() => void liveTeacher.toggleCamera()}
          label={
            liveTeacher.cameraFacingMode === 'environment'
              ? language === 'Hindi'
                ? 'नोटबुक कैमरा · Live'
                : 'Notebook Cam · Live'
              : language === 'Hindi'
              ? 'आपका कैमरा · Live'
              : 'Your Camera · Live'
          }
        />
      )}

      {/* 2. Top Header: Clean 3-Zone Editorial Contract on Smart Board, Full Utility Bar in Classroom */}
      {showIntroBoard ? (
        <header className="fixed top-0 right-0 left-0 z-30 border-b border-[#27433b]/90 bg-[#0d1d19]/97 pt-[env(safe-area-inset-top)]">
          <div className="flex h-[52px] items-center justify-between gap-6 px-4 sm:px-6">
            {/* Zone 1: Single-line Wordmark */}
            <button
              type="button"
              onClick={() => {
                setActiveDrawer(null);
                setLeftSidebarOpen(false);
                setRightSidebarOpen(false);
                setHomeViewMode('board');
              }}
              className="font-display text-base font-bold tracking-tight text-stone-50 whitespace-nowrap shrink-0 transition-colors hover:text-amber-300"
            >
              GURUGYAN AI
            </button>

            {/* Zone 2: Clean Single-Line Text Navigation */}
            <nav
              aria-label="Primary sections"
              className="hidden items-center gap-6 text-sm font-medium text-[#b9c8c2] md:flex"
            >
              <button
                type="button"
                onClick={() => setHomeViewMode('board')}
                className="text-amber-300 underline decoration-amber-400/70 underline-offset-4 whitespace-nowrap shrink-0"
              >
                {language === 'Hindi' ? 'बोर्ड' : 'Board'}
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer('syllabus')}
                className="transition-colors hover:text-stone-50 whitespace-nowrap shrink-0"
              >
                {language === 'Hindi' ? 'सिलेबस' : 'Syllabus'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setGovtInitialTab('teach');
                  setActiveDrawer('govt_exams');
                }}
                className="transition-colors hover:text-stone-50 whitespace-nowrap shrink-0"
              >
                {language === 'Hindi' ? 'सरकारी परीक्षा' : 'Govt Exams'}
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer('gk')}
                className="transition-colors hover:text-stone-50 whitespace-nowrap shrink-0"
              >
                GK
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer('history')}
                className="transition-colors hover:text-stone-50 whitespace-nowrap shrink-0"
              >
                {language === 'Hindi' ? 'इतिहास' : 'History'}
              </button>
            </nav>

            {/* Zone 3: Single Primary Action */}
            <button
              type="button"
              onClick={() => {
                setHomeViewMode('classroom');
                setCameraPreset('classroom');
              }}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-amber-400 px-4 text-xs font-semibold text-stone-950 transition-colors duration-150 hover:bg-amber-300 whitespace-nowrap"
            >
              {language === 'Hindi' ? 'पूरा क्लास' : 'Full Class'}
            </button>
          </div>
        </header>
      ) : (
        <header className="pointer-events-none fixed top-0 right-0 left-0 z-30 border-b border-[#2b443d]/85 bg-[#10211c]/95 pt-[env(safe-area-inset-top)]">
          <div className="flex h-[52px] items-center justify-between gap-2 px-3 sm:px-4">
            {/* Left Collapsible Sidebar Toggle + Return to Smart Board */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setLeftSidebarOpen((prev) => !prev);
                  setRightSidebarOpen(false);
                }}
                aria-expanded={leftSidebarOpen}
                aria-label="Toggle Study Navigation Sidebar"
                className={`flex h-9 min-w-[40px] items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  leftSidebarOpen
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-[#2f4b43] bg-[#182e28] text-stone-100 hover:border-amber-400/80 hover:text-white'
                }`}
              >
                <PanelLeft className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {language === 'Hindi' ? 'विषय व नोट्स' : 'Study'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveDrawer(null);
                  setLeftSidebarOpen(false);
                  setRightSidebarOpen(false);
                  setHomeViewMode('board');
                }}
                aria-label="Return to Smart Board"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-amber-400/45 bg-[#182e28] px-2.5 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-300 hover:text-white whitespace-nowrap"
              >
                <span>{language === 'Hindi' ? 'बोर्ड' : 'Smart Board'}</span>
              </button>
            </div>

            {/* Center Brand & Subtle Active Session Line */}
            <div className="pointer-events-auto flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCameraPreset('classroom');
                  setActiveDrawer(null);
                  setLeftSidebarOpen(false);
                  setRightSidebarOpen(false);
                }}
                className="flex flex-col items-center text-center leading-tight"
              >
                <span className="font-display text-xs font-bold tracking-tight text-white whitespace-nowrap sm:text-sm">
                  GURUGYAN AI
                </span>
                <span className="hidden text-[9px] font-semibold tracking-[0.12em] text-amber-300/90 uppercase whitespace-nowrap sm:inline">
                  SMART BANO, SEEKHTE RAHO!
                </span>
              </button>
              {autonomousSession.mode !== 'idle' && autonomousSession.totalQuestions > 0 && (
                <span className="hidden truncate text-xs font-medium text-amber-300 md:inline">
                  · {autonomousSession.subject} · Q{autonomousSession.currentQuestionNumber}/
                  {autonomousSession.totalQuestions} · Score {autonomousSession.score}
                </span>
              )}
            </div>

            {/* Right Controls: Student ID + Admin + Face-to-Face + HD Board + Right Sidebar Toggle */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStudentIdModalOpen(true)}
                aria-label="Open Student ID Registration"
                className={`flex h-9 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors whitespace-nowrap sm:px-2.5 ${
                  studentRegistration
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                    : 'border-amber-500/45 bg-[#182e28] text-amber-200 hover:border-amber-400 hover:text-white'
                }`}
              >
                <IdCard className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">
                  {studentRegistration
                    ? `ID: ${studentRegistration.studentName.split(' ')[0].slice(0, 10)}`
                    : 'Student ID'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                aria-label="Open Admin Portal"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-[#2f4b43] bg-[#182e28] px-2 text-xs font-semibold text-stone-100 transition-colors hover:border-amber-400 hover:text-amber-200 whitespace-nowrap sm:px-2.5"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden lg:inline">Admin</span>
              </button>

              <button
                type="button"
                onClick={handleToggleFaceToFace}
                aria-label={
                  liveTeacher.isLive || handsFreeFaceToFace
                    ? 'End Face-to-Face Talk'
                    : 'Start Face-to-Face Human Talk with Professor Nova'
                }
                className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  liveTeacher.isLive || handsFreeFaceToFace
                    ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
                    : 'border-amber-400/60 bg-amber-500/20 text-amber-100 hover:border-amber-300 hover:bg-amber-500/30'
                }`}
              >
                {liveTeacher.isLive || handsFreeFaceToFace ? (
                  <PhoneOff className="h-3.5 w-3.5" />
                ) : (
                  <Video className="h-3.5 w-3.5" />
                )}
                <span className="hidden md:inline">
                  {liveTeacher.isLive || handsFreeFaceToFace
                    ? language === 'Hindi'
                      ? 'कॉल बंद'
                      : 'End Call'
                    : language === 'Hindi'
                    ? 'आमने-सामने'
                    : 'Face-to-Face'}
                </span>
              </button>

              <button
                type="button"
                onClick={openHdBlackboard}
                aria-label="Open Fullscreen HD Blackboard"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-900/55 px-2.5 text-xs font-semibold text-emerald-100 transition-colors hover:border-emerald-300 hover:text-white whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {language === 'Hindi' ? 'HD बोर्ड' : 'HD Board'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRightSidebarOpen((prev) => !prev);
                  setLeftSidebarOpen(false);
                }}
                aria-expanded={rightSidebarOpen}
                aria-label="Toggle Tools & Progress Sidebar"
                className={`flex h-9 min-w-[40px] items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  rightSidebarOpen
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-[#2f4b43] bg-[#182e28] text-stone-100 hover:border-amber-400 hover:text-white'
                }`}
              >
                <span className="hidden sm:inline">
                  {language === 'Hindi' ? 'क्विज़ व सेटिंग्स' : 'Tools'}
                </span>
                <PanelRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* 3A. Collapsible Left Sidebar (Subjects, Syllabus, Homework, Notes, Study Materials, Learning History) */}
      <LeftClassroomSidebar
        open={leftSidebarOpen}
        onClose={() => setLeftSidebarOpen(false)}
        language={language}
        gradeLevel={gradeLevel}
        activeSubject={autonomousSession.subject || sessionMemory.subject}
        activeTopic={autonomousSession.topic || sessionMemory.currentTopic}
        suggestedTopics={suggestedTopics}
        activeSyllabusContext={activeSyllabusContext}
        weakTopics={weakTopics}
        busyAction={tutorBusyAction}
        disabled={isThinking}
        onSelectGradeLevel={(nextGrade) => {
          setGradeLevel(nextGrade);
          setAutonomousSession((prev) => ({ ...prev, gradeLevel: nextGrade }));
          if (user) {
            void updateStudentPreferences(user.uid, {
              displayName,
              gradeLevel: nextGrade,
              preferredLanguage: language,
            });
          }
        }}
        onSelectSubject={handleSelectSubject}
        onSelectTopic={(topicPrompt) => {
          setSuggestedTopics([]);
          void askProfessorNova(topicPrompt, false);
        }}
        onOpenSyllabus={() => setActiveDrawer('syllabus')}
        onOpenGovtExams={() => setActiveDrawer('govt_exams')}
        onOpenHomework={() => setUploadHomeworkOpen(true)}
        onOpenHomeworkHistory={() => setHomeworkHistoryOpen(true)}
        homeworkHistoryCount={homeworkHistory.length}
        onGenerateNotes={() =>
          void handleGenerateStudySheet({
            topic:
              activeSyllabusContext?.chapterTitle ||
              autonomousSession.topic ||
              sessionMemory.currentTopic ||
              'General Knowledge Essentials',
            subject:
              activeSyllabusContext?.subject ||
              autonomousSession.subject ||
              sessionMemory.subject ||
              'General Studies',
            subtopics: activeSyllabusContext?.subtopics,
          })
        }
        onOpenHistory={() => setActiveDrawer('history')}
        onOpenDialogue={() => setConversationOpen(true)}
        onOpenStudentId={() => setStudentIdModalOpen(true)}
        studentIdCode={studentRegistration?.studentIdCode}
        onReviseWeakTopic={handleReviseWeakTopic}
        onInspect3DObject={handleInspect3DObject}
      />

      {/* 3B. Collapsible Right Sidebar (GK & Viva, Lessons, Practice Tests, Quiz, Student Progress, Settings) */}
      <RightClassroomSidebar
        open={rightSidebarOpen}
        onClose={() => setRightSidebarOpen(false)}
        user={user}
        displayName={displayName}
        language={language}
        gradeLevel={gradeLevel}
        teachingMode={teachingMode}
        qualityTier={qualityTier}
        boardColorTheme={boardColorTheme}
        cameraPreset={cameraPreset}
        isFullscreen={isFullscreen}
        isLiveVideo={liveTeacher.isLive}
        autoTalkEnabled={autoTalkEnabled}
        disabled={isThinking}
        autonomousSession={autonomousSession}
        stats={stats}
        gkStats={gkStats}
        weakTopics={weakTopics}
        onStartAutonomousGk={() => {
          setQuizSession(null);
          setVivaSession(null);
          setCameraPreset('classroom');
          void askProfessorNova(
            language === 'Hindi'
              ? 'मैं सामान्य ज्ञान (General Knowledge) की तैयारी करना चाहता हूँ। कृपया 10 प्रश्नों का GK सेशन शुरू करें और पहला प्रश्न अभी पूछें।'
              : 'I want to prepare for General Knowledge. Please start a 10-question GK session and ask Question 1 right now.',
            false
          );
        }}
        onStartAutonomousViva={() => {
          setQuizSession(null);
          setVivaSession(null);
          setCameraPreset('classroom');
          void askProfessorNova(
            language === 'Hindi'
              ? 'कृपया मेरी 5 प्रश्नों की मौखिक परीक्षा (Oral Viva) अभी शुरू करें और पहला प्रश्न पूछें।'
              : 'Please start my 5-question Oral Viva session right now and ask Question 1.',
            false
          );
        }}
        onOpenGkHub={() => setActiveDrawer('gk')}
        onOpenLessons={() => setActiveDrawer('lessons')}
        onStartPracticeTest={(subject: string, difficulty: AutonomousDifficulty) => {
          setQuizSession(null);
          setVivaSession(null);
          setAutonomousSession((prev) => ({ ...prev, subject, difficulty }));
          setCameraPreset('classroom');
          void askProfessorNova(
            `Start a 10-question ${difficulty} difficulty Practice Test on ${subject} for ${gradeLevel} and ask Question 1 immediately.`,
            false
          );
        }}
        onStartBlackboardQuiz={() => {
          setActiveDrawer(null);
          void handleStartTutorQuiz({
            topic:
              autonomousSession.topic ||
              sessionMemory.currentTopic ||
              'India & World General Knowledge',
            subject: autonomousSession.subject || sessionMemory.subject || 'General Knowledge',
            source: 'gk',
            count: 5,
          });
        }}
        onResetAutonomousSession={() => {
          setAutonomousSession(createFreshAutonomousSession(gradeLevel));
          setSessionMemory({
            currentTopic: '',
            subject: '',
            teachingMode: 'EXPLAIN',
            currentStepNumber: 1,
            lessonPlanSteps: [],
            previousExplanations: [],
            studentAnswers: [],
            mistakesMade: [],
            conceptsUnderstood: [],
          });
          sceneHandleRef.current?.setLanguageWelcome(language);
          setSubtitleText(getOpeningGreeting(language));
        }}
        onLanguageChange={handleLanguageSwitch}
        onTeachingModeChange={(nextMode) => {
          setTeachingMode(nextMode);
          if (nextMode === 'HOMEWORK') setActiveDrawer('homework');
        }}
        onQualityTierChange={handleQualityTierChange}
        onBoardColorThemeChange={handleBoardColorThemeChange}
        onCameraPresetChange={(preset) => {
          setCameraPreset(preset);
          setActiveDrawer(null);
        }}
        onToggleFaceToFace={handleToggleFaceToFace}
        onToggleAutoTalk={() => {
          const next = !autoTalkEnabled;
          setAutoTalkEnabled(next);
          if (next) {
            if (voiceMuted) setVoiceMuted(false);
            if (!isRecording && !isTranscribing && !isThinking && !isSpeaking) {
              void startRecording();
            }
          } else {
            window.clearTimeout(autoTalkTimerRef.current);
            if (isRecording) stopRecording();
          }
        }}
        onToggleFullscreen={() => void toggleFullscreen()}
        onReplayWelcome={() => void playOpeningWelcome(undefined, true)}
        onOpenAdmin={() => setAdminModalOpen(true)}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {/* 3C. On-Demand Feature Drawers (Syllabus, GK Hub, Lessons, Homework, Room, History) */}
      <ClassroomDrawers
        activeTab={activeDrawer}
        onClose={() => setActiveDrawer(null)}
        user={user}
        displayName={displayName}
        onDisplayNameChange={setDisplayName}
        onSaveProfile={() => void handleSaveProfile()}
        gradeLevel={gradeLevel}
        onGradeChange={(g) => {
          setGradeLevel(g);
          setAutonomousSession((prev) => ({ ...prev, gradeLevel: g }));
          if (user) {
            void updateStudentPreferences(user.uid, {
              displayName,
              gradeLevel: g,
              preferredLanguage: language,
            });
          }
        }}
        language={language}
        onLanguageChange={handleLanguageSwitch}
        teachingMode={teachingMode}
        onTeachingModeChange={setTeachingMode}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        activeLessonId={activeLesson?.id || null}
        activeStepIndex={activeStepIndex}
        onStartLesson={(lesson, stepIdx = 0) => void playGuidedLessonStep(lesson, stepIdx)}
        roomId={roomId}
        availableRooms={availableRooms}
        onJoinRoom={(id, title) => {
          setRoomId(id);
          if (title) setRoomTitle(title);
          void refreshRooms();
        }}
        socketStatus={socketStatus}
        roomState={roomState}
        clientId={clientId}
        onCallNextStudent={callNextStudent}
        onReleaseFloor={releaseFloor}
        onVoteQuiz={submitQuizVote}
        onRevealQuiz={revealQuiz}
        onEvaluateQuizWithTeacher={() => {
          if (!activeQuiz) return;
          revealQuiz();
          const chosenText =
            typeof myQuizVote === 'number' ? activeQuiz.choices[myQuizVote] : 'the options';
          void askProfessorNova(
            `Please evaluate our class answer "${chosenText}" for the question: ${activeQuiz.question}`
          );
          setActiveDrawer(null);
        }}
        historyItems={historyItems}
        historyLoading={historyLoading}
        onRefreshHistory={() => {
          if (user) void loadHistory(user.uid);
        }}
        stats={stats}
        robotState={robotState}
        onTriggerRobotState={handleTriggerRobotState}
        onSolveHomework={handleSolveHomework}
        homeworkLoading={homeworkLoading}
        homeworkResult={homeworkResult}
        sessionMemory={sessionMemory}
        latestAnalysis={latestAnalysis}
        syllabi={syllabi}
        activeSyllabusId={activeSyllabusId}
        onSelectSyllabus={setActiveSyllabusId}
        onAddSyllabus={handleAddSyllabus}
        onDeleteSyllabus={handleDeleteSyllabus}
        onSelectChapter={handleSelectChapter}
        onToggleChapterMastered={handleToggleChapterMastered}
        onTeachChapter={handleTeachChapter}
        onStartChapterQuiz={(syl, ch) =>
          void handleStartTutorQuiz({
            topic: ch.title,
            subject: `${syl.subject} (${ch.unit})`,
            source: 'syllabus',
            chapterId: ch.id,
            subtopics: ch.subtopics,
            count: 5,
          })
        }
        onStartChapterViva={(syl, ch) =>
          void handleStartViva({
            topic: ch.title,
            subject: `${syl.subject} (${ch.unit})`,
            chapterId: ch.id,
          })
        }
        onGenerateStudySheet={(p) => void handleGenerateStudySheet(p)}
        weakTopics={weakTopics}
        onReviseWeakTopic={handleReviseWeakTopic}
        onResolveWeakTopic={handleResolveWeakTopic}
        onOpenBoardSelector={() => {
          setActiveDrawer(null);
          setBoardSelectorOpen(true);
        }}
        onOpenProgress={() => {
          setActiveDrawer(null);
          setProgressModalOpen(true);
        }}
        gkStats={gkStats}
        onTeachGkTopic={handleTeachGkTopic}
        onStartGkQuiz={(p) =>
          void handleStartTutorQuiz({
            topic: p.topic,
            subject: p.subject,
            source: 'gk',
            count: p.count || 5,
          })
        }
        onStartGkViva={(p) => void handleStartViva({ topic: p.topic, subject: p.subject })}
        onTeachCustomGk={(topic) => {
          setActiveDrawer(null);
          setCameraPreset('classroom');
          void askProfessorNova(
            language === 'Hindi'
              ? `परीक्षा उपयोगी सामान्य ज्ञान (GK) के लिए "${topic}" को ब्लैकबोर्ड पर मुख्य बिंदुओं और डायग्राम के साथ आसान हिंदी में समझाइए।`
              : `Teach "${topic}" for General Knowledge & competitive exams on the chalk blackboard with high-yield points and a clear diagram.`,
            false
          );
        }}
        tutorBusyAction={tutorBusyAction}
        govtInitialTab={govtInitialTab}
        govtMockHistory={govtMockHistory}
        govtMistakeBook={govtMistakeBook}
        govtExamPlan={govtExamPlan}
        govtSpeedGymBest={govtSpeedGymBest}
        govtLeaderboard={govtLeaderboard}
        govtLeaderboardLoading={govtLeaderboardLoading}
        onRefreshGovtLeaderboard={handleRefreshGovtLeaderboard}
        onOpenGovtSpeedGym={() => {
          setActiveDrawer(null);
          setGovtSpeedGymOpen(true);
        }}
        onUpdateGovtExamPlan={handleUpdateGovtExamPlan}
        onToggleGovtDailyTask={handleToggleGovtDailyTask}
        onAddGovtDailyTask={handleAddGovtDailyTask}
        onDeleteGovtDailyTask={handleDeleteGovtDailyTask}
        onResetGovtDefaultTasks={handleResetGovtDefaultTasks}
        onDeleteGovtMockHistory={handleDeleteGovtMockHistory}
        onToggleGovtMistakeMastered={handleToggleGovtMistakeMastered}
        onDeleteGovtMistake={handleDeleteGovtMistake}
        onAskGovtMistakeOnBoard={handleAskGovtMistakeOnBoard}
        onTeachGovtTopic={handleTeachGovtTopic}
        onStartGovtMock={handleStartGovtMock}
        onStartGovtDailyPlan={handleStartGovtDailyPlan}
        onStartGovtInterview={handleStartGovtInterview}
        onGenerateGovtCheatSheet={handleGenerateGovtCheatSheet}
        onTeachCurrentAffairsItem={handleTeachCurrentAffairsItem}
        onQuizCurrentAffairs={handleQuizCurrentAffairs}
      />

      {/* Always-mounted hidden inputs for 1-Tap Homework Photo/PDF Upload & Instant Mobile Rear Camera Snap */}
      <input
        ref={homeworkFileInputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleHomeworkFilePicked(file);
        }}
      />
      <input
        ref={homeworkCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleHomeworkFilePicked(file);
        }}
      />

      {/* 4. Dedicated Human Face-to-Face Call HUD when live, otherwise Essential Classroom Bottom Bar */}
      {liveTeacher.isLive || handsFreeFaceToFace ? (
        <FaceToFaceCallHud
          language={language}
          status={liveTeacher.status}
          isHandsFreeFallback={!liveTeacher.isLive && handsFreeFaceToFace}
          isTeacherSpeaking={liveTeacher.isLive ? liveTeacher.isTeacherSpeaking : isSpeaking}
          isStudentSpeaking={
            liveTeacher.isLive ? liveTeacher.isStudentSpeaking : isRecording && speechDetected
          }
          isThinking={isThinking || isTranscribing}
          callDurationSec={liveTeacher.callDurationSec}
          micMuted={liveTeacher.isLive ? liveTeacher.micMuted : !isRecording && !autoTalkEnabled}
          micLevel={liveTeacher.isLive ? liveTeacher.micLevel : micLevel}
          cameraEnabled={liveTeacher.cameraEnabled}
          cameraLoading={liveTeacher.cameraLoading}
          cameraFacingMode={liveTeacher.cameraFacingMode}
          cameraPreset={cameraPreset}
          liveDialogue={liveTeacher.liveDialogue}
          liveError={liveTeacher.liveError}
          fallbackTeacherText={subtitleText}
          fallbackStudentText={isRecording ? liveTranscript || lastRecognizedQuestion : lastRecognizedQuestion}
          onToggleMicMute={() => {
            if (liveTeacher.isLive) {
              liveTeacher.toggleMicMute();
            } else if (isRecording) {
              stopRecording();
              setAutoTalkEnabled(false);
            } else {
              setAutoTalkEnabled(true);
              void startRecording();
            }
          }}
          onToggleCamera={() => void liveTeacher.toggleCamera()}
          onFlipCamera={() => void liveTeacher.flipCamera()}
          onSwitchToNotebookCam={() => void liveTeacher.toggleCamera('environment')}
          onSnapHomeworkPhoto={() => homeworkCameraInputRef.current?.click()}
          onClearLiveError={liveTeacher.clearLiveError}
          onToggleBoardView={() =>
            setCameraPreset((prev) => (prev === 'teacher' ? 'classroom' : 'teacher'))
          }
          onSendMessage={(text) => {
            if (liveTeacher.isLive) {
              const sent = liveTeacher.sendLiveText(text);
              if (!sent) {
                void askProfessorNova(text, false);
              }
            } else {
              void askProfessorNova(text, false);
            }
          }}
          onEndCall={handleToggleFaceToFace}
        />
      ) : showIntroBoard ? null : (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[780px] px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto space-y-1.5">
          {/* Dismissible Notice / Mic Error */}
          {(bannerNotice || micError || liveTeacher.liveError) && (
            <div className="flex items-center justify-between rounded-lg border border-amber-500/40 bg-slate-950/94 px-3 py-1.5 text-xs text-amber-200">
              <span className="min-w-0 truncate">
                {liveTeacher.liveError || micError || bannerNotice}
              </span>
              <button
                type="button"
                onClick={() => {
                  setBannerNotice(null);
                  clearMicError();
                  liveTeacher.clearLiveError();
                }}
                className="ml-3 shrink-0 font-medium text-amber-300 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Explicit Blackboard Quiz / Viva HUD (only when launched explicitly from Tools sidebar) */}
          {(quizSession || vivaSession) && (
            <BlackboardAssessmentHud
              language={language}
              quizSession={quizSession}
              vivaSession={vivaSession}
              isRecording={isRecording}
              isTranscribing={isTranscribing}
              micLevel={micLevel}
              onStartVoiceAnswer={() => void startRecording()}
              onStopVoiceAnswer={stopRecording}
              onSelectQuizChoice={handleSelectQuizChoice}
              onNextQuizQuestion={handleNextQuizQuestion}
              onCloseQuiz={() => setQuizSession(null)}
              onSubmitVivaAnswer={(ans) => void handleSubmitVivaAnswer(ans)}
              onNextVivaQuestion={handleNextVivaQuestion}
              onCloseViva={() => setVivaSession(null)}
              onGenerateStudySheet={(p) => void handleGenerateStudySheet(p)}
              onReplayCelebration={() => {
                if (!quizSession) return;
                const total = Math.max(1, quizSession.questions.length);
                const pct = Math.round((quizSession.score / total) * 100);
                triggerStreakCelebration(
                  Math.max(3, quizSession.streak || quizSession.bestStreak),
                  quizSession.finished,
                  pct
                );
              }}
            />
          )}

          {/* Compact Quick-Tap Choices Bar when an autonomous question has multiple-choice options */}
          {!quizSession &&
            !vivaSession &&
            autonomousSession.state === 'WAITING_FOR_STUDENT' &&
            autonomousSession.currentQuestion?.choices &&
            autonomousSession.currentQuestion.choices.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {autonomousSession.currentQuestion.choices.slice(0, 4).map((choice, idx) => (
                  <button
                    key={`${autonomousSession.currentQuestion?.number}_${idx}`}
                    type="button"
                    disabled={isThinking}
                    onClick={() => void askProfessorNova(choice, false)}
                    className="truncate rounded-lg border border-sky-500/45 bg-slate-950/92 px-2.5 py-2 text-left text-xs font-medium text-slate-100 transition-colors hover:border-amber-400 hover:text-white disabled:opacity-50"
                  >
                    <span className="mr-1 font-mono text-amber-400">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    {choice}
                  </button>
                ))}
              </div>
            )}

          {/* Whisper-Slim 1-Line Live Caption Strip (Never blocks the professor or blackboard) */}
          {(subtitleText || isRecording || isTranscribing || liveTeacher.isLive) && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/85 bg-slate-950/90 px-3 py-1.5 text-xs text-slate-100">
              <p className="min-w-0 flex-1 truncate">
                <span className="mr-1.5 font-semibold text-amber-400">
                  {isRecording
                    ? language === 'Hindi'
                      ? 'सुन रहे हैं'
                      : 'Listening'
                    : isTranscribing
                    ? language === 'Hindi'
                      ? 'समझ रहे हैं'
                      : 'Transcribing'
                    : ui.teacherName}
                  :
                </span>
                <span className="text-slate-200">
                  {isRecording
                    ? liveTranscript || ui.listeningPrompt
                    : liveTeacher.isLive
                    ? liveTeacher.liveInputText || subtitleText
                    : subtitleText}
                </span>
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                {autoplayNeedsTap && !isSpeaking && (
                  <button
                    type="button"
                    data-skip-intro-gesture="true"
                    onClick={() => {
                      teacherVoiceEngine.unlockAudioSync();
                      setAutoplayNeedsTap(false);
                      void playOpeningWelcome(undefined, true);
                    }}
                    className="rounded bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-slate-950 shadow hover:bg-amber-300"
                  >
                    {ui.hearWelcome}
                  </button>
                )}
                {isSpeaking ? (
                  <button
                    type="button"
                    onClick={handleStopSpeaking}
                    aria-label="Stop speaking"
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200 hover:text-white"
                  >
                    {ui.stop}
                  </button>
                ) : (
                  lastSpokenText &&
                  !autoplayNeedsTap && (
                    <button
                      type="button"
                      onClick={() => void handleReplaySpeech()}
                      aria-label="Replay last explanation"
                      className="flex h-6 w-6 items-center justify-center rounded border border-slate-800 bg-slate-900 text-slate-300 hover:border-sky-400 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {/* Homework Quick-Send Popover (4 Ways: Upload Photo/PDF, Take Camera Photo, Live Notebook Cam, or Type/Paste in Chat) */}
          {homeworkMenuOpen && (
            <div className="rounded-xl border border-slate-700/90 bg-slate-950/96 p-2 shadow-2xl">
              <div className="mb-1.5 flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold text-emerald-300">
                  {language === 'Hindi'
                    ? 'प्रोफ़ेसर नोवा को होमवर्क भेजें'
                    : 'Send Homework to Professor Nova'}
                </span>
                <button
                  type="button"
                  onClick={() => setHomeworkMenuOpen(false)}
                  aria-label="Close homework menu"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => homeworkFileInputRef.current?.click()}
                  className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 hover:border-sky-400 hover:text-white"
                >
                  <Upload className="h-4 w-4 text-sky-400" />
                  <span>{language === 'Hindi' ? 'फ़ोटो / PDF अपलोड' : 'Upload Photo / PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHomeworkMenuOpen(false);
                    const isTouchMobile =
                      typeof window !== 'undefined' &&
                      (window.matchMedia?.('(pointer: coarse)').matches ||
                        /Android|iPhone|iPad/i.test(navigator.userAgent));
                    if (isTouchMobile) {
                      homeworkCameraInputRef.current?.click();
                    } else {
                      setWebcamModalOpen(true);
                    }
                  }}
                  className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 hover:border-amber-400 hover:text-white"
                >
                  <Camera className="h-4 w-4 text-amber-400" />
                  <span>{language === 'Hindi' ? 'कैमरा से फ़ोटो लें' : 'Take Camera Photo'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartNotebookLiveCamera}
                  className="flex h-11 items-center justify-center gap-2 rounded-lg border border-emerald-500/60 bg-emerald-600/20 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/35 hover:text-white"
                >
                  <Video className="h-4 w-4 text-emerald-400" />
                  <span>
                    {language === 'Hindi' ? 'लाइव कॉपी दिखाएं' : 'Show Notebook Live'}
                  </span>
                </button>
              </div>
              <p className="mt-1.5 px-1 text-[11px] text-slate-400">
                {language === 'Hindi'
                  ? 'या सीधे नीचे चैट में होमवर्क का सवाल टाइप या पेस्ट करें।'
                  : 'Tip: You can also paste or type any homework question directly in the chat bar below.'}
              </p>
            </div>
          )}

          {/* Staged Homework Attachment Preview Bar */}
          {stagedHomework && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/60 bg-slate-950/95 px-2.5 py-2 shadow-xl">
              <div className="flex min-w-0 items-center gap-2.5">
                {stagedHomework.mimeType === 'application/pdf' ? (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 text-rose-300">
                    <FileText className="h-5 w-5" />
                  </div>
                ) : (
                  <img
                    src={`data:${stagedHomework.mimeType};base64,${stagedHomework.base64Data}`}
                    alt="Attached homework preview"
                    className="h-10 w-12 shrink-0 rounded-lg border border-slate-700 object-cover"
                  />
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">
                    {stagedHomework.fileName}
                  </div>
                  <div className="text-[11px] text-emerald-300">
                    {language === 'Hindi'
                      ? 'होमवर्क तैयार है — Send दबाकर चेक करवाएं'
                      : 'Homework ready — press Send for Professor Nova to check'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStagedHomework(null)}
                aria-label="Remove attached homework"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-rose-600 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Compact Sequential Homework Progress Ribbon (Auto-Continue Countdown & Controls) */}
          {activeHomeworkSeq && (
            <SequentialHomeworkRibbon
              record={activeHomeworkSeq.record}
              currentIndex={activeHomeworkSeq.currentIndex}
              paused={activeHomeworkSeq.paused}
              countdownSec={seqCountdownSec}
              isTeachingItem={activeHomeworkSeq.isTeachingItem}
              isReplay={activeHomeworkSeq.isReplay}
              waitingForUnderstanding={Boolean(activeHomeworkSeq.waitingForUnderstanding)}
              language={language}
              onTogglePause={handleToggleSeqPause}
              onRepeatCurrent={handleRepeatSeqItem}
              onNextItem={handleNextSeqItem}
              onConfirmUnderstood={handleConfirmSeqUnderstood}
              onStopSession={handleStopSeqSession}
            />
          )}

          {/* Friendly Waiting Banner until Professor Nova starts speaking her intro (includes instant Tap button when browser blocks autoplay) */}
          {!introHasStartedSpeaking &&
            !isSpeaking &&
            !voiceMuted &&
            !hasStartedCustomTopicRef.current &&
            !liveTeacher.isLive &&
            !handsFreeFaceToFace &&
            !activeHomeworkSeq && (
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/80 bg-gradient-to-r from-[#0a2f36]/96 via-[#0f3f44]/96 to-[#0a2f36]/96 px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-md">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-400" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-amber-200">
                      {language === 'Punjabi'
                        ? 'Waiting students, your teacher is coming... · ਅਧਿਆਪਕਾ ਆ ਰਹੀਆਂ ਹਨ'
                        : language === 'Hinglish'
                        ? 'Waiting students, your teacher is coming... · Aapki teacher aa rahi hain'
                        : 'Waiting students, your teacher is coming... · आपकी शिक्षिका आ रही हैं'}
                    </p>
                    <p className="truncate text-[11px] text-emerald-200/90">
                      {autoplayNeedsTap
                        ? language === 'Punjabi'
                          ? 'ਜਾਣ-ਪਛਾਣ ਸੁਣਨ ਲਈ ਹੇਠਾਂ ਜਾਂ ਸਕ੍ਰੀਨ ਉੱਤੇ ਟੈਪ ਕਰੋ'
                          : language === 'Hinglish'
                          ? 'Intro shuru karne ke liye screen ya Start button par tap karein'
                          : 'परिचय शुरू करने के लिए स्क्रीन या बटन पर टैप करें'
                        : language === 'Punjabi'
                        ? 'ਕਿਰਪਾ ਕਰਕੇ 2 ਸਕਿੰਟ ਉਡੀਕ ਕਰੋ — ਪ੍ਰੋਫੈਸਰ ਨੋਵਾ ਬੋਲਣ ਵਾਲੀਆਂ ਹਨ...'
                        : 'बस कुछ सेकंड रुकें — प्रोफ़ेसर नोवा अपना परिचय शुरू करने वाली हैं...'}
                    </p>
                  </div>
                </div>
                {autoplayNeedsTap && (
                  <button
                    type="button"
                    data-skip-intro-gesture="true"
                    onClick={() => {
                      teacherVoiceEngine.unlockAudioSync();
                      setAutoplayNeedsTap(false);
                      void playOpeningWelcome(undefined, true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950 shadow hover:bg-amber-300 whitespace-nowrap"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{language === 'Punjabi' ? 'ਹੁਣੇ ਸ਼ੁਰੂ ਕਰੋ' : 'Tap to Start'}</span>
                  </button>
                )}
              </div>
            )}

          {/* Non-overlapping Bilingual Pointer right above the bottom bar after welcome plays */}
          {showCameraGuideCue && !autoplayNeedsTap && !liveTeacher.isLive && !handsFreeFaceToFace && !activeHomeworkSeq && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-400/80 bg-emerald-950/95 px-3 py-1.5 text-xs font-medium text-emerald-100 shadow-xl backdrop-blur-md">
              <button
                type="button"
                onClick={handleToggleFaceToFace}
                className="flex min-w-0 items-center gap-1.5 text-left hover:text-white"
              >
                <Video className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span className="truncate">
                  बात करने के लिए नीचे Camera पर क्लिक करें · Click Camera to talk
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowCameraGuideCue(false)}
                aria-label="Dismiss camera guide"
                className="shrink-0 rounded p-0.5 text-emerald-300/80 hover:bg-emerald-900 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Essential Bottom Bar: Face-to-Face (+ Live Notebook Cam) | Upload Homework | Mic | Text Input | Send | Mute | Raise Hand */}
          <div className="relative flex items-center gap-1.5 rounded-xl border border-[#2f4b43]/90 bg-[#10211c]/95 p-2 shadow-2xl sm:gap-2">

            {/* 1. Prominent Face-to-Face Camera Talk Button (with automatic Hands-Free Fallback) */}
            <button
              type="button"
              onClick={() => {
                pauseActiveHomeworkSequence();
                handleToggleFaceToFace();
              }}
              aria-label={
                liveTeacher.isLive || handsFreeFaceToFace
                  ? 'End Face-to-Face session'
                  : 'Click Camera option to talk Face-to-Face with Professor Nova'
              }
              title="Click Camera to talk Face-to-Face · बात करने के लिए यहाँ क्लिक करें"
              className={`flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                liveTeacher.isLive || handsFreeFaceToFace
                  ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
                  : showCameraGuideCue && !activeHomeworkSeq
                  ? 'border-emerald-400 bg-emerald-500/30 text-white ring-2 ring-emerald-400/75 shadow-[0_0_18px_rgba(16,185,129,0.45)] hover:bg-emerald-500/45'
                  : 'border-emerald-500/75 bg-emerald-600/20 text-emerald-200 hover:bg-emerald-600/35 hover:text-white'
              }`}
            >
              {liveTeacher.isLive || handsFreeFaceToFace ? (
                <>
                  <PhoneOff className="h-4 w-4" />
                  <span className="hidden md:inline">
                    {language === 'Hindi' ? 'कॉल बंद' : 'End'}
                  </span>
                </>
              ) : (
                <>
                  <Video className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {language === 'Hindi' ? 'कैमरा बात' : 'Camera Talk'}
                  </span>
                </>
              )}
            </button>

            {/* Inline Live Notebook Camera Toggle when Face-to-Face Live Stream is active */}
            {liveTeacher.isLive && (
              <button
                type="button"
                onClick={() => void liveTeacher.toggleCamera()}
                aria-label={
                  liveTeacher.cameraEnabled ? 'Turn off notebook camera' : 'Show notebook on camera'
                }
                title={
                  liveTeacher.cameraEnabled ? 'Turn off camera' : 'Show homework notebook on camera'
                }
                className={`flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors shrink-0 ${
                  liveTeacher.cameraEnabled
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-400 hover:text-white'
                }`}
              >
                {liveTeacher.cameraEnabled ? (
                  <VideoOff className="h-4 w-4" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </button>
            )}

            {/* 2. Prominent Upload Your Homework / Syllabus Button (Camera, Gallery, PDF -> Sequential Teaching) */}
            <button
              type="button"
              onClick={() => {
                setHomeworkMenuOpen(false);
                setUploadHomeworkOpen(true);
              }}
              aria-label="Upload Your Homework or Syllabus (Camera, Gallery, PDF)"
              title={
                language === 'Hindi'
                  ? 'होमवर्क या सिलेबस अपलोड करें (कैमरा, गैलरी, PDF)'
                  : 'Upload Your Homework or Syllabus (Camera, Gallery, PDF)'
              }
              className={`flex h-11 min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 md:flex-row md:gap-1.5 md:px-2.5 ${
                uploadHomeworkOpen || activeHomeworkSeq
                  ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                  : 'border-[#395e54] bg-[#182e28] text-stone-100 hover:border-amber-400 hover:bg-[#1e3931] hover:text-white'
              }`}
            >
              <Upload className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4" />
              <span className="text-[9px] leading-none font-semibold tracking-tight md:hidden">
                Upload
              </span>
              <span className="hidden md:inline">
                {language === 'Hindi' ? 'होमवर्क अपलोड' : 'Upload Homework'}
              </span>
            </button>

            {/* 3. Microphone (available whenever Gemini Live WS is not already streaming mic continuously) */}
            {!liveTeacher.isLive && (
              <button
                type="button"
                disabled={isTranscribing || isThinking}
                onClick={() => {
                  if (isRecording) {
                    stopRecording();
                  } else {
                    void startRecording();
                  }
                }}
                aria-label={isRecording ? 'Stop microphone' : 'Start microphone'}
                className={`flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors shrink-0 ${
                  isRecording
                    ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
                    : 'border-amber-500/70 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 disabled:opacity-50'
                }`}
              >
                {isTranscribing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-1 rounded-sm bg-white transition-transform"
                      style={{ transform: `scaleY(${Math.max(0.3, micLevel)})` }}
                    />
                  </>
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            )}

            {/* 4. Text Input + 5. Smart Send (handles Homework Attachments, Pasted Homework, Live Text, and Normal Chat with Zero Drops) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = questionInput.trim();

                if (stagedHomework) {
                  const attachmentToSend = stagedHomework;
                  setStagedHomework(null);
                  setQuestionInput('');
                  setHomeworkMenuOpen(false);
                  void handleSolveHomework({
                    questionText: trimmed || undefined,
                    attachment: attachmentToSend,
                  });
                  return;
                }

                if (!trimmed) return;

                if (liveTeacher.isLive) {
                  const sent = liveTeacher.sendLiveText(trimmed);
                  setQuestionInput('');
                  if (!sent) {
                    // Never silently drop a student message while Live WS is connecting/reconnecting
                    void askProfessorNova(trimmed, false);
                  }
                  return;
                }

                if (isExplicitHomeworkPrompt(trimmed)) {
                  setQuestionInput('');
                  void handleSolveHomework({ questionText: trimmed });
                  return;
                }

                void askProfessorNova(trimmed, false);
              }}
              className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2"
            >
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                disabled={isThinking || homeworkLoading}
                aria-label="Ask Professor Nova, answer a question, or paste homework"
                placeholder={
                  stagedHomework
                    ? language === 'Hindi'
                      ? 'होमवर्क के बारे में कुछ लिखें या सीधे Send दबाएं...'
                      : 'Add a note about your homework or press Send...'
                    : getBilingualPlaceholder(language, gradeLevel)
                }
                className="h-11 min-w-0 flex-1 rounded-lg border border-[#315148] bg-[#182e28] px-3 text-sm text-white placeholder:text-stone-300/75 focus:border-amber-400 focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={
                  isThinking || homeworkLoading || (!questionInput.trim() && !stagedHomework)
                }
                aria-label="Send message or homework"
                className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-[#10211c] transition-colors hover:bg-amber-400 disabled:opacity-45 whitespace-nowrap shrink-0 sm:px-4"
              >
                {isThinking || homeworkLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">
                  {stagedHomework
                    ? language === 'Hindi'
                      ? 'चेक करें'
                      : 'Check'
                    : ui.ask}
                </span>
              </button>
            </form>

            {/* 6. Voice / Live Mic Mute */}
            <button
              type="button"
              onClick={() => {
                if (liveTeacher.isLive) {
                  liveTeacher.toggleMicMute();
                  return;
                }
                const nextMuted = !voiceMuted;
                setVoiceMuted(nextMuted);
                if (nextMuted) {
                  setAutoTalkEnabled(false);
                  setHandsFreeFaceToFace(false);
                  handleStopSpeaking();
                }
              }}
              aria-label={
                liveTeacher.isLive
                  ? liveTeacher.micMuted
                    ? 'Unmute live microphone'
                    : 'Mute live microphone'
                  : voiceMuted
                  ? 'Unmute professor voice'
                  : 'Mute professor voice'
              }
              className={`flex h-11 w-11 items-center justify-center rounded-lg border transition-colors shrink-0 ${
                voiceMuted || liveTeacher.micMuted
                  ? 'border-[#315148] bg-[#182e28] text-stone-400 hover:text-white'
                  : 'border-[#315148] bg-[#182e28] text-stone-100 hover:border-amber-400 hover:text-white'
              }`}
            >
              {liveTeacher.isLive ? (
                liveTeacher.micMuted ? (
                  <MicOff className="h-4 w-4 text-rose-400" />
                ) : (
                  <Mic className="h-4 w-4 text-emerald-400" />
                )
              ) : voiceMuted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            {/* 7. Raise Hand */}
            <button
              type="button"
              onClick={() => toggleHand(!isHandRaised)}
              aria-label={isHandRaised ? 'Lower hand' : 'Raise hand'}
              aria-pressed={isHandRaised}
              className={`flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors shrink-0 ${
                isHandRaised
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-[#315148] bg-[#182e28] text-stone-100 hover:border-amber-400 hover:text-white'
              }`}
            >
              <Hand className="h-4 w-4" />
              <span className="hidden xl:inline">
                {isHandRaised ? ui.handRaised : ui.raiseHand}
              </span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Desktop / Fallback Instant Homework Webcam Snap Modal */}
      <HomeworkWebcamModal
        open={webcamModalOpen}
        language={language}
        onFallbackFilePick={() => homeworkCameraInputRef.current?.click()}
        onCapture={(attachment) => {
          setStagedHomework(attachment);
          setBannerNotice(
            language === 'Hindi'
              ? 'होमवर्क पेज की फ़ोटो जुड़ गई है — अब Check दबाएं।'
              : 'Homework page captured — press Check to have Professor Nova review it.'
          );
        }}
        onClose={() => setWebcamModalOpen(false)}
      />

      {/* 5. One-Click Printable Study Notes & Formula Sheet Modal */}
      <StudySheetModal
        sheet={studySheet}
        language={language}
        onClose={() => setStudySheet(null)}
      />

      {/* 6. Celebratory Confetti & Animated Sound-Effect Banner for High Quiz Streaks */}
      <CelebrationConfettiOverlay
        event={celebrationEvent}
        onReplaySound={() => {
          if (!celebrationEvent) return;
          playQuizSoundEffect(
            celebrationEvent.variant === 'victory' ? 'perfect_finish' : 'high_streak',
            celebrationEvent.streak
          );
        }}
      />

      {/* 7. 1-Tap Fullscreen HD Matte Blackboard Reader */}
      <FullscreenBlackboardModal
        open={boardZoomOpen}
        boardData={liveBoardData}
        language={language}
        boardColorTheme={boardColorTheme}
        onClose={() => setBoardZoomOpen(false)}
        onReplayVoice={
          lastSpokenText
            ? () => void speakUtterance(lastSpokenText, language, 'SPEAKING', 'explaining')
            : undefined
        }
      />

      {/* 8. Classroom Conversation Panel (Live Teacher-Student Dialogue) */}
      <ClassroomConversationDrawer
        open={conversationOpen}
        language={language}
        gradeLevel={gradeLevel}
        activeSubject={autonomousSession.subject || sessionMemory.subject}
        activeTopic={autonomousSession.topic || sessionMemory.currentTopic}
        turns={conversationTurns}
        suggestedTopics={suggestedTopics.length > 0 ? suggestedTopics : followUps}
        isThinking={isThinking}
        onClose={() => setConversationOpen(false)}
        onChangeSubject={() => {
          setConversationOpen(false);
          setLeftSidebarOpen(true);
        }}
        onRepeatLast={() => void handleReplaySpeech()}
        onAskPrompt={(prompt) => void askProfessorNova(prompt, false)}
      />

      {/* 9. Upload Your Homework / Syllabus Modal (Camera, Gallery, PDF -> Sequential Board Teaching) */}
      <UploadHomeworkModal
        open={uploadHomeworkOpen}
        onClose={() => setUploadHomeworkOpen(false)}
        language={language}
        gradeLevel={gradeLevel}
        studentName={displayName}
        onSequenceReady={(plan) => void handleHomeworkSequenceReady(plan)}
      />

      {/* 9B. Government Exam Pattern Timed Mock Test Modal */}
      <GovtMockTestModal
        open={govtMockOpen}
        config={govtMockConfig}
        language={language}
        gradeLevel={gradeLevel}
        onClose={() => setGovtMockOpen(false)}
        onComplete={handleGovtMockComplete}
        onSaveMistake={handleSaveGovtMistake}
        onAskTeacherOnBoard={(prompt) => {
          setCameraPreset('classroom');
          void askProfessorNova(prompt, false);
        }}
      />

      {/* 9C. Zero-Latency Speed-Math Mental Calculation Gym */}
      <GovtSpeedGymModal
        open={govtSpeedGymOpen}
        language={language}
        bestStats={govtSpeedGymBest}
        onClose={() => setGovtSpeedGymOpen(false)}
        onUpdateBest={setGovtSpeedGymBest}
      />

      {/* 10. Persistent Homework History Drawer (Student Completed + Tutor Guided + Replay Lesson) */}
      <HomeworkHistoryDrawer
        open={homeworkHistoryOpen}
        onClose={() => setHomeworkHistoryOpen(false)}
        language={language}
        records={homeworkHistory}
        onReplayRecord={handleReplayHomeworkRecord}
        onResumeRecord={handleResumeHomeworkRecord}
        onDeleteRecord={handleDeleteHomeworkRecord}
        onOpenUploadHomework={() => setUploadHomeworkOpen(true)}
      />

      {/* 11. Student ID Registration & Digital ID Card PDF Modal */}
      <StudentIdModal
        open={studentIdModalOpen}
        onClose={() => setStudentIdModalOpen(false)}
        language={language}
        user={user}
        defaultGrade={gradeLevel}
        existingRegistration={studentRegistration}
        onSaveRegistration={handleSaveStudentRegistration}
        onSignIn={handleSignIn}
      />

      {/* 12. Authorized Admin Portal (Date-wise Student ID Forms PDF Viewer) */}
      <AdminDashboardModal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        language={language}
        user={user}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <SyllabusOnboardingModal
        open={boardSelectorOpen}
        onClose={() => setBoardSelectorOpen(false)}
        gradeLevel={gradeLevel}
        language={language}
        onChangeGradeLevel={(next) => setGradeLevel(next)}
        onChangeLanguage={(next) => setLanguage(next)}
        onApplySyllabusContext={(ctx) => setBoardSyllabusOverride(ctx)}
      />

      <StudentProgressModal
        open={progressModalOpen}
        onClose={() => setProgressModalOpen(false)}
        studentName={displayName}
        gradeLevel={gradeLevel}
        syllabi={syllabi}
        weakTopics={weakTopics}
        onReviseWeakTopic={handleReviseWeakTopic}
      />
    </div>
  );
}
