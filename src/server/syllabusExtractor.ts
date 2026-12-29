import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import type {
  CurriculumDocumentRecord,
  ExtractedChapter,
  ExtractedSyllabusData,
  ExtractedTopic,
  MissingChapterAlert,
} from '../types/curriculumEngine.ts';
import { curriculumStore } from './curriculumStore.ts';

const MAX_INLINE_PDF_BYTES = 14 * 1024 * 1024; // 14 MB safe inline base64 cap
const PRIMARY_MODEL = 'gemini-helium';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

let cachedExtractAi: GoogleGenAI | null = null;
function getExtractAi(): GoogleGenAI {
  if (!cachedExtractAi) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    cachedExtractAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedExtractAi;
}

const EXTRACTION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    board: { type: 'string' },
    academicYear: { type: 'string' },
    className: { type: 'string' },
    stream: { type: 'string' },
    subject: { type: 'string' },
    bookTitle: { type: 'string' },
    curriculumType: { type: 'string' },
    totalPagesEstimate: { type: 'integer' },
    sourceConfidence: { type: 'number' },
    notes: {
      type: 'array',
      items: { type: 'string' },
    },
    chapters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          chapterNumber: { type: 'integer' },
          title: { type: 'string' },
          unit: { type: 'string' },
          pageRef: { type: 'string' },
          summary: { type: 'string' },
          learningObjectives: {
            type: 'array',
            items: { type: 'string' },
          },
          keyDefinitions: {
            type: 'array',
            items: { type: 'string' },
          },
          practiceQuestions: {
            type: 'array',
            items: { type: 'string' },
          },
          homeworkPrompts: {
            type: 'array',
            items: { type: 'string' },
          },
          topics: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                summary: { type: 'string' },
                pageRef: { type: 'string' },
                subtopics: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      keyPoints: {
                        type: 'array',
                        items: { type: 'string' },
                      },
                    },
                    required: ['title', 'keyPoints'],
                  },
                },
              },
              required: ['title', 'summary', 'subtopics'],
            },
          },
        },
        required: [
          'chapterNumber',
          'title',
          'unit',
          'summary',
          'learningObjectives',
          'keyDefinitions',
          'topics',
          'practiceQuestions',
          'homeworkPrompts',
        ],
      },
    },
  },
  required: [
    'board',
    'academicYear',
    'className',
    'stream',
    'subject',
    'curriculumType',
    'chapters',
    'notes',
    'sourceConfidence',
  ],
};

function sanitizeStringArray(val: unknown, maxItems = 24, maxLen = 280): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, maxLen) : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

function normalizeExtractedData(
  raw: Record<string, unknown>,
  doc: CurriculumDocumentRecord,
  modelUsed: string
): ExtractedSyllabusData {
  const rawChapters = Array.isArray(raw.chapters) ? raw.chapters : [];
  const chapters: ExtractedChapter[] = rawChapters
    .map((ch, idx): ExtractedChapter | null => {
      if (!ch || typeof ch !== 'object') return null;
      const obj = ch as Record<string, unknown>;
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 180) : '';
      if (!title) return null;
      const numRaw = Number(obj.chapterNumber);
      const chapterNumber =
        Number.isFinite(numRaw) && numRaw > 0 ? Math.round(numRaw) : idx + 1;

      const rawTopics = Array.isArray(obj.topics) ? obj.topics : [];
      const topics: ExtractedTopic[] = rawTopics
        .map((t): ExtractedTopic | null => {
          if (!t || typeof t !== 'object') return null;
          const tobj = t as Record<string, unknown>;
          const tTitle = typeof tobj.title === 'string' ? tobj.title.trim().slice(0, 180) : '';
          if (!tTitle) return null;
          const rawSubs = Array.isArray(tobj.subtopics) ? tobj.subtopics : [];
          const subtopics = rawSubs
            .map((s) => {
              if (!s || typeof s !== 'object') return null;
              const sobj = s as Record<string, unknown>;
              const sTitle =
                typeof sobj.title === 'string' ? sobj.title.trim().slice(0, 160) : '';
              if (!sTitle) return null;
              return {
                title: sTitle,
                keyPoints: sanitizeStringArray(sobj.keyPoints, 10, 220),
              };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x))
            .slice(0, 16);

          return {
            title: tTitle,
            summary: typeof tobj.summary === 'string' ? tobj.summary.trim().slice(0, 420) : '',
            pageRef:
              typeof tobj.pageRef === 'string' && tobj.pageRef.trim()
                ? tobj.pageRef.trim().slice(0, 40)
                : undefined,
            subtopics,
          };
        })
        .filter((x): x is ExtractedTopic => Boolean(x))
        .slice(0, 24);

      return {
        chapterNumber,
        title,
        unit:
          typeof obj.unit === 'string' && obj.unit.trim()
            ? obj.unit.trim().slice(0, 120)
            : 'Core Unit',
        pageRef:
          typeof obj.pageRef === 'string' && obj.pageRef.trim()
            ? obj.pageRef.trim().slice(0, 40)
            : undefined,
        learningObjectives: sanitizeStringArray(obj.learningObjectives, 12, 260),
        keyDefinitions: sanitizeStringArray(obj.keyDefinitions, 12, 260),
        topics,
        practiceQuestions: sanitizeStringArray(obj.practiceQuestions, 10, 260),
        homeworkPrompts: sanitizeStringArray(obj.homeworkPrompts, 6, 240),
        summary: typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 600) : '',
      };
    })
    .filter((x): x is ExtractedChapter => Boolean(x))
    .slice(0, 60);

  const confRaw = Number(raw.sourceConfidence);
  const sourceConfidence = Number.isFinite(confRaw)
    ? Math.max(0, Math.min(1, confRaw))
    : 0.65;

  const pagesRaw = Number(raw.totalPagesEstimate);
  const totalPagesEstimate =
    Number.isFinite(pagesRaw) && pagesRaw > 0 ? Math.round(pagesRaw) : undefined;

  return {
    board:
      typeof raw.board === 'string' && raw.board.trim()
        ? raw.board.trim().slice(0, 80)
        : doc.boardName,
    academicYear:
      typeof raw.academicYear === 'string' && raw.academicYear.trim()
        ? raw.academicYear.trim().slice(0, 24)
        : doc.academicYear,
    className:
      typeof raw.className === 'string' && raw.className.trim()
        ? raw.className.trim().slice(0, 40)
        : doc.className,
    stream:
      typeof raw.stream === 'string' && raw.stream.trim()
        ? raw.stream.trim().slice(0, 40)
        : doc.stream,
    subject:
      typeof raw.subject === 'string' && raw.subject.trim()
        ? raw.subject.trim().slice(0, 80)
        : doc.subject,
    bookTitle:
      typeof raw.bookTitle === 'string' && raw.bookTitle.trim()
        ? raw.bookTitle.trim().slice(0, 140)
        : undefined,
    curriculumType:
      typeof raw.curriculumType === 'string' && raw.curriculumType.trim()
        ? raw.curriculumType.trim().slice(0, 40)
        : doc.curriculumType,
    totalPagesEstimate,
    chapters,
    notes: sanitizeStringArray(raw.notes, 16, 300),
    sourceConfidence,
    extractedAt: new Date().toISOString(),
    extractionModel: modelUsed,
  };
}

export function detectMissingChapterAlerts(
  extracted: ExtractedSyllabusData,
  doc: CurriculumDocumentRecord
): MissingChapterAlert[] {
  const alerts: MissingChapterAlert[] = [];

  if (extracted.chapters.length === 0) {
    alerts.push({
      severity: 'high',
      code: 'NO_CHAPTERS_FOUND',
      message:
        'No structured chapters could be extracted from this PDF. It may be scanned, encrypted, or only a cover notice.',
    });
    return alerts;
  }

  // Check chapter sequence gaps (e.g., 1, 2, 4 -> missing 3)
  const sortedNums = Array.from(
    new Set(extracted.chapters.map((c) => c.chapterNumber).filter((n) => n > 0))
  ).sort((a, b) => a - b);

  if (sortedNums.length > 0 && sortedNums[0] > 1) {
    alerts.push({
      severity: 'medium',
      code: 'MISSING_OPENING_CHAPTERS',
      message: `Chapter sequence starts at Chapter ${sortedNums[0]} (Chapter 1${
        sortedNums[0] > 2 ? `–${sortedNums[0] - 1}` : ''
      } not detected).`,
    });
  }

  for (let i = 1; i < sortedNums.length; i++) {
    const prev = sortedNums[i - 1];
    const curr = sortedNums[i];
    if (curr - prev > 1) {
      const gapStart = prev + 1;
      const gapEnd = curr - 1;
      alerts.push({
        severity: 'high',
        code: 'CHAPTER_SEQUENCE_GAP',
        message: `Possible missing chapter(s): ${
          gapStart === gapEnd ? `Chapter ${gapStart}` : `Chapters ${gapStart}–${gapEnd}`
        } between #${prev} and #${curr}.`,
      });
    }
  }

  const missingObjectives = extracted.chapters.filter((c) => c.learningObjectives.length === 0);
  if (missingObjectives.length > 0) {
    alerts.push({
      severity: 'low',
      code: 'MISSING_OBJECTIVES',
      message: `${missingObjectives.length} chapter(s) do not list explicit learning objectives in the source PDF.`,
    });
  }

  const missingPageRefs = extracted.chapters.filter((c) => !c.pageRef);
  if (missingPageRefs.length === extracted.chapters.length) {
    alerts.push({
      severity: 'low',
      code: 'MISSING_PAGE_REFS',
      message: 'No page references were found for chapters — verify page numbering before approving.',
    });
  }

  const emptyTopics = extracted.chapters.filter((c) => c.topics.length === 0);
  if (emptyTopics.length > 0) {
    alerts.push({
      severity: 'medium',
      code: 'CHAPTERS_WITHOUT_TOPICS',
      message: `${emptyTopics.length} chapter(s) have no detailed topic breakdown extracted.`,
    });
  }

  if (
    extracted.academicYear &&
    doc.academicYear &&
    !extracted.academicYear.includes(doc.academicYear.slice(0, 4))
  ) {
    alerts.push({
      severity: 'high',
      code: 'SESSION_YEAR_MISMATCH',
      message: `PDF appears to reference session "${extracted.academicYear}", while this record is filed under "${doc.academicYear}". Verify before approving.`,
    });
  }

  if (extracted.sourceConfidence < 0.55) {
    alerts.push({
      severity: 'medium',
      code: 'LOW_EXTRACTION_CONFIDENCE',
      message: `AI extraction confidence is low (${Math.round(
        extracted.sourceConfidence * 100
      )}%). Inspect the source PDF carefully.`,
    });
  }

  return alerts;
}

function parseJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const parsed = JSON.parse(candidate) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Model returned JSON that is not an object.');
  }
  return parsed as Record<string, unknown>;
}

/**
 * Extracts structured curriculum metadata & chapters from a stored verified PDF
 * using Gemini Interactions API. ALWAYS marks the record `pending_review` —
 * never auto-approves.
 */
export async function extractSyllabusFromDocument(
  documentId: string
): Promise<CurriculumDocumentRecord> {
  const doc = curriculumStore.getDocumentById(documentId);
  if (!doc) {
    throw new Error('Curriculum document record not found.');
  }

  const safePath = curriculumStore.getSafePdfPath(doc.storageFile);
  if (!safePath || !fs.existsSync(safePath)) {
    throw new Error('Stored PDF file is missing on server storage.');
  }

  const stat = fs.statSync(safePath);
  if (stat.size > MAX_INLINE_PDF_BYTES) {
    const oversizedAlerts: MissingChapterAlert[] = [
      {
        severity: 'high',
        code: 'PDF_TOO_LARGE_FOR_AUTO_EXTRACT',
        message: `PDF size (${(stat.size / (1024 * 1024)).toFixed(
          1
        )} MB) exceeds the 14 MB inline extraction limit. Please review manually or upload a chapter-index/syllabus extract PDF.`,
      },
    ];
    const updated: CurriculumDocumentRecord = {
      ...doc,
      approvalStatus: 'pending_review',
      missingAlerts: oversizedAlerts,
      updatedAt: new Date().toISOString(),
    };
    curriculumStore.upsertDocument(updated);
    return updated;
  }

  // Mark extracting
  curriculumStore.upsertDocument({
    ...doc,
    approvalStatus: 'extracting',
    lastError: undefined,
    updatedAt: new Date().toISOString(),
  });

  try {
    const pdfBytes = fs.readFileSync(safePath);
    const pdfBase64 = pdfBytes.toString('base64');

    const prompt = [
      `Extract the complete official educational syllabus structure from this PDF document.`,
      `Expected context (verify against PDF content, DO NOT fabricate missing chapters):`,
      `- Board: ${doc.boardName}`,
      `- Academic Session: ${doc.academicYear}`,
      `- Class / Level: ${doc.className}`,
      `- Stream: ${doc.stream}`,
      `- Subject: ${doc.subject}`,
      `- Curriculum Type: ${doc.curriculumType}`,
      `Rules:`,
      `1. Extract ONLY chapters, units, topics, subtopics, learning objectives, definitions, and page references grounded in the PDF.`,
      `2. If a chapter is not present in the PDF, do NOT invent it — note it in "notes".`,
      `3. Record exact page numbers or ranges (e.g. "p. 4-6") whenever visible.`,
      `4. Include concise practiceQuestions and homeworkPrompts only if grounded in the chapter topics.`,
      `5. Set sourceConfidence (0.0 to 1.0) honestly based on PDF readability and completeness.`,
    ].join('\n');

    const ai = getExtractAi();
    let modelUsed = PRIMARY_MODEL;
    let outputText = '';

    const runExtraction = async (model: string) => {
      const interaction = await ai.interactions.create({
        model,
        input: [
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: pdfBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        system_instruction:
          'You are a strict curriculum auditor for GURUGYAN AI. Read the attached PDF accurately and return structured JSON matching the schema. Never invent chapters, topics, or page numbers not supported by the PDF.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTRACTION_JSON_SCHEMA,
        },
        store: false,
      });
      return (interaction.output_text ?? '').trim();
    };

    try {
      outputText = await runExtraction(PRIMARY_MODEL);
    } catch (primaryErr) {
      console.warn(
        '[syllabusExtractor] primary model failed, trying fallback:',
        primaryErr instanceof Error ? primaryErr.message : primaryErr
      );
      modelUsed = FALLBACK_MODEL;
      outputText = await runExtraction(FALLBACK_MODEL);
    }

    if (!outputText) {
      throw new Error('Extraction model returned empty output.');
    }

    const parsedObj = parseJsonObject(outputText);
    const extracted = normalizeExtractedData(parsedObj, doc, modelUsed);
    const missingAlerts = detectMissingChapterAlerts(extracted, doc);

    const updated: CurriculumDocumentRecord = {
      ...doc,
      extracted,
      missingAlerts,
      // Strict gate: extraction ALWAYS enters pending_review for Admin approval
      approvalStatus: 'pending_review',
      approvedBy: undefined,
      approvedAt: undefined,
      rejectedReason: undefined,
      rejectedAt: undefined,
      lastError: undefined,
      updatedAt: new Date().toISOString(),
    };

    curriculumStore.upsertDocument(updated);
    curriculumStore.addNotification({
      kind: 'extraction_ready',
      title: `Ready for Review: ${doc.boardName} ${doc.className} ${doc.subject}`,
      message: `Extracted ${extracted.chapters.length} chapter(s) for session ${doc.academicYear}${
        missingAlerts.length > 0 ? ` (${missingAlerts.length} alert(s) to check)` : ''
      }. Approve in Admin Hub to enable for Professor Nova.`,
      boardId: doc.boardId,
      academicYear: doc.academicYear,
      documentId: doc.id,
    });

    return updated;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'PDF extraction failed.';
    const failedDoc: CurriculumDocumentRecord = {
      ...doc,
      approvalStatus: 'pending_review',
      lastError: message,
      missingAlerts: [
        {
          severity: 'high',
          code: 'EXTRACTION_ERROR',
          message: `Automatic extraction failed: ${message}. You can retry extraction or inspect the PDF manually.`,
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    curriculumStore.upsertDocument(failedDoc);
    return failedDoc;
  }
}
