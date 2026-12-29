import type {
  CurriculumBoardId,
  CurriculumDocumentRecord,
  RagRetrievedChunk,
} from '../types/curriculumEngine.ts';
import { curriculumStore } from './curriculumStore.ts';

interface IndexedChapterChunk {
  chunk: RagRetrievedChunk;
  tokens: string[];
  tokenCounts: Map<string, number>;
  lowerText: string;
}

export interface CurriculumRagFilters {
  boardId?: CurriculumBoardId | string;
  academicYear?: string;
  className?: string;
  subject?: string;
  instituteId?: string;
}

let cachedSignature = '';
let indexedChunks: IndexedChapterChunk[] = [];

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'about',
  'what',
  'when',
  'where',
  'which',
  'how',
  'why',
  'can',
  'will',
  'please',
  'explain',
  'teach',
  'tell',
  'give',
  'show',
  'have',
  'are',
  'was',
  'were',
  'your',
  'you',
  'mein',
  'kya',
  'hai',
  'aur',
  'ka',
  'ke',
  'ki',
  'ko',
  'se',
  'karo',
  'batao',
  'chapter',
  'topic',
  'class',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function normalizeClassKey(val?: string): string {
  if (!val) return '';
  return val.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function buildApprovedIndex(approvedDocs: CurriculumDocumentRecord[]): IndexedChapterChunk[] {
  const out: IndexedChapterChunk[] = [];
  for (const doc of approvedDocs) {
    // Hard safety gate: only explicitly approved docs enter Nova's RAG index
    if (doc.approvalStatus !== 'approved' || !doc.extracted) continue;
    for (const ch of doc.extracted.chapters) {
      const topicsText = ch.topics
        .map((t) => {
          const subs = t.subtopics
            .map((s) => `${s.title}: ${s.keyPoints.join('; ')}`)
            .join(' | ');
          return `${t.title}${t.pageRef ? ` (${t.pageRef})` : ''} - ${t.summary}${
            subs ? ` [${subs}]` : ''
          }`;
        })
        .join('\n');

      const excerptParts = [
        ch.summary,
        ch.learningObjectives.length > 0
          ? `Objectives: ${ch.learningObjectives.join('; ')}`
          : '',
        ch.keyDefinitions.length > 0 ? `Definitions: ${ch.keyDefinitions.join('; ')}` : '',
        topicsText ? `Topics: ${topicsText}` : '',
        ch.practiceQuestions.length > 0
          ? `Practice: ${ch.practiceQuestions.slice(0, 3).join('; ')}`
          : '',
      ].filter(Boolean);

      const fullSearchText = [
        doc.boardName,
        doc.academicYear,
        doc.className,
        doc.subject,
        doc.title,
        `Chapter ${ch.chapterNumber}`,
        ch.unit,
        ch.title,
        ...excerptParts,
      ].join(' ');

      const tokens = tokenize(fullSearchText);
      const tokenCounts = new Map<string, number>();
      for (const tok of tokens) {
        tokenCounts.set(tok, (tokenCounts.get(tok) || 0) + 1);
      }

      out.push({
        chunk: {
          documentId: doc.id,
          documentTitle: doc.title,
          boardId: doc.boardId,
          boardName: doc.boardName,
          academicYear: doc.academicYear,
          className: doc.className,
          subject: doc.subject,
          curriculumType: doc.curriculumType,
          version: doc.version,
          chapterNumber: ch.chapterNumber,
          chapterTitle: ch.title,
          unit: ch.unit,
          pageRef: ch.pageRef,
          sourceUrl: doc.sourceUrl,
          trustTier: doc.trustTier,
          score: 0,
          excerpt: excerptParts.join('\n').slice(0, 1200),
        },
        tokens,
        tokenCounts,
        lowerText: fullSearchText.toLowerCase(),
      });
    }
  }
  return out;
}

function getIndex(): IndexedChapterChunk[] {
  const approvedDocs = curriculumStore.getApprovedDocuments();
  const sig = approvedDocs
    .map((d) => `${d.id}:${d.updatedAt}:${d.version}:${d.approvalStatus}`)
    .join('|');
  if (sig !== cachedSignature) {
    indexedChunks = buildApprovedIndex(approvedDocs);
    cachedSignature = sig;
  }
  return indexedChunks;
}

export function invalidateCurriculumRagCache() {
  cachedSignature = '';
}

function matchesTenantAndSession(
  doc: CurriculumDocumentRecord | undefined,
  chunk: RagRetrievedChunk,
  filters: CurriculumRagFilters
): boolean {
  // Multi-tenant isolation: public official docs are visible to all;
  // private institute docs ONLY match that exact instituteId.
  if (doc && !doc.isPublicOfficial) {
    if (!filters.instituteId || doc.instituteId !== filters.instituteId) {
      return false;
    }
  }

  // Never mix chapters across different academic sessions when session is specified
  if (filters.academicYear && filters.academicYear.trim()) {
    if (chunk.academicYear !== filters.academicYear.trim()) {
      return false;
    }
  }

  if (filters.boardId && filters.boardId.trim() && filters.boardId !== 'all') {
    const bFilter = filters.boardId.trim().toLowerCase();
    if (
      chunk.boardId.toLowerCase() !== bFilter &&
      !chunk.boardName.toLowerCase().includes(bFilter)
    ) {
      return false;
    }
  }

  if (filters.className && filters.className.trim()) {
    const targetClass = normalizeClassKey(filters.className);
    const chunkClass = normalizeClassKey(chunk.className);
    if (targetClass && chunkClass && !chunkClass.includes(targetClass) && !targetClass.includes(chunkClass)) {
      return false;
    }
  }

  if (filters.subject && filters.subject.trim()) {
    const sFilter = filters.subject.trim().toLowerCase();
    if (
      sFilter !== 'general' &&
      !chunk.subject.toLowerCase().includes(sFilter) &&
      !sFilter.includes(chunk.subject.toLowerCase())
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Retrieves top-K strictly Admin-Approved syllabus chunks via BM25-inspired scoring.
 */
export function retrieveApprovedCurriculumChunks(
  query: string,
  filters: CurriculumRagFilters = {},
  topK = 5
): RagRetrievedChunk[] {
  const index = getIndex();
  if (index.length === 0) return [];

  const docById = new Map<string, CurriculumDocumentRecord>();
  for (const d of curriculumStore.getApprovedDocuments()) {
    docById.set(d.id, d);
  }

  const eligible = index.filter((entry) =>
    matchesTenantAndSession(docById.get(entry.chunk.documentId), entry.chunk, filters)
  );
  if (eligible.length === 0) return [];

  const queryTokens = tokenize(query);
  const queryLower = query.toLowerCase();
  const chapterMatch = queryLower.match(/(?:chapter|ch\.?|lesson|unit|अध्याय|ਅਧਿਆਇ)\s*(\d+)/i);
  const requestedChapterNum = chapterMatch ? Number(chapterMatch[1]) : null;

  // Compute IDF across eligible chunks
  const df = new Map<string, number>();
  for (const qTok of new Set(queryTokens)) {
    let count = 0;
    for (const entry of eligible) {
      if (entry.tokenCounts.has(qTok)) count++;
    }
    df.set(qTok, count);
  }

  const avgLen =
    eligible.reduce((acc, e) => acc + Math.max(1, e.tokens.length), 0) / eligible.length;
  const k1 = 1.4;
  const b = 0.7;

  const scored = eligible.map((entry) => {
    let score = 0;
    const len = Math.max(1, entry.tokens.length);
    for (const qTok of queryTokens) {
      const tf = entry.tokenCounts.get(qTok) || 0;
      if (tf === 0) continue;
      const n = df.get(qTok) || 0;
      const idf = Math.log(1 + (eligible.length - n + 0.5) / (n + 0.5));
      const tfNorm = (tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * len) / avgLen));
      score += idf * tfNorm;
    }

    if (requestedChapterNum && entry.chunk.chapterNumber === requestedChapterNum) {
      score += 8;
    }
    if (entry.chunk.chapterTitle.toLowerCase().length >= 4 && queryLower.includes(entry.chunk.chapterTitle.toLowerCase())) {
      score += 6;
    }
    if (entry.chunk.trustTier === 'official_gov') score += 0.25;
    if (entry.chunk.trustTier === 'official_board') score += 0.15;

    return {
      ...entry.chunk,
      score: Number(score.toFixed(3)),
    };
  });

  scored.sort((a, b) => b.score - a.score || a.chapterNumber - b.chapterNumber);

  // If query is broad (e.g., "syllabus overview"), return ordered chapters cleanly
  const top = scored.slice(0, Math.max(1, Math.min(12, topK)));
  return top;
}

/**
 * Formats approved-only syllabus matches into a Professor Nova prompt grounding block.
 */
export function formatCurriculumRagPrompt(
  chunks: RagRetrievedChunk[],
  filters: CurriculumRagFilters = {}
): string {
  const scopeDesc = [
    filters.boardId ? `Board: ${String(filters.boardId).toUpperCase()}` : '',
    filters.academicYear ? `Session: ${filters.academicYear}` : '',
    filters.className ? `Class: ${filters.className}` : '',
    filters.subject ? `Subject: ${filters.subject}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  if (chunks.length === 0) {
    if (!scopeDesc) return '';
    return [
      `\nVERIFIED OFFICIAL CURRICULUM STATUS (${scopeDesc}):`,
      `No admin-approved official syllabus PDF is currently loaded for this exact board/session/subject slot.`,
      `Be transparent: you may still explain core concepts helpfully, but clearly remind the student if they ask for exact official chapter/exercise page numbers that the verified board PDF has not yet been approved in the Admin Portal.`,
    ].join('\n');
  }

  const lines = chunks.map(
    (c, idx) =>
      `[${idx + 1}] ${c.boardName} ${c.academicYear} | ${c.className} ${c.subject} (v${c.version}) — Ch. ${c.chapterNumber}: ${c.chapterTitle}${
        c.unit ? ` (${c.unit})` : ''
      }${c.pageRef ? ` [Page: ${c.pageRef}]` : ''}\n${c.excerpt}\nSource: ${c.sourceUrl}`
  );

  return [
    `\nVERIFIED ADMIN-APPROVED SYLLABUS GROUNDING (${scopeDesc || 'Matched Approved Curricula'}):`,
    `ONLY treat the chapters/topics below as verified official syllabus content. Cite chapter numbers and page references naturally when teaching. Never mix chapters from other academic sessions.`,
    ...lines,
  ].join('\n\n');
}
