import fs from 'fs';
import path from 'path';
import {
  ACADEMIC_SESSIONS,
  DEFAULT_ACADEMIC_SESSION,
  DEFAULT_EDUCATION_BOARDS,
} from '../data/educationBoards.ts';
import type {
  CurriculumBoardId,
  CurriculumDocumentRecord,
  DiscoveredSourceCandidate,
  DiscoveryJobLog,
  DiscoveryNotification,
  DiscoveryReportStats,
  DiscoverySchedulerConfig,
  EducationBoardDef,
} from '../types/curriculumEngine.ts';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
export const PDF_STORAGE_DIR = path.join(DATA_ROOT, 'syllabus_pdfs');
const REGISTRY_FILE = path.join(DATA_ROOT, 'curriculum_registry.json');

interface CurriculumRegistryState {
  version: number;
  boards: EducationBoardDef[];
  academicSessions: string[];
  candidates: DiscoveredSourceCandidate[];
  documents: CurriculumDocumentRecord[];
  notifications: DiscoveryNotification[];
  jobLogs: DiscoveryJobLog[];
  scheduler: DiscoverySchedulerConfig;
  counters: {
    sourcesChecked: number;
    duplicateSkipped: number;
    failedDownloads: number;
  };
}

function createInitialState(): CurriculumRegistryState {
  return {
    version: 1,
    boards: DEFAULT_EDUCATION_BOARDS.map((b) => ({ ...b })),
    academicSessions: [...ACADEMIC_SESSIONS],
    candidates: [],
    documents: [],
    notifications: [],
    jobLogs: [],
    scheduler: {
      enabled: false,
      intervalHours: 24,
      targets: [
        {
          boardId: 'cbse',
          academicYear: DEFAULT_ACADEMIC_SESSION,
          className: 'Class 10',
          subject: 'Mathematics',
          curriculumType: 'official_syllabus',
        },
        {
          boardId: 'cbse',
          academicYear: DEFAULT_ACADEMIC_SESSION,
          className: 'Class 10',
          subject: 'Science',
          curriculumType: 'official_syllabus',
        },
        {
          boardId: 'pseb',
          academicYear: DEFAULT_ACADEMIC_SESSION,
          className: 'Class 10',
          subject: 'Science',
          curriculumType: 'official_syllabus',
        },
        {
          boardId: 'ncert',
          academicYear: DEFAULT_ACADEMIC_SESSION,
          className: 'Class 10',
          subject: 'Mathematics',
          curriculumType: 'rationalized',
        },
        {
          boardId: 'cisce',
          academicYear: DEFAULT_ACADEMIC_SESSION,
          className: 'Class 10',
          subject: 'Physics',
          curriculumType: 'official_syllabus',
        },
      ],
    },
    counters: {
      sourcesChecked: 0,
      duplicateSkipped: 0,
      failedDownloads: 0,
    },
  };
}

function ensureDirectories() {
  fs.mkdirSync(PDF_STORAGE_DIR, { recursive: true });
}

class CurriculumStore {
  private state: CurriculumRegistryState;

  constructor() {
    ensureDirectories();
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): CurriculumRegistryState {
    try {
      if (fs.existsSync(REGISTRY_FILE)) {
        const raw = fs.readFileSync(REGISTRY_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<CurriculumRegistryState>;
        const base = createInitialState();
        return {
          ...base,
          ...parsed,
          boards:
            Array.isArray(parsed.boards) && parsed.boards.length > 0
              ? parsed.boards
              : base.boards,
          academicSessions:
            Array.isArray(parsed.academicSessions) && parsed.academicSessions.length > 0
              ? parsed.academicSessions
              : base.academicSessions,
          candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [],
          documents: Array.isArray(parsed.documents) ? parsed.documents : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          jobLogs: Array.isArray(parsed.jobLogs) ? parsed.jobLogs : [],
          scheduler: {
            ...base.scheduler,
            ...(parsed.scheduler || {}),
          },
          counters: {
            ...base.counters,
            ...(parsed.counters || {}),
          },
        };
      }
    } catch (err) {
      console.error('[curriculumStore] failed loading registry, starting clean:', err);
    }
    const fresh = createInitialState();
    this.persist(fresh);
    return fresh;
  }

  private persist(nextState: CurriculumRegistryState = this.state) {
    ensureDirectories();
    const tmpFile = `${REGISTRY_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(nextState, null, 2), 'utf-8');
    fs.renameSync(tmpFile, REGISTRY_FILE);
  }

  public getSafePdfPath(storageFile: string): string | null {
    if (!/^[a-f0-9]{64}\.pdf$/i.test(storageFile)) {
      return null;
    }
    const resolved = path.resolve(PDF_STORAGE_DIR, storageFile);
    if (!resolved.startsWith(PDF_STORAGE_DIR + path.sep)) {
      return null;
    }
    return resolved;
  }

  public getBoards(): EducationBoardDef[] {
    return this.state.boards;
  }

  public upsertBoard(board: EducationBoardDef): EducationBoardDef {
    const idx = this.state.boards.findIndex((b) => b.id === board.id);
    if (idx >= 0) {
      this.state.boards[idx] = board;
    } else {
      this.state.boards.push(board);
    }
    this.persist();
    return board;
  }

  public toggleBoardEnabled(boardId: CurriculumBoardId, enabled: boolean): EducationBoardDef | null {
    const found = this.state.boards.find((b) => b.id === boardId);
    if (!found) return null;
    found.enabled = enabled;
    this.persist();
    return found;
  }

  public getAcademicSessions(): string[] {
    return [...this.state.academicSessions].sort((a, b) => b.localeCompare(a));
  }

  public addAcademicSession(session: string): string[] {
    const cleaned = session.trim().slice(0, 16);
    if (!cleaned || !/^[0-9]{4}(-[0-9]{2,4})?$/.test(cleaned)) {
      throw new Error('Academic session must look like 2026-27 or 2026.');
    }
    if (!this.state.academicSessions.includes(cleaned)) {
      this.state.academicSessions.push(cleaned);
      this.state.academicSessions.sort((a, b) => b.localeCompare(a));
      this.persist();
    }
    return this.getAcademicSessions();
  }

  public getCandidates(): DiscoveredSourceCandidate[] {
    return [...this.state.candidates].sort((a, b) =>
      b.discoveredAt.localeCompare(a.discoveredAt)
    );
  }

  public addCandidates(items: DiscoveredSourceCandidate[]): DiscoveredSourceCandidate[] {
    const added: DiscoveredSourceCandidate[] = [];
    for (const item of items) {
      const normalized = item.url.trim().toLowerCase().replace(/\/+$/, '');
      const existing = this.state.candidates.find(
        (c) => c.url.trim().toLowerCase().replace(/\/+$/, '') === normalized
      );
      if (existing) {
        existing.title = item.title || existing.title;
        existing.snippet = item.snippet || existing.snippet;
        existing.discoveredAt = item.discoveredAt;
      } else {
        this.state.candidates.unshift(item);
        added.push(item);
      }
    }
    if (this.state.candidates.length > 400) {
      this.state.candidates = this.state.candidates.slice(0, 400);
    }
    this.persist();
    return added;
  }

  public linkCandidateToDocument(candidateUrl: string, documentId: string) {
    const normalized = candidateUrl.trim().toLowerCase().replace(/\/+$/, '');
    const found = this.state.candidates.find(
      (c) => c.url.trim().toLowerCase().replace(/\/+$/, '') === normalized
    );
    if (found) {
      found.linkedDocumentId = documentId;
      this.persist();
    }
  }

  public getDocuments(): CurriculumDocumentRecord[] {
    return [...this.state.documents].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
  }

  public getApprovedDocuments(): CurriculumDocumentRecord[] {
    return this.state.documents.filter((d) => d.approvalStatus === 'approved');
  }

  public getDocumentById(id: string): CurriculumDocumentRecord | undefined {
    return this.state.documents.find((d) => d.id === id);
  }

  public findDocumentByHash(sha256Hash: string): CurriculumDocumentRecord | undefined {
    return this.state.documents.find(
      (d) => d.sha256Hash.toLowerCase() === sha256Hash.toLowerCase()
    );
  }

  public findDocumentByUrl(sourceUrl: string): CurriculumDocumentRecord | undefined {
    const normalized = sourceUrl.trim().toLowerCase().replace(/\/+$/, '');
    return this.state.documents.find(
      (d) => d.sourceUrl.trim().toLowerCase().replace(/\/+$/, '') === normalized
    );
  }

  public getNextVersionForSlot(params: {
    boardId: CurriculumBoardId;
    academicYear: string;
    className: string;
    subject: string;
    curriculumType: string;
  }): number {
    const matching = this.state.documents.filter(
      (d) =>
        d.boardId === params.boardId &&
        d.academicYear === params.academicYear &&
        d.className.toLowerCase() === params.className.toLowerCase() &&
        d.subject.toLowerCase() === params.subject.toLowerCase() &&
        d.curriculumType === params.curriculumType
    );
    if (matching.length === 0) return 1;
    return Math.max(...matching.map((m) => m.version || 1)) + 1;
  }

  public upsertDocument(doc: CurriculumDocumentRecord): CurriculumDocumentRecord {
    const idx = this.state.documents.findIndex((d) => d.id === doc.id);
    if (idx >= 0) {
      this.state.documents[idx] = doc;
    } else {
      this.state.documents.unshift(doc);
    }
    this.persist();
    return doc;
  }

  public deleteDocument(id: string): boolean {
    const target = this.state.documents.find((d) => d.id === id);
    if (!target) return false;
    this.state.documents = this.state.documents.filter((d) => d.id !== id);
    // Only delete underlying PDF file if no other document record references that hash
    if (
      target.storageFile &&
      !this.state.documents.some((d) => d.storageFile === target.storageFile)
    ) {
      const safePath = this.getSafePdfPath(target.storageFile);
      if (safePath && fs.existsSync(safePath)) {
        try {
          fs.unlinkSync(safePath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    this.persist();
    return true;
  }

  public incrementCounter(
    key: 'sourcesChecked' | 'duplicateSkipped' | 'failedDownloads',
    delta = 1
  ) {
    this.state.counters[key] = (this.state.counters[key] || 0) + delta;
    this.persist();
  }

  public getNotifications(): DiscoveryNotification[] {
    return [...this.state.notifications].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  public addNotification(
    note: Omit<DiscoveryNotification, 'id' | 'createdAt' | 'read'>
  ): DiscoveryNotification {
    const created: DiscoveryNotification = {
      ...note,
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      read: false,
    };
    this.state.notifications.unshift(created);
    if (this.state.notifications.length > 120) {
      this.state.notifications = this.state.notifications.slice(0, 120);
    }
    this.persist();
    return created;
  }

  public markAllNotificationsRead() {
    this.state.notifications.forEach((n) => {
      n.read = true;
    });
    this.persist();
  }

  public getJobLogs(): DiscoveryJobLog[] {
    return [...this.state.jobLogs].slice(0, 40);
  }

  public recordJobLog(log: DiscoveryJobLog) {
    const idx = this.state.jobLogs.findIndex((j) => j.id === log.id);
    if (idx >= 0) {
      this.state.jobLogs[idx] = log;
    } else {
      this.state.jobLogs.unshift(log);
    }
    if (this.state.jobLogs.length > 60) {
      this.state.jobLogs = this.state.jobLogs.slice(0, 60);
    }
    this.persist();
  }

  public getSchedulerConfig(): DiscoverySchedulerConfig {
    return this.state.scheduler;
  }

  public updateSchedulerConfig(
    patch: Partial<DiscoverySchedulerConfig>
  ): DiscoverySchedulerConfig {
    this.state.scheduler = {
      ...this.state.scheduler,
      ...patch,
      intervalHours: Math.max(
        1,
        Math.min(168, Number(patch.intervalHours ?? this.state.scheduler.intervalHours) || 24)
      ),
    };
    this.persist();
    return this.state.scheduler;
  }

  public getReportingStats(): DiscoveryReportStats {
    const docs = this.state.documents;
    const uniqueHashes = new Set<string>();
    let totalStorageBytes = 0;
    for (const d of docs) {
      if (d.sha256Hash && !uniqueHashes.has(d.sha256Hash)) {
        uniqueHashes.add(d.sha256Hash);
        totalStorageBytes += d.fileSizeBytes || 0;
      }
    }
    const activeSessions = Array.from(
      new Set(docs.map((d) => d.academicYear).filter(Boolean))
    ).sort((a, b) => b.localeCompare(a));

    return {
      sourcesChecked: this.state.counters.sourcesChecked,
      documentsDiscovered: this.state.candidates.length,
      pdfsDownloaded: docs.filter((d) => Boolean(d.storageFile)).length,
      duplicateSkipped: this.state.counters.duplicateSkipped,
      awaitingApproval: docs.filter((d) => d.approvalStatus === 'pending_review').length,
      approvedCount: docs.filter((d) => d.approvalStatus === 'approved').length,
      rejectedCount: docs.filter((d) => d.approvalStatus === 'rejected').length,
      failedDownloads:
        this.state.counters.failedDownloads +
        docs.filter((d) => d.approvalStatus === 'failed').length,
      updatedCurriculumVersions: docs.filter((d) => (d.version || 1) > 1).length,
      lastRunAt: this.state.scheduler.lastRunAt,
      nextScheduledRunAt: this.state.scheduler.nextScheduledRunAt,
      schedulerEnabled: this.state.scheduler.enabled,
      totalStorageBytes,
      activeSessions,
    };
  }
}

export const curriculumStore = new CurriculumStore();
