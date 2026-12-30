import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  GradeLevel,
  HomeworkHistoryRecord,
  LearningHistoryItem,
  SequentialHomeworkItem,
  StudentProfileDoc,
  StudentRegistration,
  StudentRegistrationFormInput,
  StudentSyllabus,
  SyllabusChapter,
  TeachingLanguage,
  WeakTopicRecord,
} from '../types/classroom';
import { ADMIN_EMAIL, STUDENT_ID_VALIDATION } from '../types/classroom';
import type {
  GovtDailyTask,
  GovtExamPlan,
  GovtLeaderboardEntry,
  GovtMockHistoryItem,
} from '../data/govtExams';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutStudent(): Promise<void> {
  await signOut(auth);
}

function sanitizeId(raw: string, maxLen: number): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, maxLen);
  return cleaned.length >= 2 ? cleaned : 'math-lab-101';
}

function clampString(raw: string, maxLen: number, fallback: string): string {
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

export async function loadOrCreateStudentProfile(
  user: User,
  defaults: { gradeLevel: GradeLevel; preferredLanguage: TeachingLanguage }
): Promise<StudentProfileDoc> {
  const path = `studentProfiles/${user.uid}`;
  const ref = doc(db, 'studentProfiles', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: user.uid,
        displayName: String(data.displayName || user.displayName || 'Student'),
        gradeLevel: (data.gradeLevel as GradeLevel) || defaults.gradeLevel,
        preferredLanguage: (data.preferredLanguage as TeachingLanguage) || defaults.preferredLanguage,
        lessonsCompleted: Number(data.lessonsCompleted || 0),
        questionsAsked: Number(data.questionsAsked || 0),
      };
    }

    const displayName = clampString(user.displayName || 'Student', 60, 'Student');
    const payload = {
      userId: user.uid,
      displayName,
      gradeLevel: defaults.gradeLevel,
      preferredLanguage: defaults.preferredLanguage,
      lessonsCompleted: 0,
      questionsAsked: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      userId: user.uid,
      displayName,
      gradeLevel: defaults.gradeLevel,
      preferredLanguage: defaults.preferredLanguage,
      lessonsCompleted: 0,
      questionsAsked: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudentPreferences(
  userId: string,
  updates: {
    displayName: string;
    gradeLevel: GradeLevel;
    preferredLanguage: TeachingLanguage;
  }
): Promise<void> {
  const path = `studentProfiles/${userId}`;
  try {
    await updateDoc(doc(db, 'studentProfiles', userId), {
      displayName: clampString(updates.displayName, 60, 'Student'),
      gradeLevel: updates.gradeLevel,
      preferredLanguage: updates.preferredLanguage,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function incrementStudentCounter(
  userId: string,
  field: 'questionsAsked' | 'lessonsCompleted'
): Promise<void> {
  const path = `studentProfiles/${userId}`;
  try {
    await updateDoc(doc(db, 'studentProfiles', userId), {
      [field]: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveLearningHistoryEntry(entry: {
  userId: string;
  roomId: string;
  topic: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  question: string;
  teacherSummary: string;
}): Promise<LearningHistoryItem> {
  const entryId = `lh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `learningHistory/${entryId}`;
  const cleanRoomId = sanitizeId(entry.roomId, 64);
  const topic = clampString(entry.topic, 140, 'Classroom Session');
  const question = clampString(entry.question, 1000, 'Question');
  const teacherSummary = clampString(entry.teacherSummary, 2000, 'Explanation completed.');

  try {
    await setDoc(doc(db, 'learningHistory', entryId), {
      userId: entry.userId,
      roomId: cleanRoomId,
      topic,
      gradeLevel: entry.gradeLevel,
      language: entry.language,
      question,
      teacherSummary,
      createdAt: serverTimestamp(),
    });
    return {
      id: entryId,
      userId: entry.userId,
      roomId: cleanRoomId,
      topic,
      gradeLevel: entry.gradeLevel,
      language: entry.language,
      question,
      teacherSummary,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchLearningHistory(userId: string): Promise<LearningHistoryItem[]> {
  const path = 'learningHistory';
  try {
    const q = query(
      collection(db, 'learningHistory'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        userId: String(data.userId),
        roomId: String(data.roomId),
        topic: String(data.topic),
        gradeLevel: data.gradeLevel as GradeLevel,
        language: data.language as TeachingLanguage,
        question: String(data.question),
        teacherSummary: String(data.teacherSummary),
        createdAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    // Fallback without orderBy if composite index is still warming up
    try {
      const fallbackQ = query(
        collection(db, 'learningHistory'),
        where('userId', '==', userId),
        limit(25)
      );
      const snap = await getDocs(fallbackQ);
      const items = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | undefined;
        return {
          id: d.id,
          userId: String(data.userId),
          roomId: String(data.roomId),
          topic: String(data.topic),
          gradeLevel: data.gradeLevel as GradeLevel,
          language: data.language as TeachingLanguage,
          question: String(data.question),
          teacherSummary: String(data.teacherSummary),
          createdAtMs: ts ? ts.toMillis() : Date.now(),
        };
      });
      return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, path);
    }
  }
}

// ============================================================================
// Student Custom Syllabus & Weak-Topic Firestore Persistence (with schema clamping)
// ============================================================================

function clampChapters(chapters: SyllabusChapter[]): SyllabusChapter[] {
  return chapters.slice(0, 20).map((ch, idx) => ({
    id: sanitizeId(ch.id || `ch_${idx + 1}`, 64),
    chapterNumber: Number(ch.chapterNumber) || idx + 1,
    title: clampString(ch.title || `Chapter ${idx + 1}`, 90, `Chapter ${idx + 1}`),
    unit: clampString(ch.unit || 'Core Unit', 48, 'Core Unit'),
    subtopics: (ch.subtopics || []).slice(0, 6).map((s) => clampString(s, 72, 'Topic')),
    status: ch.status || 'not_started',
    ...(typeof ch.masteryScore === 'number'
      ? { masteryScore: Math.max(0, Math.min(100, Math.round(ch.masteryScore))) }
      : {}),
    ...(typeof ch.lastStudiedAt === 'number' ? { lastStudiedAt: ch.lastStudiedAt } : {}),
  }));
}

export async function saveStudentSyllabusToCloud(
  userId: string,
  syllabus: StudentSyllabus,
  isNew: boolean
): Promise<void> {
  const cleanId = sanitizeId(syllabus.id, 100);
  const path = `studentSyllabi/${cleanId}`;
  const chapters = clampChapters(syllabus.chapters);
  const activeChapterId = clampString(
    syllabus.activeChapterId || chapters[0]?.id || 'ch_1',
    80,
    'ch_1'
  );
  try {
    if (isNew) {
      await setDoc(doc(db, 'studentSyllabi', cleanId), {
        userId,
        title: clampString(syllabus.title, 100, 'My Syllabus'),
        boardOrExam: clampString(syllabus.boardOrExam, 80, syllabus.gradeLevel),
        subject: clampString(syllabus.subject, 80, 'General Studies'),
        gradeLevel: syllabus.gradeLevel,
        activeChapterId,
        chapters,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'studentSyllabi', cleanId), {
        chapters,
        activeChapterId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchStudentSyllabiFromCloud(userId: string): Promise<StudentSyllabus[]> {
  const path = 'studentSyllabi';
  try {
    const q = query(collection(db, 'studentSyllabi'), where('userId', '==', userId), limit(15));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdTs = data.createdAt as Timestamp | undefined;
        const updatedTs = data.updatedAt as Timestamp | undefined;
        return {
          id: d.id,
          userId: String(data.userId),
          title: String(data.title || 'My Syllabus'),
          boardOrExam: String(data.boardOrExam || 'School Board'),
          subject: String(data.subject || 'General Studies'),
          gradeLevel: (data.gradeLevel as GradeLevel) || 'Class 10',
          chapters: Array.isArray(data.chapters) ? (data.chapters as SyllabusChapter[]) : [],
          activeChapterId: typeof data.activeChapterId === 'string' ? data.activeChapterId : undefined,
          createdAtMs: createdTs ? createdTs.toMillis() : Date.now(),
          updatedAtMs: updatedTs ? updatedTs.toMillis() : Date.now(),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteStudentSyllabusFromCloud(syllabusId: string): Promise<void> {
  const cleanId = sanitizeId(syllabusId, 100);
  const path = `studentSyllabi/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'studentSyllabi', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWeakTopicToCloud(
  userId: string,
  record: WeakTopicRecord
): Promise<void> {
  const cleanId = sanitizeId(record.id, 100);
  const path = `studentWeakTopics/${cleanId}`;
  try {
    await setDoc(doc(db, 'studentWeakTopics', cleanId), {
      userId,
      topic: clampString(record.topic, 140, 'Concept'),
      subject: clampString(record.subject, 80, 'General Studies'),
      source: record.source,
      score: Math.max(0, Math.min(100, Math.round(record.score))),
      reason: clampString(record.reason, 300, 'Needs focused revision'),
      resolved: Boolean(record.resolved),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWeakTopicResolvedInCloud(
  weakTopicId: string,
  resolved: boolean,
  score: number
): Promise<void> {
  const cleanId = sanitizeId(weakTopicId, 100);
  const path = `studentWeakTopics/${cleanId}`;
  try {
    await updateDoc(doc(db, 'studentWeakTopics', cleanId), {
      resolved,
      score: Math.max(0, Math.min(100, Math.round(score))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchWeakTopicsFromCloud(userId: string): Promise<WeakTopicRecord[]> {
  const path = 'studentWeakTopics';
  try {
    const q = query(collection(db, 'studentWeakTopics'), where('userId', '==', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | undefined;
        return {
          id: d.id,
          topic: String(data.topic || 'Concept'),
          subject: String(data.subject || 'General Studies'),
          source: (data.source as WeakTopicRecord['source']) || 'quiz',
          score: Number(data.score || 0),
          reason: String(data.reason || 'Needs revision'),
          detectedAtMs: ts ? ts.toMillis() : Date.now(),
          resolved: Boolean(data.resolved),
        };
      })
      .sort((a, b) => b.detectedAtMs - a.detectedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// Homework History Firestore Persistence (strict blueprint clamping, no base64)
// ============================================================================

function clampHomeworkItems(items: SequentialHomeworkItem[]): SequentialHomeworkItem[] {
  return items.slice(0, 15).map((item, idx) => ({
    index: Number(item.index) || idx + 1,
    questionOrTopic: clampString(item.questionOrTopic || `Question ${idx + 1}`, 260, `Question ${idx + 1}`),
    needsBoard: Boolean(item.needsBoard),
    ...(item.studentAttemptSummary
      ? { studentAttemptSummary: clampString(item.studentAttemptSummary, 240, '') }
      : {}),
    checkVerdict:
      item.checkVerdict === 'correct' || item.checkVerdict === 'needs_correction'
        ? item.checkVerdict
        : 'guided',
    spokenExplanation: clampString(item.spokenExplanation || 'Explained step by step.', 900, 'Explained step by step.'),
    boardNotes: (item.boardNotes || []).slice(0, 6).map((n) => clampString(String(n), 140, '')).filter(Boolean),
    boardActions: (item.boardActions || []).slice(0, 8).map((act) => ({
      type: act.type,
      ...(act.title ? { title: clampString(act.title, 72, '') } : {}),
      ...(act.text ? { text: clampString(act.text, 100, '') } : {}),
      ...(act.speech ? { speech: clampString(act.speech, 400, '') } : {}),
      ...(typeof act.stepNumber === 'number' ? { stepNumber: act.stepNumber } : {}),
      ...(act.color ? { color: act.color } : {}),
      ...(act.emphasis ? { emphasis: act.emphasis } : {}),
      ...(typeof act.clearBoard === 'boolean' ? { clearBoard: act.clearBoard } : {}),
      ...(act.highlightTarget ? { highlightTarget: clampString(act.highlightTarget, 60, '') } : {}),
      ...(act.robotEmotion ? { robotEmotion: act.robotEmotion } : {}),
      ...(act.robotGesture ? { robotGesture: act.robotGesture } : {}),
      ...(act.diagram
        ? {
            diagram: {
              diagramType: act.diagram.diagramType,
              ...(act.diagram.title ? { title: clampString(act.diagram.title, 48, '') } : {}),
              ...(Array.isArray(act.diagram.labels)
                ? { labels: act.diagram.labels.slice(0, 6).map((l) => clampString(String(l), 32, '')) }
                : {}),
              ...(act.diagram.equation ? { equation: clampString(act.diagram.equation, 60, '') } : {}),
              ...(act.diagram.note ? { note: clampString(act.diagram.note, 80, '') } : {}),
            },
          }
        : {}),
    })),
    completed: Boolean(item.completed),
  }));
}

export async function saveHomeworkHistoryToCloud(
  userId: string,
  record: HomeworkHistoryRecord,
  isNew: boolean
): Promise<void> {
  const cleanId = sanitizeId(record.id, 100);
  const path = `homeworkHistory/${cleanId}`;
  const items = clampHomeworkItems(record.items);
  if (items.length === 0) return;

  const totalItems = Math.max(1, Math.min(15, items.length));
  const completedItems = Math.max(
    0,
    Math.min(totalItems, items.filter((it) => it.completed).length)
  );
  const status: HomeworkHistoryRecord['status'] =
    completedItems >= totalItems || record.status === 'completed' ? 'completed' : 'in_progress';
  const teacherSummary = clampString(
    record.teacherSummary || 'Homework reviewed and taught step by step.',
    800,
    'Homework reviewed and taught step by step.'
  );

  try {
    if (isNew) {
      await setDoc(doc(db, 'homeworkHistory', cleanId), {
        userId,
        title: clampString(record.title, 120, 'Homework Session'),
        subject: clampString(record.subject, 80, 'General Studies'),
        gradeLevel: record.gradeLevel,
        language: record.language,
        uploadKind: record.uploadKind === 'syllabus' ? 'syllabus' : 'homework',
        completionSource:
          record.completionSource === 'student_completed' ? 'student_completed' : 'tutor_guided',
        status,
        totalItems,
        completedItems,
        items,
        teacherSummary,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'homeworkHistory', cleanId), {
        status,
        completedItems,
        items,
        teacherSummary,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchHomeworkHistoryFromCloud(
  userId: string
): Promise<HomeworkHistoryRecord[]> {
  const path = 'homeworkHistory';
  try {
    const q = query(collection(db, 'homeworkHistory'), where('userId', '==', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdTs = data.createdAt as Timestamp | undefined;
        const updatedTs = data.updatedAt as Timestamp | undefined;
        const items = Array.isArray(data.items)
          ? (data.items as SequentialHomeworkItem[])
          : [];
        return {
          id: d.id,
          userId: String(data.userId || userId),
          title: String(data.title || 'Homework Session'),
          subject: String(data.subject || 'General Studies'),
          gradeLevel: (data.gradeLevel as GradeLevel) || 'Class 8',
          language: (data.language as TeachingLanguage) || 'English',
          uploadKind:
            data.uploadKind === 'syllabus' ? ('syllabus' as const) : ('homework' as const),
          completionSource:
            data.completionSource === 'student_completed'
              ? ('student_completed' as const)
              : ('tutor_guided' as const),
          status:
            data.status === 'completed' ? ('completed' as const) : ('in_progress' as const),
          totalItems: Number(data.totalItems || items.length || 1),
          completedItems: Number(data.completedItems || 0),
          items,
          teacherSummary: String(data.teacherSummary || 'Homework saved.'),
          createdAtMs: createdTs ? createdTs.toMillis() : Date.now(),
          updatedAtMs: updatedTs ? updatedTs.toMillis() : Date.now(),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteHomeworkHistoryFromCloud(entryId: string): Promise<void> {
  const cleanId = sanitizeId(entryId, 100);
  const path = `homeworkHistory/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'homeworkHistory', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Student ID Registrations & Admin Date-Wise Records (PII Protected)
// ============================================================================

export function isAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.emailVerified) return false;
  return (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export function getTodayIsoDate(dateObj: Date = new Date()): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateStudentIdCode(dateStr: string = getTodayIsoDate()): string {
  const compactDate = dateStr.replace(/[^0-9]/g, '').slice(0, 8) || '20260101';
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `GG-${compactDate}-${suffix}`;
}

function normalizeRegistrationPayload(input: StudentRegistrationFormInput) {
  const mobileCleaned = input.mobileNo.replace(/[^0-9+\-\s]/g, '').trim().slice(0, STUDENT_ID_VALIDATION.mobileNoMax);
  const ageNum = Math.round(Number(input.age));
  return {
    studentName: clampString(input.studentName, STUDENT_ID_VALIDATION.studentNameMax, 'Student'),
    className: input.className,
    age: Math.max(STUDENT_ID_VALIDATION.ageMin, Math.min(STUDENT_ID_VALIDATION.ageMax, Number.isFinite(ageNum) ? ageNum : 10)),
    schoolName: clampString(input.schoolName, STUDENT_ID_VALIDATION.schoolNameMax, 'School'),
    fatherName: clampString(input.fatherName, STUDENT_ID_VALIDATION.parentNameMax, 'Father'),
    motherName: clampString(input.motherName, STUDENT_ID_VALIDATION.parentNameMax, 'Mother'),
    mobileNo: mobileCleaned,
    city: clampString(input.city, STUDENT_ID_VALIDATION.cityMax, 'City'),
    state: clampString(input.state, STUDENT_ID_VALIDATION.stateMax, 'State'),
  };
}

function mapDocToStudentRegistration(id: string, data: Record<string, unknown>): StudentRegistration {
  const createdTs = data.createdAt as Timestamp | undefined;
  const updatedTs = data.updatedAt as Timestamp | undefined;
  const createdMs = createdTs ? createdTs.toMillis() : Date.now();
  const updatedMs = updatedTs ? updatedTs.toMillis() : createdMs;
  return {
    id,
    studentIdCode: String(data.studentIdCode || id),
    userId: String(data.userId || ''),
    studentName: String(data.studentName || 'Student'),
    className: (data.className as GradeLevel) || 'Class 8',
    age: Number(data.age || 10),
    schoolName: String(data.schoolName || ''),
    fatherName: String(data.fatherName || ''),
    motherName: String(data.motherName || ''),
    mobileNo: String(data.mobileNo || ''),
    city: String(data.city || ''),
    state: String(data.state || ''),
    registrationDate: String(data.registrationDate || getTodayIsoDate(new Date(createdMs))),
    createdAtMs: createdMs,
    updatedAtMs: updatedMs,
    syncedToCloud: true,
  };
}

export async function saveStudentRegistrationToCloud(
  userId: string,
  input: StudentRegistrationFormInput,
  existing?: StudentRegistration | null
): Promise<StudentRegistration> {
  const normalized = normalizeRegistrationPayload(input);
  const canUpdateExisting = Boolean(existing?.id && existing?.syncedToCloud && existing?.userId === userId);
  const regId = canUpdateExisting
    ? sanitizeId(existing!.id, 100)
    : `reg_${userId.slice(0, 16)}_${Date.now()}`;
  const path = `studentRegistrations/${regId}`;
  const registrationDate = canUpdateExisting
    ? existing!.registrationDate
    : getTodayIsoDate();
  const studentIdCode = canUpdateExisting
    ? existing!.studentIdCode
    : existing?.studentIdCode || generateStudentIdCode(registrationDate);

  try {
    if (canUpdateExisting) {
      await updateDoc(doc(db, 'studentRegistrations', regId), {
        ...normalized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'studentRegistrations', regId), {
        studentIdCode,
        userId,
        ...normalized,
        registrationDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const now = Date.now();
    return {
      id: regId,
      studentIdCode,
      userId,
      ...normalized,
      registrationDate,
      createdAtMs: canUpdateExisting ? existing!.createdAtMs : now,
      updatedAtMs: now,
      syncedToCloud: true,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      canUpdateExisting ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function fetchMyStudentRegistration(
  userId: string
): Promise<StudentRegistration | null> {
  const path = 'studentRegistrations';
  try {
    const q = query(
      collection(db, 'studentRegistrations'),
      where('userId', '==', userId),
      limit(5)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const records = snap.docs
      .map((d) => mapDocToStudentRegistration(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return records[0] || null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllStudentRegistrationsForAdmin(): Promise<StudentRegistration[]> {
  const path = 'studentRegistrations';
  try {
    const q = query(collection(db, 'studentRegistrations'), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToStudentRegistration(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteStudentRegistrationFromCloud(registrationId: string): Promise<void> {
  const cleanId = sanitizeId(registrationId, 100);
  const path = `studentRegistrations/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'studentRegistrations', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Government Exam Prep Cloud Sync (Mocks + Daily Plan & Study Streak)
// ============================================================================

export async function saveGovtExamMockToCloud(
  userId: string,
  item: GovtMockHistoryItem
): Promise<void> {
  const cleanId = sanitizeId(item.id, 100);
  const path = `govtExamMocks/${cleanId}`;
  const wrongTags = Array.isArray(item.wrongTags)
    ? item.wrongTags.slice(0, 10).map((t) => clampString(String(t), 48, 'General'))
    : [];
  try {
    await setDoc(doc(db, 'govtExamMocks', cleanId), {
      userId,
      examName: clampString(item.examName, 90, 'Government Exam'),
      subjectLabel: clampString(item.subjectLabel, 90, 'Full Mix'),
      totalQuestions: Math.max(1, Math.min(50, Math.round(item.totalQuestions || 1))),
      correct: Math.max(0, Math.min(50, Math.round(item.correct || 0))),
      wrong: Math.max(0, Math.min(50, Math.round(item.wrong || 0))),
      skipped: Math.max(0, Math.min(50, Math.round(item.skipped || 0))),
      netScore: Math.max(-100, Math.min(500, Number(Number(item.netScore || 0).toFixed(2)))),
      maxScore: Math.max(1, Math.min(500, Number(Number(item.maxScore || 1).toFixed(2)))),
      accuracyPct: Math.max(0, Math.min(100, Math.round(item.accuracyPct || 0))),
      wrongTags,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchGovtExamMocksFromCloud(
  userId: string
): Promise<GovtMockHistoryItem[]> {
  const path = 'govtExamMocks';
  try {
    const q = query(collection(db, 'govtExamMocks'), where('userId', '==', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | undefined;
        return {
          id: d.id,
          examName: String(data.examName || 'Government Exam'),
          subjectLabel: String(data.subjectLabel || 'Full Mix'),
          totalQuestions: Number(data.totalQuestions || 0),
          correct: Number(data.correct || 0),
          wrong: Number(data.wrong || 0),
          skipped: Number(data.skipped || 0),
          netScore: Number(data.netScore || 0),
          maxScore: Number(data.maxScore || 0),
          accuracyPct: Number(data.accuracyPct || 0),
          wrongTags: Array.isArray(data.wrongTags)
            ? data.wrongTags.map((t) => String(t))
            : [],
          completedAtMs: ts ? ts.toMillis() : Date.now(),
        };
      })
      .sort((a, b) => b.completedAtMs - a.completedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteGovtExamMockFromCloud(mockId: string): Promise<void> {
  const cleanId = sanitizeId(mockId, 100);
  const path = `govtExamMocks/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'govtExamMocks', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function clampDailyTasks(tasks: GovtDailyTask[]): GovtDailyTask[] {
  return (tasks || []).slice(0, 12).map((t, idx) => ({
    id: sanitizeId(t.id || `task_${idx + 1}`, 48),
    title: clampString(t.title || 'Study Task', 120, 'Study Task'),
    subjectTag: clampString(t.subjectTag || 'General', 40, 'General'),
    done: Boolean(t.done),
  }));
}

export async function saveGovtExamPlanToCloud(
  userId: string,
  plan: GovtExamPlan
): Promise<void> {
  const path = `govtExamPlans/${userId}`;
  const validDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(plan.lastActiveDate)
    ? plan.lastActiveDate
    : getTodayIsoDate();
  try {
    await setDoc(doc(db, 'govtExamPlans', userId), {
      userId,
      targetExamId: clampString(plan.targetExamId || 'ssc', 40, 'ssc'),
      customExamName: (plan.customExamName || '').trim().slice(0, 80),
      dailyHours: clampString(plan.dailyHours || '2 hrs', 24, '2 hrs'),
      targetWeeks: clampString(plan.targetWeeks || '8 weeks', 24, '8 weeks'),
      streakCount: Math.max(0, Math.min(5000, Math.round(plan.streakCount || 0))),
      lastActiveDate: validDate,
      tasks: clampDailyTasks(plan.tasks),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchGovtExamPlanFromCloud(
  userId: string
): Promise<GovtExamPlan | null> {
  const path = `govtExamPlans/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'govtExamPlans', userId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const ts = data.updatedAt as Timestamp | undefined;
    return {
      targetExamId: String(data.targetExamId || 'ssc'),
      customExamName: String(data.customExamName || ''),
      dailyHours: String(data.dailyHours || '2 hrs'),
      targetWeeks: String(data.targetWeeks || '8 weeks'),
      streakCount: Number(data.streakCount || 0),
      lastActiveDate: String(data.lastActiveDate || getTodayIsoDate()),
      tasks: Array.isArray(data.tasks) ? clampDailyTasks(data.tasks as GovtDailyTask[]) : [],
      updatedAtMs: ts ? ts.toMillis() : Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function publishGovtLeaderboardEntry(
  userId: string,
  entry: Omit<GovtLeaderboardEntry, 'userId' | 'updatedAtMs'>
): Promise<void> {
  const path = `govtExamLeaderboard/${userId}`;
  try {
    await setDoc(doc(db, 'govtExamLeaderboard', userId), {
      userId,
      displayName: clampString(entry.displayName || 'Aspirant', 40, 'Aspirant'),
      examShortName: clampString(entry.examShortName || 'SSC', 24, 'SSC'),
      bestAccuracyPct: Math.max(0, Math.min(100, Math.round(entry.bestAccuracyPct || 0))),
      totalMocks: Math.max(0, Math.min(10000, Math.round(entry.totalMocks || 0))),
      streakCount: Math.max(0, Math.min(5000, Math.round(entry.streakCount || 0))),
      bestNetScore: Math.max(-100, Math.min(500, Number(Number(entry.bestNetScore || 0).toFixed(2)))),
      bestMaxScore: Math.max(1, Math.min(500, Number(Number(entry.bestMaxScore || 1).toFixed(2)))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchGovtLeaderboard(
  examFilter?: string
): Promise<GovtLeaderboardEntry[]> {
  const path = 'govtExamLeaderboard';
  try {
    const cleanFilter = examFilter && examFilter !== 'All' ? examFilter.slice(0, 24) : null;
    const q = cleanFilter
      ? query(
          collection(db, 'govtExamLeaderboard'),
          where('examShortName', '==', cleanFilter),
          limit(25)
        )
      : query(
          collection(db, 'govtExamLeaderboard'),
          where('bestAccuracyPct', '>=', 0),
          limit(30)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.updatedAt as Timestamp | undefined;
        return {
          userId: String(data.userId || d.id),
          displayName: String(data.displayName || 'Aspirant'),
          examShortName: String(data.examShortName || 'SSC'),
          bestAccuracyPct: Number(data.bestAccuracyPct || 0),
          totalMocks: Number(data.totalMocks || 0),
          streakCount: Number(data.streakCount || 0),
          bestNetScore: Number(data.bestNetScore || 0),
          bestMaxScore: Number(data.bestMaxScore || 1),
          updatedAtMs: ts ? ts.toMillis() : Date.now(),
        };
      })
      .sort((a, b) => {
        if (b.bestAccuracyPct !== a.bestAccuracyPct) return b.bestAccuracyPct - a.bestAccuracyPct;
        if (b.totalMocks !== a.totalMocks) return b.totalMocks - a.totalMocks;
        return b.streakCount - a.streakCount;
      })
      .slice(0, 25);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
