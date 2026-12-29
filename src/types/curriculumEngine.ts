export type CurriculumBoardId =
  | 'cbse'
  | 'ncert'
  | 'pseb'
  | 'cisce'
  | 'nios'
  | 'hbse'
  | 'rbse'
  | 'upmsp'
  | 'msbshse'
  | 'other_state'
  | 'custom';

export type CurriculumType =
  | 'official_syllabus'
  | 'rationalized'
  | 'revised'
  | 'textbook_index'
  | 'sample_paper'
  | 'institute_custom';

export type StreamType =
  | 'General'
  | 'Science (PCM)'
  | 'Science (PCB)'
  | 'Commerce'
  | 'Arts / Humanities'
  | 'Vocational';

export type DomainTrustTier =
  | 'official_gov'
  | 'official_board'
  | 'educational'
  | 'external';

export type CurriculumApprovalStatus =
  | 'discovered'
  | 'downloading'
  | 'downloaded'
  | 'extracting'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'failed';

export interface EducationBoardDef {
  id: CurriculumBoardId;
  shortName: string;
  name: string;
  nameHi: string;
  namePa: string;
  country: string;
  region: string;
  officialDomains: string[];
  seedPortalUrls: string[];
  supportsStreams: boolean;
  enabled: boolean;
  isCustom?: boolean;
}

export interface DiscoveredSourceCandidate {
  id: string;
  boardId: CurriculumBoardId;
  boardName: string;
  academicYear: string;
  className: string;
  stream: StreamType;
  subject: string;
  curriculumType: CurriculumType;
  title: string;
  url: string;
  sourcePageUrl: string;
  domain: string;
  trustTier: DomainTrustTier;
  isPdfCandidate: boolean;
  snippet: string;
  citationVerified: boolean;
  discoveredAt: string;
  linkedDocumentId?: string;
}

export interface ExtractedSubtopic {
  title: string;
  keyPoints: string[];
}

export interface ExtractedTopic {
  title: string;
  summary: string;
  pageRef?: string;
  subtopics: ExtractedSubtopic[];
}

export interface ExtractedChapter {
  chapterNumber: number;
  title: string;
  unit: string;
  pageRef?: string;
  learningObjectives: string[];
  keyDefinitions: string[];
  topics: ExtractedTopic[];
  practiceQuestions: string[];
  homeworkPrompts: string[];
  summary: string;
}

export interface ExtractedSyllabusData {
  board: string;
  academicYear: string;
  className: string;
  stream: string;
  subject: string;
  bookTitle?: string;
  curriculumType: string;
  totalPagesEstimate?: number;
  chapters: ExtractedChapter[];
  notes: string[];
  sourceConfidence: number; // 0..1
  extractedAt: string;
  extractionModel: string;
}

export interface MissingChapterAlert {
  severity: 'high' | 'medium' | 'low';
  code: string;
  message: string;
}

export interface CurriculumDocumentRecord {
  id: string;
  boardId: CurriculumBoardId;
  boardName: string;
  academicYear: string;
  className: string;
  stream: StreamType;
  subject: string;
  curriculumType: CurriculumType;
  version: number;
  title: string;
  sourceUrl: string;
  sourcePageUrl: string;
  domain: string;
  trustTier: DomainTrustTier;
  fileName: string;
  storageFile: string; // sanitized <sha256>.pdf inside persistent data/syllabus_pdfs/
  fileSizeBytes: number;
  sha256Hash: string;
  contentType: string;
  downloadedAt: string;
  downloadAttempts: number;
  lastError?: string;
  approvalStatus: CurriculumApprovalStatus;
  extracted?: ExtractedSyllabusData;
  missingAlerts: MissingChapterAlert[];
  approvedBy?: string;
  approvedAt?: string;
  rejectedReason?: string;
  rejectedAt?: string;
  instituteId?: string;
  isPublicOfficial: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiscoveryNotification {
  id: string;
  kind:
    | 'new_session'
    | 'revised_syllabus'
    | 'extraction_ready'
    | 'download_failed'
    | 'approved'
    | 'rejected';
  title: string;
  message: string;
  boardId: CurriculumBoardId;
  academicYear: string;
  documentId?: string;
  createdAt: string;
  read: boolean;
}

export interface DiscoveryJobLog {
  id: string;
  triggeredBy: 'manual' | 'scheduled';
  boardId: CurriculumBoardId;
  academicYear: string;
  className: string;
  subject: string;
  curriculumType: CurriculumType;
  status: 'running' | 'completed' | 'failed';
  sourcesChecked: number;
  foundCount: number;
  downloadedCount: number;
  duplicateCount: number;
  extractedCount: number;
  errors: string[];
  startedAt: string;
  finishedAt?: string;
}

export interface SchedulerTarget {
  boardId: CurriculumBoardId;
  academicYear: string;
  className: string;
  subject: string;
  curriculumType: CurriculumType;
}

export interface DiscoverySchedulerConfig {
  enabled: boolean;
  intervalHours: number;
  lastRunAt?: string;
  nextScheduledRunAt?: string;
  targets: SchedulerTarget[];
}

export interface DiscoveryReportStats {
  sourcesChecked: number;
  documentsDiscovered: number;
  pdfsDownloaded: number;
  duplicateSkipped: number;
  awaitingApproval: number;
  approvedCount: number;
  rejectedCount: number;
  failedDownloads: number;
  updatedCurriculumVersions: number;
  lastRunAt?: string;
  nextScheduledRunAt?: string;
  schedulerEnabled: boolean;
  totalStorageBytes: number;
  activeSessions: string[];
}

export interface RagRetrievedChunk {
  documentId: string;
  documentTitle: string;
  boardId: CurriculumBoardId;
  boardName: string;
  academicYear: string;
  className: string;
  subject: string;
  curriculumType: CurriculumType;
  version: number;
  chapterNumber: number;
  chapterTitle: string;
  unit: string;
  pageRef?: string;
  sourceUrl: string;
  trustTier: DomainTrustTier;
  score: number;
  excerpt: string;
}

export interface InstituteSummary {
  id: string;
  name: string;
  code: string;
  ownerUid: string;
  city: string;
  state: string;
  logoUrl?: string;
  customNovaPrompt?: string;
  activeSession: string;
  studentCount: number;
  teacherCount: number;
  createdAtMs: number;
}
