import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  BOARD_BY_ID,
  classifyDomainTrust,
  normalizeHostname,
} from './src/data/educationBoards.ts';
import { requireVerifiedAdmin } from './src/server/authGuard.ts';
import {
  invalidateCurriculumRagCache,
  retrieveApprovedCurriculumChunks,
} from './src/server/curriculumRag.ts';
import { curriculumStore, PDF_STORAGE_DIR } from './src/server/curriculumStore.ts';
import { discoverOfficialSyllabi } from './src/server/syllabusDiscovery.ts';
import { extractSyllabusFromDocument } from './src/server/syllabusExtractor.ts';
import { downloadAndStoreVerifiedPdf } from './src/server/syllabusPdfService.ts';
import {
  isDiscoveryPipelineRunning,
  refreshSchedulerTimer,
  runDiscoveryPipeline,
  runPipelineForTarget,
  startCurriculumScheduler,
} from './src/server/syllabusScheduler.ts';
import {
  benchmarkFreeModels,
  getOpenRouterAdminOverview,
  getOpenRouterPublicStatus,
  isOpenRouterConfigured,
  setPinnedOpenRouterModel,
  startOpenRouterModelSync,
  syncOpenRouterFreeModels,
} from './src/server/openRouterService.ts';
import type {
  CurriculumBoardId,
  CurriculumType,
  EducationBoardDef,
  SchedulerTarget,
  StreamType,
} from './src/types/curriculumEngine.ts';
import {
  generateSequentialHomeworkPlan,
  generateTeachingSequence,
  solveStudentHomework,
  synthesizeTeacherSpeech,
  transcribeStudentAudio,
} from './src/server/geminiTeacher.ts';
import {
  evaluateVivaAnswer,
  generateCurrentAffairsCapsule,
  generateGovtExamMockTest,
  generateStudySheet,
  generateTutorQuiz,
  generateVivaQuestion,
  parseStudentSyllabus,
} from './src/server/geminiTutorSuite.ts';
import { attachLiveTeacherSession } from './src/server/liveTeacherBridge.ts';
import {
  GRADE_LEVELS,
  TEACHING_LANGUAGES,
  TEACHING_MODES,
  type ActiveQuizState,
  type ActiveSyllabusContext,
  type AutonomousSessionState,
  type ClassroomChatEntry,
  type ClassroomParticipant,
  type GradeLevel,
  type HomeworkAttachment,
  type SessionMemoryContext,
  type SharedClassroomState,
  type TeachingAction,
  type TeachingLanguage,
  type TeachingMode,
} from './src/types/classroom.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = IS_PROD ? Number(process.env.PORT) || 3000 : 3000;

// Server-authoritative in-memory classroom state (extensible to Redis/PubSub for horizontal scale)
interface RoomRuntime {
  state: SharedClassroomState;
  sockets: Map<string, WebSocket>;
}

const rooms = new Map<string, RoomRuntime>();

function createDefaultRoom(roomId: string, roomTitle: string, activeTopic: string): RoomRuntime {
  const runtime: RoomRuntime = {
    state: {
      roomId,
      roomTitle,
      activeTopic,
      participants: [],
      activeSpeakerClientId: null,
      activeSpeakerName: null,
      messages: [
        {
          id: `welcome_${roomId}`,
          authorId: 'professor-nova',
          authorName: 'Professor Nova',
          role: 'teacher',
          content:
            'Hello students! Welcome to Guru Gyan AI, your personal AI Guru. Learn with me! मैं English, Hindi, Punjabi किसी भी भाषा में आपके साथ बात कर सकती हूँ। मुझसे बात करने के लिए नीचे दिए गए Camera ऑप्शन पर क्लिक करो!',
          language: 'Hinglish',
          timestamp: Date.now(),
        },
      ],
      activeQuiz: null,
      latestActions: [],
      updatedAt: Date.now(),
    },
    sockets: new Map(),
  };
  rooms.set(roomId, runtime);
  return runtime;
}

createDefaultRoom(
  'open-classroom-101',
  'GURUGYAN AI · Main Studio',
  ''
);
createDefaultRoom(
  'science-hall-202',
  'Science & STEM · Studio 202',
  ''
);
createDefaultRoom(
  'seminar-303',
  'Higher Studies · Seminar 303',
  ''
);

function sanitizeRoomId(raw: unknown): string {
  if (typeof raw !== 'string') return 'open-classroom-101';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64);
  if (cleaned === 'math-lab-101') return 'open-classroom-101';
  return cleaned.length >= 2 ? cleaned : 'open-classroom-101';
}

function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Student';
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 60);
  return cleaned.length > 0 ? cleaned : 'Student';
}

function validateGradeLevel(raw: unknown): GradeLevel {
  if (typeof raw === 'string' && (GRADE_LEVELS as string[]).includes(raw)) {
    return raw as GradeLevel;
  }
  return 'Class 8';
}

function validateLanguage(raw: unknown): TeachingLanguage {
  if (typeof raw === 'string' && (TEACHING_LANGUAGES as string[]).includes(raw)) {
    return raw as TeachingLanguage;
  }
  return 'English';
}

function validateTeachingMode(raw: unknown): TeachingMode {
  if (typeof raw === 'string' && (TEACHING_MODES as string[]).includes(raw)) {
    return raw as TeachingMode;
  }
  return 'EXPLAIN';
}

function getOrCreateRoom(roomId: string, title?: string): RoomRuntime {
  const cleanId = sanitizeRoomId(roomId);
  const existing = rooms.get(cleanId);
  if (existing) return existing;
  const cleanTitle =
    typeof title === 'string' && title.trim().length >= 2
      ? title.trim().slice(0, 80)
      : `Classroom · ${cleanId}`;
  return createDefaultRoom(cleanId, cleanTitle, '');
}

function broadcastRoomEvent(room: RoomRuntime, payload: Record<string, unknown>) {
  const serialized = JSON.stringify(payload);
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function broadcastRoomState(room: RoomRuntime) {
  room.state.updatedAt = Date.now();
  broadcastRoomEvent(room, {
    type: 'room:state',
    state: room.state,
  });
}

function appendRoomMessage(room: RoomRuntime, entry: ClassroomChatEntry) {
  if (room.state.messages.some((m) => m.id === entry.id)) return;
  room.state.messages = [...room.state.messages.slice(-49), entry];
}

function extractQuizFromActions(actions: TeachingAction[]): ActiveQuizState | null {
  const askAction = actions.find(
    (a) =>
      a.type === 'ASK_QUESTION' &&
      a.question &&
      Array.isArray(a.choices) &&
      a.choices.length >= 2
  );
  if (!askAction || !askAction.question || !askAction.choices) return null;
  return {
    id: `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    question: askAction.question,
    choices: askAction.choices.slice(0, 4),
    correctChoiceIndex:
      typeof askAction.correctChoiceIndex === 'number'
        ? askAction.correctChoiceIndex
        : undefined,
    votes: {},
    revealed: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '26mb' }));

  // ============================================================================
  // Autonomous Syllabus Discovery, Verification & Download Engine Endpoints
  // ============================================================================

  // Public read-only: Boards, Academic Sessions, and STRICTLY APPROVED Curricula
  app.get('/api/curriculum/boards', (_req, res) => {
    res.json({ boards: curriculumStore.getBoards().filter((b) => b.enabled) });
  });

  app.get('/api/curriculum/sessions', (_req, res) => {
    res.json({ sessions: curriculumStore.getAcademicSessions() });
  });

  app.get('/api/curriculum/approved', (req, res) => {
    const boardId = typeof req.query.boardId === 'string' ? req.query.boardId.trim() : '';
    const academicYear =
      typeof req.query.academicYear === 'string' ? req.query.academicYear.trim() : '';
    const className = typeof req.query.className === 'string' ? req.query.className.trim() : '';
    const subject = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';
    const instituteId =
      typeof req.query.instituteId === 'string' ? req.query.instituteId.trim() : '';

    const approved = curriculumStore.getApprovedDocuments().filter((doc) => {
      // Multi-tenant isolation: only public official docs OR matching instituteId
      if (!doc.isPublicOfficial && (!instituteId || doc.instituteId !== instituteId)) {
        return false;
      }
      if (boardId && boardId !== 'all' && doc.boardId !== boardId) return false;
      if (academicYear && doc.academicYear !== academicYear) return false;
      if (
        className &&
        !doc.className.toLowerCase().includes(className.toLowerCase()) &&
        !className.toLowerCase().includes(doc.className.toLowerCase())
      ) {
        return false;
      }
      if (
        subject &&
        subject.toLowerCase() !== 'all' &&
        !doc.subject.toLowerCase().includes(subject.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    res.json({ documents: approved });
  });

  app.post('/api/curriculum/rag/search', (req, res) => {
    const body = req.body ?? {};
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 400) : '';
    if (!query) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }
    const chunks = retrieveApprovedCurriculumChunks(
      query,
      {
        boardId: typeof body.boardId === 'string' ? body.boardId : undefined,
        academicYear: typeof body.academicYear === 'string' ? body.academicYear : undefined,
        className: typeof body.className === 'string' ? body.className : undefined,
        subject: typeof body.subject === 'string' ? body.subject : undefined,
        instituteId: typeof body.instituteId === 'string' ? body.instituteId : undefined,
      },
      Math.min(8, Math.max(1, Number(body.topK) || 5))
    );
    res.json({ chunks });
  });

  // Verified Super-Admin endpoints — strictly guarded by Firebase ID Token verification
  app.get('/api/curriculum/admin/overview', requireVerifiedAdmin, (_req, res) => {
    res.json({
      stats: curriculumStore.getReportingStats(),
      boards: curriculumStore.getBoards(),
      sessions: curriculumStore.getAcademicSessions(),
      candidates: curriculumStore.getCandidates(),
      documents: curriculumStore.getDocuments(),
      notifications: curriculumStore.getNotifications(),
      jobLogs: curriculumStore.getJobLogs(),
      scheduler: curriculumStore.getSchedulerConfig(),
      pipelineRunning: isDiscoveryPipelineRunning(),
    });
  });

  app.post('/api/curriculum/admin/discover', requireVerifiedAdmin, async (req, res) => {
    try {
      const body = req.body ?? {};
      const boardId = (typeof body.boardId === 'string' ? body.boardId : 'cbse') as CurriculumBoardId;
      const academicYear =
        typeof body.academicYear === 'string' && body.academicYear.trim()
          ? body.academicYear.trim().slice(0, 16)
          : curriculumStore.getAcademicSessions()[0] || '2026-27';
      const className =
        typeof body.className === 'string' && body.className.trim()
          ? body.className.trim().slice(0, 40)
          : 'Class 10';
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim().slice(0, 80)
          : 'Mathematics';
      const stream = (typeof body.stream === 'string' ? body.stream : 'General') as StreamType;
      const curriculumType = (
        typeof body.curriculumType === 'string' ? body.curriculumType : 'official_syllabus'
      ) as CurriculumType;

      const result = await discoverOfficialSyllabi({
        boardId,
        academicYear,
        className,
        subject,
        stream,
        curriculumType,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Official source discovery failed.';
      console.error('[api/curriculum/admin/discover]', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/curriculum/admin/download', requireVerifiedAdmin, async (req, res) => {
    try {
      const body = req.body ?? {};
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url) {
        res.status(400).json({ error: 'PDF URL is required.' });
        return;
      }
      const boardId = (typeof body.boardId === 'string' ? body.boardId : 'cbse') as CurriculumBoardId;
      const board = BOARD_BY_ID[boardId] || BOARD_BY_ID.cbse;
      const academicYear =
        typeof body.academicYear === 'string' && body.academicYear.trim()
          ? body.academicYear.trim().slice(0, 16)
          : curriculumStore.getAcademicSessions()[0] || '2026-27';
      const className =
        typeof body.className === 'string' && body.className.trim()
          ? body.className.trim().slice(0, 40)
          : 'Class 10';
      const stream = (typeof body.stream === 'string' ? body.stream : 'General') as StreamType;
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim().slice(0, 80)
          : 'General';
      const curriculumType = (
        typeof body.curriculumType === 'string' ? body.curriculumType : 'official_syllabus'
      ) as CurriculumType;
      const autoExtract = body.autoExtract !== false;

      const dl = await downloadAndStoreVerifiedPdf(url, boardId);
      if (dl.duplicate && dl.existingDocumentId) {
        const existing = curriculumStore.getDocumentById(dl.existingDocumentId);
        curriculumStore.linkCandidateToDocument(url, dl.existingDocumentId);
        res.json({ duplicate: true, document: existing });
        return;
      }

      const version = curriculumStore.getNextVersionForSlot({
        boardId,
        academicYear,
        className,
        subject,
        curriculumType,
      });
      const nowIso = new Date().toISOString();
      const docId = `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      let doc = curriculumStore.upsertDocument({
        id: docId,
        boardId,
        boardName: board.shortName,
        academicYear,
        className,
        stream,
        subject,
        curriculumType,
        version,
        title:
          typeof body.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 140)
            : dl.fileName,
        sourceUrl: dl.finalUrl,
        sourcePageUrl: typeof body.sourcePageUrl === 'string' ? body.sourcePageUrl : url,
        domain: dl.domain,
        trustTier: dl.trustTier,
        fileName: dl.fileName,
        storageFile: dl.storageFile,
        fileSizeBytes: dl.fileSizeBytes,
        sha256Hash: dl.sha256Hash,
        contentType: dl.contentType,
        downloadedAt: nowIso,
        downloadAttempts: 1,
        approvalStatus: 'downloaded',
        missingAlerts: [],
        isPublicOfficial: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      curriculumStore.linkCandidateToDocument(url, docId);

      if (autoExtract) {
        doc = await extractSyllabusFromDocument(docId);
      }

      res.json({ duplicate: false, document: doc });
    } catch (err) {
      curriculumStore.incrementCounter('failedDownloads', 1);
      const message = err instanceof Error ? err.message : 'PDF download failed.';
      console.error('[api/curriculum/admin/download]', message);
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/curriculum/admin/run-pipeline', requireVerifiedAdmin, async (req, res) => {
    try {
      const body = req.body ?? {};
      const target: SchedulerTarget = {
        boardId: (typeof body.boardId === 'string' ? body.boardId : 'cbse') as CurriculumBoardId,
        academicYear:
          typeof body.academicYear === 'string' && body.academicYear.trim()
            ? body.academicYear.trim().slice(0, 16)
            : curriculumStore.getAcademicSessions()[0] || '2026-27',
        className:
          typeof body.className === 'string' && body.className.trim()
            ? body.className.trim().slice(0, 40)
            : 'Class 10',
        subject:
          typeof body.subject === 'string' && body.subject.trim()
            ? body.subject.trim().slice(0, 80)
            : 'Mathematics',
        curriculumType: (
          typeof body.curriculumType === 'string' ? body.curriculumType : 'official_syllabus'
        ) as CurriculumType,
      };
      const log = await runPipelineForTarget(target, 'manual', 2);
      res.json({ log, stats: curriculumStore.getReportingStats() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Autonomous discovery pipeline failed.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/curriculum/admin/upload-pdf', requireVerifiedAdmin, async (req, res) => {
    try {
      const body = req.body ?? {};
      const base64Raw = typeof body.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
      const cleanBase64 = base64Raw.includes(',') ? base64Raw.split(',')[1] : base64Raw;
      if (!cleanBase64 || cleanBase64.length < 100) {
        res.status(400).json({ error: 'Valid PDF file data is required.' });
        return;
      }
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length > 20 * 1024 * 1024) {
        res.status(413).json({ error: 'Uploaded PDF exceeds 20 MB limit.' });
        return;
      }
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'Uploaded file is not a valid PDF (%PDF- signature missing).' });
        return;
      }

      const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
      const existing = curriculumStore.findDocumentByHash(sha256Hash);
      if (existing) {
        curriculumStore.incrementCounter('duplicateSkipped', 1);
        res.json({ duplicate: true, document: existing });
        return;
      }

      const storageFile = `${sha256Hash}.pdf`;
      fs.mkdirSync(PDF_STORAGE_DIR, { recursive: true });
      const safePath = curriculumStore.getSafePdfPath(storageFile);
      if (!safePath) {
        res.status(500).json({ error: 'Invalid storage path.' });
        return;
      }
      fs.writeFileSync(`${safePath}.tmp`, buffer);
      fs.renameSync(`${safePath}.tmp`, safePath);

      const boardId = (typeof body.boardId === 'string' ? body.boardId : 'cbse') as CurriculumBoardId;
      const board = BOARD_BY_ID[boardId] || BOARD_BY_ID.cbse;
      const academicYear =
        typeof body.academicYear === 'string' && body.academicYear.trim()
          ? body.academicYear.trim().slice(0, 16)
          : curriculumStore.getAcademicSessions()[0] || '2026-27';
      const className =
        typeof body.className === 'string' && body.className.trim()
          ? body.className.trim().slice(0, 40)
          : 'Class 10';
      const stream = (typeof body.stream === 'string' ? body.stream : 'General') as StreamType;
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim().slice(0, 80)
          : 'General';
      const curriculumType = (
        typeof body.curriculumType === 'string' ? body.curriculumType : 'official_syllabus'
      ) as CurriculumType;
      const sourceUrl =
        typeof body.sourceUrl === 'string' && /^https?:\/\//i.test(body.sourceUrl.trim())
          ? body.sourceUrl.trim()
          : 'https://manual-upload.local/admin-import';
      const domain = normalizeHostname(sourceUrl);
      const trustTier = classifyDomainTrust(domain, boardId);
      const version = curriculumStore.getNextVersionForSlot({
        boardId,
        academicYear,
        className,
        subject,
        curriculumType,
      });

      const fileName = path
        .basename(typeof body.fileName === 'string' ? body.fileName : 'syllabus.pdf')
        .replace(/[^a-zA-Z0-9._\-]/g, '_')
        .slice(0, 90);
      const nowIso = new Date().toISOString();
      const docId = `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      let doc = curriculumStore.upsertDocument({
        id: docId,
        boardId,
        boardName: board.shortName,
        academicYear,
        className,
        stream,
        subject,
        curriculumType,
        version,
        title:
          typeof body.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 140)
            : fileName,
        sourceUrl,
        sourcePageUrl: sourceUrl,
        domain,
        trustTier,
        fileName: fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`,
        storageFile,
        fileSizeBytes: buffer.length,
        sha256Hash,
        contentType: 'application/pdf',
        downloadedAt: nowIso,
        downloadAttempts: 1,
        approvalStatus: 'downloaded',
        missingAlerts: [],
        instituteId: typeof body.instituteId === 'string' && body.instituteId.trim() ? body.instituteId.trim() : undefined,
        isPublicOfficial: !(typeof body.instituteId === 'string' && body.instituteId.trim()),
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      if (body.autoExtract !== false) {
        doc = await extractSyllabusFromDocument(docId);
      }

      res.json({ duplicate: false, document: doc });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'PDF upload failed.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/curriculum/admin/documents/:id/extract', requireVerifiedAdmin, async (req, res) => {
    try {
      const doc = await extractSyllabusFromDocument(String(req.params.id));
      res.json({ document: doc });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Extraction failed.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/curriculum/admin/documents/:id/approve', requireVerifiedAdmin, (req, res) => {
    const doc = curriculumStore.getDocumentById(String(req.params.id));
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const adminUser = (req as express.Request & { adminUser?: { email: string } }).adminUser;
    const nowIso = new Date().toISOString();
    const updated = curriculumStore.upsertDocument({
      ...doc,
      approvalStatus: 'approved',
      approvedBy: adminUser?.email || 'verified-admin',
      approvedAt: nowIso,
      rejectedReason: undefined,
      rejectedAt: undefined,
      updatedAt: nowIso,
    });
    invalidateCurriculumRagCache();
    curriculumStore.addNotification({
      kind: 'approved',
      title: `Approved for Professor Nova: ${doc.boardName} ${doc.className} ${doc.subject}`,
      message: `Session ${doc.academicYear} (v${doc.version}) is now active in Professor Nova's verified RAG index.`,
      boardId: doc.boardId,
      academicYear: doc.academicYear,
      documentId: doc.id,
    });
    res.json({ document: updated });
  });

  app.post('/api/curriculum/admin/documents/:id/reject', requireVerifiedAdmin, (req, res) => {
    const doc = curriculumStore.getDocumentById(String(req.params.id));
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 300)
        : 'Rejected during admin syllabus verification review.';
    const nowIso = new Date().toISOString();
    const updated = curriculumStore.upsertDocument({
      ...doc,
      approvalStatus: 'rejected',
      rejectedReason: reason,
      rejectedAt: nowIso,
      updatedAt: nowIso,
    });
    invalidateCurriculumRagCache();
    curriculumStore.addNotification({
      kind: 'rejected',
      title: `Rejected: ${doc.boardName} ${doc.className} ${doc.subject}`,
      message: reason,
      boardId: doc.boardId,
      academicYear: doc.academicYear,
      documentId: doc.id,
    });
    res.json({ document: updated });
  });

  app.delete('/api/curriculum/admin/documents/:id', requireVerifiedAdmin, (req, res) => {
    const ok = curriculumStore.deleteDocument(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    invalidateCurriculumRagCache();
    res.json({ deleted: true });
  });

  app.post('/api/curriculum/admin/boards', requireVerifiedAdmin, (req, res) => {
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const shortName = typeof body.shortName === 'string' ? body.shortName.trim().slice(0, 24) : '';
    if (!name || !shortName) {
      res.status(400).json({ error: 'Board name and short name are required.' });
      return;
    }
    const rawId = shortName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24);
    const officialDomains = Array.isArray(body.officialDomains)
      ? body.officialDomains.filter((d: unknown): d is string => typeof d === 'string').slice(0, 8)
      : [];
    const newBoard: EducationBoardDef = {
      id: (rawId || 'custom') as CurriculumBoardId,
      shortName,
      name,
      nameHi: typeof body.nameHi === 'string' ? body.nameHi.trim().slice(0, 100) : name,
      namePa: typeof body.namePa === 'string' ? body.namePa.trim().slice(0, 100) : name,
      country: 'India',
      region: typeof body.region === 'string' ? body.region.trim().slice(0, 60) : 'Custom',
      officialDomains,
      seedPortalUrls: [],
      supportsStreams: Boolean(body.supportsStreams),
      enabled: true,
      isCustom: true,
    };
    const saved = curriculumStore.upsertBoard(newBoard);
    res.json({ board: saved, boards: curriculumStore.getBoards() });
  });

  app.patch('/api/curriculum/admin/boards/:id', requireVerifiedAdmin, (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    const updated = curriculumStore.toggleBoardEnabled(
      String(req.params.id) as CurriculumBoardId,
      enabled
    );
    if (!updated) {
      res.status(404).json({ error: 'Board not found.' });
      return;
    }
    res.json({ board: updated, boards: curriculumStore.getBoards() });
  });

  app.post('/api/curriculum/admin/sessions', requireVerifiedAdmin, (req, res) => {
    try {
      const session = typeof req.body?.session === 'string' ? req.body.session : '';
      const sessions = curriculumStore.addAcademicSession(session);
      res.json({ sessions });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid session.' });
    }
  });

  app.patch('/api/curriculum/admin/scheduler', requireVerifiedAdmin, (req, res) => {
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
    if (body.intervalHours !== undefined) patch.intervalHours = Number(body.intervalHours);
    if (Array.isArray(body.targets)) patch.targets = body.targets.slice(0, 20);
    const updated = curriculumStore.updateSchedulerConfig(patch);
    refreshSchedulerTimer();
    res.json({ scheduler: curriculumStore.getSchedulerConfig(), stats: curriculumStore.getReportingStats() });
  });

  app.post('/api/curriculum/admin/scheduler/run-now', requireVerifiedAdmin, async (_req, res) => {
    if (isDiscoveryPipelineRunning()) {
      res.status(409).json({ error: 'A discovery pipeline run is already in progress.' });
      return;
    }
    const result = await runDiscoveryPipeline({ triggeredBy: 'manual' });
    res.json({ ...result, stats: curriculumStore.getReportingStats() });
  });

  app.post('/api/curriculum/admin/notifications/read-all', requireVerifiedAdmin, (_req, res) => {
    curriculumStore.markAllNotificationsRead();
    res.json({ ok: true });
  });

  // Safe authenticated PDF streaming for Admin preview
  app.get('/api/curriculum/admin/pdf/:id', requireVerifiedAdmin, (req, res) => {
    const doc = curriculumStore.getDocumentById(String(req.params.id));
    if (!doc || !doc.storageFile) {
      res.status(404).json({ error: 'PDF document not found.' });
      return;
    }
    const safePath = curriculumStore.getSafePdfPath(doc.storageFile);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Stored PDF file missing.' });
      return;
    }
    const safeFileName = path.basename(doc.fileName || 'syllabus.pdf').replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeFileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox");
    fs.createReadStream(safePath).pipe(res);
  });

  // ============================================================================
  // OpenRouter Free Models Auto-Discovery, Speed Ranking & Admin Controls
  // ============================================================================

  // Public non-secret status summary
  app.get('/api/openrouter/status', (_req, res) => {
    res.json(getOpenRouterPublicStatus());
  });

  // Admin-only full ranked catalog & telemetry
  app.get('/api/openrouter/admin/models', requireVerifiedAdmin, (_req, res) => {
    res.json(getOpenRouterAdminOverview());
  });

  app.post('/api/openrouter/admin/sync', requireVerifiedAdmin, async (_req, res) => {
    const syncLog = await syncOpenRouterFreeModels('manual');
    res.json({
      syncLog,
      overview: getOpenRouterAdminOverview(),
    });
  });

  app.post('/api/openrouter/admin/benchmark', requireVerifiedAdmin, async (req, res) => {
    try {
      const maxModels = Math.min(14, Math.max(1, Number(req.body?.maxModels) || 10));
      const result = await benchmarkFreeModels(maxModels);
      res.json({
        result,
        overview: getOpenRouterAdminOverview(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Speed benchmark failed.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/openrouter/admin/prefer', requireVerifiedAdmin, (req, res) => {
    try {
      const rawId = req.body?.modelId;
      const modelId = rawId === null || rawId === '' ? null : typeof rawId === 'string' ? rawId : null;
      const status = setPinnedOpenRouterModel(modelId);
      res.json({ status, overview: getOpenRouterAdminOverview() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not update preferred model.';
      res.status(400).json({ error: message });
    }
  });

  // Health & room list endpoints
  app.get('/api/health', (_req, res) => {
    const orStatus = getOpenRouterPublicStatus();
    res.json({
      status: 'ok',
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      hasOpenRouterKey: isOpenRouterConfigured(),
      openRouterFreeModels: orStatus.activeFreeModels,
      openRouterPreferredModel: orStatus.preferredModelId,
      activeRooms: rooms.size,
      phase: 5,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      roomId: r.state.roomId,
      roomTitle: r.state.roomTitle,
      activeTopic: r.state.activeTopic,
      participantCount: r.state.participants.length,
    }));
    res.json({ rooms: list });
  });

  // Server-side Gemini AI Teacher structured teaching response
  app.post('/api/teacher/respond', async (req, res) => {
    try {
      const body = req.body ?? {};
      const question =
        typeof body.question === 'string' ? body.question.trim().slice(0, 1200) : '';
      if (!question) {
        res.status(400).json({ error: 'Please provide a question or answer for Professor Nova.' });
        return;
      }

      const studentName = sanitizeDisplayName(body.studentName);
      const studentUid =
        typeof body.studentUid === 'string' && body.studentUid.trim()
          ? body.studentUid.trim().slice(0, 128)
          : 'guest';
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);
      const teachingMode = validateTeachingMode(body.teachingMode);
      const roomId = sanitizeRoomId(body.roomId);
      const currentTopic =
        typeof body.currentTopic === 'string'
          ? body.currentTopic.trim().slice(0, 140)
          : undefined;
      const sessionMemory =
        typeof body.sessionMemory === 'object' && body.sessionMemory !== null
          ? (body.sessionMemory as Partial<SessionMemoryContext>)
          : undefined;
      const autonomousSession =
        typeof body.autonomousSession === 'object' && body.autonomousSession !== null
          ? (body.autonomousSession as Partial<AutonomousSessionState>)
          : undefined;

      const room = getOrCreateRoom(roomId);
      const recentHistory = room.state.messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      appendRoomMessage(room, {
        id: `msg_s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        authorId: studentUid,
        authorName: studentName,
        role: 'student',
        content: question,
        language,
        timestamp: Date.now(),
      });
      broadcastRoomState(room);

      const syllabusContext =
        typeof body.syllabusContext === 'object' && body.syllabusContext !== null
          ? (body.syllabusContext as ActiveSyllabusContext)
          : undefined;

      const lessonResponse = await generateTeachingSequence({
        question,
        studentName,
        gradeLevel,
        language,
        teachingMode,
        currentTopic: currentTopic || room.state.activeTopic || undefined,
        syllabusContext,
        sessionMemory,
        autonomousSession,
        recentHistory,
      });

      const spokenCombined = lessonResponse.actions
        .filter((a) => a.speech)
        .map((a) => a.speech)
        .join(' ');

      room.state.activeTopic = lessonResponse.topic;
      room.state.latestActions = lessonResponse.actions;
      const quiz = extractQuizFromActions(lessonResponse.actions);
      if (quiz) {
        room.state.activeQuiz = quiz;
      }

      appendRoomMessage(room, {
        id: `msg_t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        authorId: 'professor-nova',
        authorName: 'Professor Nova',
        role: 'teacher',
        content: spokenCombined || lessonResponse.summary,
        language,
        timestamp: Date.now(),
      });

      broadcastRoomState(room);
      broadcastRoomEvent(room, {
        type: 'teacher:actions',
        originClientId: typeof body.clientId === 'string' ? body.clientId : null,
        topic: lessonResponse.topic,
        language,
        actions: lessonResponse.actions,
      });

      res.json(lessonResponse);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to generate AI teacher response.';
      console.error('[api/teacher/respond]', message);
      res.status(502).json({ error: message });
    }
  });

  // Phase 3 Server-Sent Events (SSE) Streaming Teaching Events endpoint
  app.post('/api/teacher/stream', async (req, res) => {
    try {
      const body = req.body ?? {};
      const question =
        typeof body.question === 'string' ? body.question.trim().slice(0, 1200) : '';
      if (!question) {
        res.status(400).json({ error: 'Please provide a question or answer for Professor Nova.' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const sendSseEvent = (event: string, payload: unknown) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      };

      const studentName = sanitizeDisplayName(body.studentName);
      const studentUid =
        typeof body.studentUid === 'string' && body.studentUid.trim()
          ? body.studentUid.trim().slice(0, 128)
          : 'guest';
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);
      const teachingMode = validateTeachingMode(body.teachingMode);
      const roomId = sanitizeRoomId(body.roomId);
      const currentTopic =
        typeof body.currentTopic === 'string'
          ? body.currentTopic.trim().slice(0, 140)
          : undefined;
      const sessionMemory =
        typeof body.sessionMemory === 'object' && body.sessionMemory !== null
          ? (body.sessionMemory as Partial<SessionMemoryContext>)
          : undefined;
      const autonomousSession =
        typeof body.autonomousSession === 'object' && body.autonomousSession !== null
          ? (body.autonomousSession as Partial<AutonomousSessionState>)
          : undefined;

      // Stream Stage 1 & 2 progress immediately
      sendSseEvent('workflow', {
        stage: 'UNDERSTAND',
        label: 'Step 1: Understanding student question...',
      });

      const room = getOrCreateRoom(roomId);
      const recentHistory = room.state.messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      appendRoomMessage(room, {
        id: `msg_s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        authorId: studentUid,
        authorName: studentName,
        role: 'student',
        content: question,
        language,
        timestamp: Date.now(),
      });
      broadcastRoomState(room);

      sendSseEvent('workflow', {
        stage: 'ANALYZE',
        label: `Step 2: Analyzing ${gradeLevel} level & planning lesson...`,
      });

      const syllabusContext =
        typeof body.syllabusContext === 'object' && body.syllabusContext !== null
          ? (body.syllabusContext as ActiveSyllabusContext)
          : undefined;

      const lessonResponse = await generateTeachingSequence({
        question,
        studentName,
        gradeLevel,
        language,
        teachingMode,
        currentTopic: currentTopic || room.state.activeTopic || undefined,
        syllabusContext,
        sessionMemory,
        autonomousSession,
        recentHistory,
      });

      // Stream Step 3 Analysis, Autonomous State & Lesson Plan
      sendSseEvent('analysis', {
        topic: lessonResponse.topic,
        summary: lessonResponse.summary,
        teachingMode: lessonResponse.teachingMode,
        conversationPhase: lessonResponse.conversationPhase,
        detectedLanguage: lessonResponse.detectedLanguage,
        suggestedTopics: lessonResponse.suggestedTopics,
        analysis: lessonResponse.analysis,
        autonomousUpdate: lessonResponse.autonomousUpdate,
        followUpSuggestions: lessonResponse.followUpSuggestions,
        practiceQuestions: lessonResponse.practiceQuestions,
      });

      // Stream each validated teaching action progressively
      for (let idx = 0; idx < lessonResponse.actions.length; idx++) {
        sendSseEvent('action', {
          index: idx,
          total: lessonResponse.actions.length,
          action: lessonResponse.actions[idx],
        });
      }

      const spokenCombined = lessonResponse.actions
        .filter((a) => a.speech)
        .map((a) => a.speech)
        .join(' ');

      room.state.activeTopic = lessonResponse.topic;
      room.state.latestActions = lessonResponse.actions;
      const quiz = extractQuizFromActions(lessonResponse.actions);
      if (quiz) {
        room.state.activeQuiz = quiz;
      }

      appendRoomMessage(room, {
        id: `msg_t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        authorId: 'professor-nova',
        authorName: 'Professor Nova',
        role: 'teacher',
        content: spokenCombined || lessonResponse.summary,
        language,
        timestamp: Date.now(),
      });

      broadcastRoomState(room);
      broadcastRoomEvent(room, {
        type: 'teacher:actions',
        originClientId: typeof body.clientId === 'string' ? body.clientId : null,
        topic: lessonResponse.topic,
        language,
        actions: lessonResponse.actions,
      });

      sendSseEvent('complete', lessonResponse);
      res.end();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Streaming teaching sequence failed.';
      console.error('[api/teacher/stream]', message);
      if (!res.headersSent) {
        res.status(502).json({ error: message });
      } else {
        res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Phase 3 Multimodal Homework Solver endpoint (Photos, PDFs, Text, Voice, & Step Follow-Ups)
  app.post('/api/teacher/homework', async (req, res) => {
    try {
      const body = req.body ?? {};
      const questionText =
        typeof body.questionText === 'string' ? body.questionText.trim().slice(0, 1500) : '';
      const followUpStepQuestion =
        typeof body.followUpStepQuestion === 'string'
          ? body.followUpStepQuestion.trim().slice(0, 800)
          : undefined;

      let attachment: HomeworkAttachment | undefined;
      if (
        typeof body.attachment === 'object' &&
        body.attachment !== null &&
        typeof body.attachment.base64Data === 'string' &&
        body.attachment.base64Data.length > 32
      ) {
        attachment = {
          fileName:
            typeof body.attachment.fileName === 'string'
              ? body.attachment.fileName.slice(0, 120)
              : 'homework-upload',
          mimeType:
            typeof body.attachment.mimeType === 'string'
              ? body.attachment.mimeType.slice(0, 64)
              : 'image/png',
          base64Data: body.attachment.base64Data,
        };
      }

      if (!questionText && !attachment && !followUpStepQuestion) {
        res.status(400).json({
          error: 'Please upload a homework photo/PDF or enter a homework question.',
        });
        return;
      }

      const studentName = sanitizeDisplayName(body.studentName);
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);
      const roomId = sanitizeRoomId(body.roomId);

      const solution = await solveStudentHomework({
        questionText,
        attachment,
        followUpStepQuestion,
        studentName,
        gradeLevel,
        language,
      });

      const room = getOrCreateRoom(roomId);
      room.state.activeTopic = `Homework · ${solution.detectedSubject}`;
      room.state.latestActions = solution.actions;
      const quiz = extractQuizFromActions(solution.actions);
      if (quiz) {
        room.state.activeQuiz = quiz;
      }
      broadcastRoomState(room);
      broadcastRoomEvent(room, {
        type: 'teacher:actions',
        originClientId: typeof body.clientId === 'string' ? body.clientId : null,
        topic: `Homework · ${solution.detectedSubject}`,
        language,
        actions: solution.actions,
      });

      res.json(solution);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Homework solver failed to process assignment.';
      console.error('[api/teacher/homework]', message);
      res.status(502).json({ error: message });
    }
  });

  // Upload Your Homework / Syllabus -> Autonomous Sequential Board-and-Voice Plan
  app.post('/api/homework/sequence', async (req, res) => {
    try {
      const body = req.body ?? {};
      const uploadKind = body.uploadKind === 'syllabus' ? 'syllabus' : 'homework';
      const completionSourceHint =
        body.completionSourceHint === 'student_completed'
          ? 'student_completed'
          : 'tutor_guided';
      const notesText =
        typeof body.notesText === 'string' ? body.notesText.trim().slice(0, 4000) : '';

      let attachment: HomeworkAttachment | undefined;
      if (
        typeof body.attachment === 'object' &&
        body.attachment !== null &&
        typeof body.attachment.base64Data === 'string' &&
        body.attachment.base64Data.length > 32
      ) {
        if (body.attachment.base64Data.length > 15_000_000) {
          res.status(413).json({
            error: 'File is too large. Please upload a photo or PDF under 10 MB.',
          });
          return;
        }
        attachment = {
          fileName:
            typeof body.attachment.fileName === 'string'
              ? body.attachment.fileName.slice(0, 120)
              : 'uploaded-homework',
          mimeType:
            typeof body.attachment.mimeType === 'string'
              ? body.attachment.mimeType.slice(0, 64)
              : 'image/jpeg',
          base64Data: body.attachment.base64Data,
        };
      }

      if (!attachment && !notesText) {
        res.status(400).json({
          error: 'Please upload a photo or PDF (or paste your homework/syllabus text).',
        });
        return;
      }

      const studentName = sanitizeDisplayName(body.studentName);
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);

      const plan = await generateSequentialHomeworkPlan({
        uploadKind,
        completionSourceHint,
        notesText,
        attachment,
        studentName,
        gradeLevel,
        language,
      });

      res.json(plan);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Could not read the uploaded homework or syllabus. Please try again.';
      console.error('[api/homework/sequence]', message);
      res.status(502).json({ error: message });
    }
  });

  // Server-side Gemini 3.8 TTS voice synthesis (with automatic quota fallback to browser speech synthesis)
  app.post('/api/teacher/speak', async (req, res) => {
    try {
      const body = req.body ?? {};
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 900) : '';
      if (!text) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }
      const language = validateLanguage(body.language);
      const audio = await synthesizeTeacherSpeech(text, language);
      res.json(audio);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Speech synthesis failed.';
      if (/429|RESOURCE_EXHAUSTED|quota/i.test(message)) {
        res.json({
          audioBase64: '',
          mimeType: 'audio/wav',
          fallback: 'browser-synthesis',
          quotaExceeded: true,
          message:
            'Gemini TTS free-tier daily quota reached (10 requests/day). Professor Nova is using browser speech synthesis—select a billing-enabled API key in Settings > Secrets to increase TTS quota.',
        });
        return;
      }
      if (/not configured|API_KEY_INVALID|API key not valid|missing.*key/i.test(message)) {
        res.json({
          audioBase64: '',
          mimeType: 'audio/wav',
          fallback: 'browser-synthesis',
          message: 'Using browser speech synthesis.',
        });
        return;
      }
      console.error('[api/teacher/speak]', message);
      res.status(502).json({ error: message });
    }
  });

  // Server-side Gemini 3.5 Audio Transcription for student microphone input
  app.post('/api/teacher/transcribe', async (req, res) => {
    try {
      const body = req.body ?? {};
      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'audio/webm';
      const language = validateLanguage(body.language);

      if (!audioBase64 || audioBase64.length < 32) {
        res.status(400).json({ error: 'No recorded audio received.' });
        return;
      }

      const transcript = await transcribeStudentAudio(audioBase64, mimeType, language);
      res.json({ transcript });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Audio transcription failed.';
      console.error('[api/teacher/transcribe]', message);
      res.status(502).json({ error: message });
    }
  });

  // ============================================================================
  // World No. 1 Personal AI Tutor Endpoints (Syllabus, GK Quiz, Oral Viva, Study Sheets)
  // ============================================================================

  app.post('/api/tutor/parse-syllabus', async (req, res) => {
    try {
      const body = req.body ?? {};
      const rawText = typeof body.rawText === 'string' ? body.rawText.trim().slice(0, 6500) : '';
      const customTitle =
        typeof body.customTitle === 'string' ? body.customTitle.trim().slice(0, 90) : undefined;
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);

      let attachment: HomeworkAttachment | undefined;
      if (
        typeof body.attachment === 'object' &&
        body.attachment !== null &&
        typeof body.attachment.base64Data === 'string' &&
        body.attachment.base64Data.length > 32
      ) {
        if (body.attachment.base64Data.length > 15_000_000) {
          res.status(413).json({
            error: 'File is too large. Please upload a syllabus photo or PDF under 8 MB.',
          });
          return;
        }
        attachment = {
          fileName:
            typeof body.attachment.fileName === 'string'
              ? body.attachment.fileName.slice(0, 120)
              : 'syllabus-upload',
          mimeType:
            typeof body.attachment.mimeType === 'string'
              ? body.attachment.mimeType.slice(0, 64)
              : 'image/png',
          base64Data: body.attachment.base64Data,
        };
      }

      if (!rawText && !attachment) {
        res.status(400).json({ error: 'Please paste syllabus text or upload a syllabus photo/PDF.' });
        return;
      }

      const parsed = await parseStudentSyllabus({
        rawText: rawText || undefined,
        attachment,
        gradeLevel,
        language,
        customTitle,
      });
      res.json(parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to parse student syllabus.';
      console.error('[api/tutor/parse-syllabus]', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/tutor/quiz', async (req, res) => {
    try {
      const body = req.body ?? {};
      const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 140) : '';
      if (!topic) {
        res.status(400).json({ error: 'Quiz topic is required.' });
        return;
      }
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim().slice(0, 80)
          : 'General Knowledge';
      const source = body.source === 'syllabus' ? 'syllabus' : 'gk';
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);
      const count = typeof body.count === 'number' ? body.count : 5;
      const subtopics = Array.isArray(body.subtopics)
        ? body.subtopics.filter((s: unknown): s is string => typeof s === 'string').slice(0, 8)
        : undefined;

      const quiz = await generateTutorQuiz({
        topic,
        subject,
        source,
        gradeLevel,
        language,
        count,
        subtopics,
      });
      res.json(quiz);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate quiz.';
      console.error('[api/tutor/quiz]', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/tutor/govt-mock', async (req, res) => {
    try {
      const body = req.body ?? {};
      const examName =
        typeof body.examName === 'string' && body.examName.trim()
          ? body.examName.trim().slice(0, 80)
          : 'SSC CGL / CHSL';
      const subjectLabel =
        typeof body.subjectLabel === 'string' && body.subjectLabel.trim()
          ? body.subjectLabel.trim().slice(0, 80)
          : 'Full Mix';
      const topic =
        typeof body.topic === 'string' && body.topic.trim()
          ? body.topic.trim().slice(0, 140)
          : `${examName} ${subjectLabel}`;
      const count = typeof body.count === 'number' ? Math.max(5, Math.min(20, Math.round(body.count))) : 10;
      const rawDiff = typeof body.difficulty === 'string' ? body.difficulty : 'mixed';
      const difficulty =
        rawDiff === 'easy' || rawDiff === 'medium' || rawDiff === 'hard' ? rawDiff : 'mixed';
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);

      const mock = await generateGovtExamMockTest({
        examName,
        subjectLabel,
        topic,
        count,
        difficulty,
        gradeLevel,
        language,
      });
      res.json(mock);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate mock test.';
      console.error('[api/tutor/govt-mock]', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/tutor/govt-current-affairs', async (req, res) => {
    try {
      const body = req.body ?? {};
      const examName =
        typeof body.examName === 'string' && body.examName.trim()
          ? body.examName.trim().slice(0, 80)
          : 'SSC / Banking / Railway';
      const language = validateLanguage(body.language);
      const focusCategory =
        typeof body.focusCategory === 'string' && body.focusCategory.trim()
          ? body.focusCategory.trim().slice(0, 32)
          : 'All';

      const capsule = await generateCurrentAffairsCapsule({
        examName,
        language,
        focusCategory,
      });
      res.json(capsule);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to load current affairs capsule.';
      console.error('[api/tutor/govt-current-affairs]', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/tutor/viva/question', async (req, res) => {
    try {
      const body = req.body ?? {};
      const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 140) : '';
      if (!topic) {
        res.status(400).json({ error: 'Viva topic is required.' });
        return;
      }
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim().slice(0, 80)
          : 'General Studies';
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);
      const questionNumber = Math.max(1, Math.min(5, Number(body.questionNumber) || 1));
      const totalQuestions = Math.max(1, Math.min(5, Number(body.totalQuestions) || 3));
      const previousQuestions = Array.isArray(body.previousQuestions)
        ? body.previousQuestions
            .filter((q: unknown): q is string => typeof q === 'string')
            .slice(0, 5)
        : undefined;
      const syllabusContext =
        typeof body.syllabusContext === 'object' && body.syllabusContext !== null
          ? (body.syllabusContext as ActiveSyllabusContext)
          : undefined;

      const q = await generateVivaQuestion({
        topic,
        subject,
        gradeLevel,
        language,
        questionNumber,
        totalQuestions,
        previousQuestions,
        syllabusContext,
      });
      res.json(q);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate Viva question.';
      console.error('[api/tutor/viva/question]', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/tutor/viva/evaluate', async (req, res) => {
    try {
      const body = req.body ?? {};
      const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 140) : '';
      const question = typeof body.question === 'string' ? body.question.trim().slice(0, 400) : '';
      const studentAnswer =
        typeof body.studentAnswer === 'string' ? body.studentAnswer.trim().slice(0, 1200) : '';
      if (!topic || !question || !studentAnswer) {
        res.status(400).json({ error: 'Topic, question, and student answer are required.' });
        return;
      }
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim().slice(0, 80)
          : 'General Studies';
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);
      const studentName = sanitizeDisplayName(body.studentName);

      const evaluation = await evaluateVivaAnswer({
        topic,
        subject,
        gradeLevel,
        language,
        studentName,
        question,
        studentAnswer,
      });
      res.json(evaluation);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to evaluate Viva answer.';
      console.error('[api/tutor/viva/evaluate]', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/tutor/study-sheet', async (req, res) => {
    try {
      const body = req.body ?? {};
      const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 140) : '';
      if (!topic) {
        res.status(400).json({ error: 'Topic is required to generate study notes.' });
        return;
      }
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim().slice(0, 80)
          : 'General Studies';
      const gradeLevel = validateGradeLevel(body.gradeLevel);
      const language = validateLanguage(body.language);
      const subtopics = Array.isArray(body.subtopics)
        ? body.subtopics.filter((s: unknown): s is string => typeof s === 'string').slice(0, 8)
        : undefined;
      const weakPoints = Array.isArray(body.weakPoints)
        ? body.weakPoints.filter((s: unknown): s is string => typeof s === 'string').slice(0, 6)
        : undefined;

      const sheet = await generateStudySheet({
        topic,
        subject,
        gradeLevel,
        language,
        subtopics,
        weakPoints,
      });
      res.json(sheet);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate study sheet.';
      console.error('[api/tutor/study-sheet]', message);
      res.status(502).json({ error: message });
    }
  });

  const server = http.createServer(app);

  // Real-time WebSocket hubs routed via single HTTP upgrade handler (avoids multi-WSS conflicts)
  const wss = new WebSocketServer({ noServer: true });
  const liveWss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    let pathname = '';
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      pathname = request.url || '';
    }

    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws/live') {
      liveWss.handleUpgrade(request, socket, head, (ws) => {
        liveWss.emit('connection', ws, request);
      });
    }
  });

  liveWss.on('connection', (liveClientWs) => {
    attachLiveTeacherSession(liveClientWs);
  });

  wss.on('connection', (ws) => {
    let joinedRoomId: string | null = null;
    let joinedClientId: string | null = null;

    const leaveCurrentRoom = () => {
      if (!joinedRoomId || !joinedClientId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      room.sockets.delete(joinedClientId);
      room.state.participants = room.state.participants.filter(
        (p) => p.clientId !== joinedClientId
      );
      if (room.state.activeSpeakerClientId === joinedClientId) {
        room.state.activeSpeakerClientId = null;
        room.state.activeSpeakerName = null;
      }
      broadcastRoomState(room);
      joinedRoomId = null;
    };

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as Record<string, unknown>;
        const eventType = typeof msg.type === 'string' ? msg.type : '';

        if (eventType === 'room:join') {
          leaveCurrentRoom();
          const roomId = sanitizeRoomId(msg.roomId);
          const clientId =
            typeof msg.clientId === 'string' && msg.clientId.trim()
              ? msg.clientId.trim().slice(0, 80)
              : `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const room = getOrCreateRoom(roomId, msg.roomTitle as string | undefined);

          joinedRoomId = room.state.roomId;
          joinedClientId = clientId;
          room.sockets.set(clientId, ws);

          const participant: ClassroomParticipant = {
            clientId,
            uid: typeof msg.uid === 'string' ? msg.uid.slice(0, 128) : 'guest',
            displayName: sanitizeDisplayName(msg.displayName),
            gradeLevel: validateGradeLevel(msg.gradeLevel),
            language: validateLanguage(msg.language),
            handRaised: false,
            handRaisedAt: null,
            joinedAt: Date.now(),
          };

          const existingIdx = room.state.participants.findIndex((p) => p.clientId === clientId);
          if (existingIdx >= 0) {
            room.state.participants[existingIdx] = participant;
          } else {
            room.state.participants.push(participant);
          }

          broadcastRoomState(room);
          return;
        }

        if (!joinedRoomId || !joinedClientId) return;
        const room = rooms.get(joinedRoomId);
        if (!room) return;

        if (eventType === 'room:update_profile') {
          room.state.participants = room.state.participants.map((p) =>
            p.clientId === joinedClientId
              ? {
                  ...p,
                  displayName: sanitizeDisplayName(msg.displayName ?? p.displayName),
                  gradeLevel: validateGradeLevel(msg.gradeLevel ?? p.gradeLevel),
                  language: validateLanguage(msg.language ?? p.language),
                }
              : p
          );
          broadcastRoomState(room);
        } else if (eventType === 'hand:toggle') {
          room.state.participants = room.state.participants.map((p) => {
            if (p.clientId !== joinedClientId) return p;
            const nextRaised = typeof msg.raised === 'boolean' ? msg.raised : !p.handRaised;
            return {
              ...p,
              handRaised: nextRaised,
              handRaisedAt: nextRaised ? Date.now() : null,
            };
          });
          broadcastRoomState(room);
        } else if (eventType === 'turn:call_next') {
          const raised = room.state.participants
            .filter((p) => p.handRaised)
            .sort((a, b) => (a.handRaisedAt || 0) - (b.handRaisedAt || 0));

          if (raised.length > 0) {
            const nextStudent = raised[0];
            room.state.activeSpeakerClientId = nextStudent.clientId;
            room.state.activeSpeakerName = nextStudent.displayName;
            room.state.participants = room.state.participants.map((p) =>
              p.clientId === nextStudent.clientId
                ? { ...p, handRaised: false, handRaisedAt: null }
                : p
            );
            const ackText = `Yes ${nextStudent.displayName}, I see your hand raised! Please go ahead and share your question with the class.`;
            appendRoomMessage(room, {
              id: `ack_${Date.now()}`,
              authorId: 'professor-nova',
              authorName: 'Professor Nova',
              role: 'teacher',
              content: ackText,
              language: nextStudent.language,
              timestamp: Date.now(),
            });
            broadcastRoomState(room);
            broadcastRoomEvent(room, {
              type: 'teacher:acknowledge',
              studentClientId: nextStudent.clientId,
              studentName: nextStudent.displayName,
              speech: ackText,
              language: nextStudent.language,
            });
          }
        } else if (eventType === 'turn:release') {
          room.state.activeSpeakerClientId = null;
          room.state.activeSpeakerName = null;
          broadcastRoomState(room);
        } else if (eventType === 'quiz:vote') {
          const choiceIndex = typeof msg.choiceIndex === 'number' ? msg.choiceIndex : -1;
          if (
            room.state.activeQuiz &&
            choiceIndex >= 0 &&
            choiceIndex < room.state.activeQuiz.choices.length
          ) {
            room.state.activeQuiz.votes[joinedClientId] = choiceIndex;
            broadcastRoomState(room);
          }
        } else if (eventType === 'quiz:reveal') {
          if (room.state.activeQuiz) {
            room.state.activeQuiz.revealed = true;
            broadcastRoomState(room);
          }
        } else if (eventType === 'lesson:broadcast') {
          const actions = Array.isArray(msg.actions) ? (msg.actions as TeachingAction[]) : [];
          const topic =
            typeof msg.topic === 'string' ? msg.topic.slice(0, 140) : room.state.activeTopic;
          const language = validateLanguage(msg.language);
          if (actions.length > 0) {
            room.state.activeTopic = topic;
            room.state.latestActions = actions;
            const quiz = extractQuizFromActions(actions);
            if (quiz) room.state.activeQuiz = quiz;
            const spoken = actions
              .filter((a) => a.speech)
              .map((a) => a.speech)
              .join(' ');
            if (spoken) {
              appendRoomMessage(room, {
                id: `lesson_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                authorId: 'professor-nova',
                authorName: 'Professor Nova',
                role: 'teacher',
                content: spoken,
                language,
                timestamp: Date.now(),
              });
            }
            broadcastRoomState(room);
            broadcastRoomEvent(room, {
              type: 'teacher:actions',
              originClientId: joinedClientId,
              topic,
              language,
              actions,
            });
          }
        }
      } catch (err) {
        console.error('[ws] malformed message:', err);
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom();
    });
  });

  // Mount Vite middleware in dev or serve built SPA in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GURUGYAN AI server listening on http://0.0.0.0:${PORT}`);
    startCurriculumScheduler();
    startOpenRouterModelSync();
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
