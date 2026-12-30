import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  SUPPORTED_DIAGRAM_TYPES,
  SUPPORTED_WHITEBOARD_COMMANDS,
  validateWhiteboardActionSequence,
} from '../lib/whiteboardActionEngine.ts';
import type {
  ActiveSyllabusContext,
  GradeLevel,
  HomeworkAttachment,
  StudySheetDocument,
  SyllabusChapter,
  TeachingLanguage,
  TutorQuizQuestion,
  VivaQuestionEvaluation,
} from '../types/classroom.ts';
import type {
  CurrentAffairsCapsule,
  CurrentAffairsItem,
  GovtMockQuestion,
} from '../data/govtExams.ts';
import {
  generateOpenRouterJson,
  isOpenRouterConfigured,
} from './openRouterService.ts';

let cachedTutorAi: GoogleGenAI | null = null;

function getTutorAi(): GoogleGenAI {
  if (!cachedTutorAi) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    cachedTutorAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTutorAi;
}

async function retryTransient<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|overloaded|DEADLINE_EXCEEDED|fetch failed/i.test(
          msg
        );
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 850 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function safeParseJson<T>(raw: string): T {
  const trimmed = (raw || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('AI returned an unexpected format. Please retry.');
  }
}

function normalizeAttachmentMime(mimeType: string, fileName: string, base64Data: string): string {
  const lowerMime = (mimeType || '').toLowerCase().trim();
  const lowerName = (fileName || '').toLowerCase().trim();
  if (
    lowerMime === 'application/pdf' ||
    lowerMime === 'application/x-pdf' ||
    lowerName.endsWith('.pdf') ||
    base64Data.startsWith('JVBERi0')
  ) {
    return 'application/pdf';
  }
  if (base64Data.startsWith('/9j/') || lowerMime === 'image/jpg' || lowerMime === 'image/jpeg') {
    return 'image/jpeg';
  }
  if (base64Data.startsWith('iVBORw0') || lowerMime === 'image/png') {
    return 'image/png';
  }
  if (base64Data.startsWith('UklGR') || lowerMime === 'image/webp') {
    return 'image/webp';
  }
  return 'image/jpeg';
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function callGeminiJson(
  contents: unknown,
  systemInstruction: string,
  responseSchema: unknown,
  options: { preferFast?: boolean; timeoutMs?: number; maxOutputTokens?: number } = {}
): Promise<string> {
  const preferFast = options.preferFast ?? true;
  const timeoutMs = options.timeoutMs ?? 18000;
  const maxOut = options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {};

  if (typeof contents === 'string' && isOpenRouterConfigured()) {
    try {
      const schemaSummary =
        responseSchema && typeof responseSchema === 'object'
          ? `\nExpected JSON schema structure:\n${JSON.stringify(responseSchema).slice(0, 1800)}`
          : '';
      const orRes = await generateOpenRouterJson({
        systemInstruction: `${systemInstruction}${schemaSummary}`,
        userPrompt: contents,
        maxTokens: 2400,
        temperature: 0.35,
        maxAttempts: 2,
      });
      if (orRes.text) return orRes.text;
    } catch (err) {
      console.warn(
        '[geminiTutorSuite] OpenRouter free fallback -> Gemini:',
        err instanceof Error ? err.message : err
      );
    }
  }

  const ai = getTutorAi();
  const primaryModel = preferFast ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
  const primaryThinking = preferFast ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  const fallbackModel = preferFast ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite';
  const fallbackThinking = preferFast ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL;

  try {
    const res = await retryTransient(
      () =>
        withTimeout(
          ai.models.generateContent({
            model: primaryModel,
            contents: contents as any,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: responseSchema as any,
              ...maxOut,
              thinkingConfig: { thinkingLevel: primaryThinking },
            },
          }),
          timeoutMs,
          primaryModel
        ),
      preferFast ? 0 : 1
    );
    const text = (res.text ?? '').trim();
    if (!text) throw new Error('Empty JSON output from Gemini.');
    return text;
  } catch (primaryErr) {
    const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    if (
      /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|overloaded|timed out|DEADLINE_EXCEEDED|Empty JSON/i.test(
        msg
      )
    ) {
      const fallback = await retryTransient(
        () =>
          withTimeout(
            ai.models.generateContent({
              model: fallbackModel,
              contents: contents as any,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: responseSchema as any,
                ...maxOut,
                thinkingConfig: { thinkingLevel: fallbackThinking },
              },
            }),
            timeoutMs,
            fallbackModel
          ),
        0
      );
      const text = (fallback.text ?? '').trim();
      if (!text) throw new Error('Empty JSON output from fallback Gemini model.');
      return text;
    }
    throw primaryErr;
  }
}

function getLangDirective(language: TeachingLanguage): string {
  if (language === 'Hindi') {
    return 'Write all explanations, questions, choices, and feedback in clear, natural conversational Indian classroom Hindi (Devanagari script) using respectful "आप". Keep standard scientific symbols, chemical formulas, and math notation universal.';
  }
  if (language === 'Punjabi') {
    return 'Write all explanations, questions, choices, and feedback in clear, warm, natural conversational Punjabi (Gurmukhi script) using respectful "ਤੁਸੀਂ". Keep standard scientific symbols, chemical formulas, and math notation universal.';
  }
  if (language === 'Hinglish') {
    return 'Write in natural, encouraging Hinglish (conversational Hindi in Latin script mixed with clear English academic terms).';
  }
  return 'Write in warm, crystal-clear, encouraging English.';
}

// ============================================================================
// 1. Multimodal Custom Syllabus Parser (Text, Photo, or PDF -> Structured Chapters)
// ============================================================================

const PARSED_SYLLABUS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Concise syllabus title (under 70 chars).' },
    boardOrExam: { type: Type.STRING, description: 'Board, school, or competitive exam name.' },
    subject: { type: Type.STRING, description: 'Main subject or stream.' },
    chapters: {
      type: Type.ARRAY,
      description: 'Ordered list of 3 to 18 chapters extracted from the student syllabus.',
      items: {
        type: Type.OBJECT,
        properties: {
          chapterNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          unit: { type: Type.STRING },
          subtopics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['chapterNumber', 'title', 'unit', 'subtopics'],
      },
    },
  },
  required: ['title', 'boardOrExam', 'subject', 'chapters'],
};

export interface ParsedSyllabusOutput {
  title: string;
  boardOrExam: string;
  subject: string;
  chapters: SyllabusChapter[];
}

export async function parseStudentSyllabus(input: {
  rawText?: string;
  attachment?: HomeworkAttachment;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  customTitle?: string;
}): Promise<ParsedSyllabusOutput> {
  const systemInstruction = `You are Professor Nova's Curriculum Architect inside GURUGYAN AI.
Extract a clean, well-structured chapter-by-chapter study roadmap from the student's pasted syllabus text OR uploaded syllabus photo/PDF.
1. Break the curriculum into 3 to 16 clear numbered chapters.
2. For each chapter, provide a concise \`title\`, a \`unit\` label (e.g. Physics, Algebra, Indian Polity, Space Tech), and 2 to 5 crisp \`subtopics\`.
3. Preserve the student's exact syllabus scope so Professor Nova can teach strictly according to their syllabus.
4. Keep titles concise and clean. ${getLangDirective(input.language)}`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (input.attachment?.base64Data) {
    const cleanMime = normalizeAttachmentMime(
      input.attachment.mimeType,
      input.attachment.fileName,
      input.attachment.base64Data
    );
    parts.push({
      inlineData: {
        mimeType: cleanMime,
        data: input.attachment.base64Data,
      },
    });
  }

  parts.push({
    text: [
      `Target Grade / Level: ${input.gradeLevel}`,
      input.customTitle ? `Student Syllabus Title Hint: ${input.customTitle}` : '',
      input.rawText
        ? `Pasted Syllabus Text:\n${input.rawText.slice(0, 6000)}`
        : 'Please read all chapters, units, and subtopics from the attached syllabus image/PDF and convert them into a structured chapter roadmap.',
    ]
      .filter(Boolean)
      .join('\n\n'),
  });

  const rawJson = await callGeminiJson({ parts }, systemInstruction, PARSED_SYLLABUS_SCHEMA, {
    preferFast: true,
    timeoutMs: 18000,
    maxOutputTokens: 2048,
  });
  const parsed = safeParseJson<{
    title?: string;
    boardOrExam?: string;
    subject?: string;
    chapters?: Array<{
      chapterNumber?: number;
      title?: string;
      unit?: string;
      subtopics?: string[];
    }>;
  }>(rawJson);

  const chapters: SyllabusChapter[] = (parsed.chapters || []).slice(0, 18).map((ch, idx) => ({
    id: `ch_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
    chapterNumber: ch.chapterNumber || idx + 1,
    title: (ch.title || `Chapter ${idx + 1}`).trim().slice(0, 90),
    unit: (ch.unit || parsed.subject || 'Core Unit').trim().slice(0, 48),
    subtopics: Array.isArray(ch.subtopics)
      ? ch.subtopics
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 6)
          .map((s) => s.trim().slice(0, 72))
      : [],
    status: 'not_started',
  }));

  if (chapters.length === 0) {
    throw new Error('Could not extract chapters from the syllabus. Please paste clearer chapter names or upload a sharper image.');
  }

  return {
    title: (input.customTitle || parsed.title || 'My Custom Syllabus').trim().slice(0, 90),
    boardOrExam: (parsed.boardOrExam || input.gradeLevel).trim().slice(0, 64),
    subject: (parsed.subject || 'General Studies').trim().slice(0, 64),
    chapters,
  };
}

// ============================================================================
// 2. Interactive Blackboard Quiz Generator (GK, Space/Defence, or Syllabus Chapter)
// ============================================================================

const QUIZ_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    quizTitle: { type: Type.STRING },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: 'Clear quiz question (under 140 chars).' },
          choices: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 4 concise answer choices (each under 44 chars).',
          },
          correctIndex: { type: Type.INTEGER, description: '0-based index (0 to 3).' },
          explanation: {
            type: Type.STRING,
            description: 'Warm 1-2 sentence explanation Professor Nova speaks after the student answers.',
          },
          topicTag: {
            type: Type.STRING,
            description: 'Short concept tag (2-5 words) for Weak-Topic Detection.',
          },
          difficulty: {
            type: Type.STRING,
            enum: ['easy', 'medium', 'hard'],
          },
        },
        required: ['question', 'choices', 'correctIndex', 'explanation', 'topicTag', 'difficulty'],
      },
    },
  },
  required: ['quizTitle', 'questions'],
};

export async function generateTutorQuiz(input: {
  topic: string;
  subject: string;
  source: 'gk' | 'syllabus';
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  count?: number;
  subtopics?: string[];
}): Promise<{ quizTitle: string; questions: TutorQuizQuestion[] }> {
  const count = Math.max(3, Math.min(8, input.count || 5));
  const systemInstruction = `You are Professor Nova, India's top AI Tutor in GURUGYAN AI, creating an interactive 3D Blackboard Quiz.
1. Generate exactly ${count} high-quality, factually accurate multiple-choice questions tailored to Grade Level: ${input.gradeLevel}.
2. Keep each question under 135 characters and each of the 4 choices crisp (under 42 characters) so they look spotless on Professor Nova's 3D chalk blackboard.
3. Vary difficulty progressively (easy -> medium -> hard).
4. Ensure \`correctIndex\` (0..3) matches the genuinely right answer 100% accurately.
5. ${getLangDirective(input.language)}`;

  const prompt = [
    `Quiz Source: ${input.source === 'gk' ? 'General Knowledge & Exam Prep' : 'Student Custom Syllabus'}`,
    `Topic: ${input.topic}`,
    `Subject: ${input.subject}`,
    input.subtopics?.length ? `Key Subtopics to cover: ${input.subtopics.join(', ')}` : '',
    `Create ${count} engaging questions with crystal-clear explanations.`,
  ]
    .filter(Boolean)
    .join('\n');

  const rawJson = await callGeminiJson(prompt, systemInstruction, QUIZ_SCHEMA);
  const parsed = safeParseJson<{
    quizTitle?: string;
    questions?: Array<Partial<TutorQuizQuestion>>;
  }>(rawJson);

  const questions: TutorQuizQuestion[] = (parsed.questions || [])
    .filter((q) => q.question && Array.isArray(q.choices) && q.choices.length >= 2)
    .slice(0, count)
    .map((q, idx) => {
      const cleanChoices = (q.choices || []).slice(0, 4).map((c) => String(c).trim().slice(0, 56));
      while (cleanChoices.length < 4) {
        cleanChoices.push(`Option ${cleanChoices.length + 1}`);
      }
      const rawIdx = typeof q.correctIndex === 'number' ? q.correctIndex : 0;
      const clampedIdx = Math.max(0, Math.min(3, Math.floor(rawIdx)));
      return {
        id: `q_${Date.now()}_${idx}`,
        question: String(q.question).trim().slice(0, 180),
        choices: cleanChoices,
        correctIndex: clampedIdx,
        explanation: String(q.explanation || 'Great effort! Let us review this key fact.').trim(),
        topicTag: String(q.topicTag || input.topic).trim().slice(0, 48),
        difficulty:
          q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium',
      };
    });

  if (questions.length === 0) {
    throw new Error('Could not generate quiz questions. Please try again.');
  }

  return {
    quizTitle: (parsed.quizTitle || input.topic).trim().slice(0, 80),
    questions,
  };
}

// ============================================================================
// 3. Voice Oral Exam / Viva Mode (Ask Progressive Question & Grade Spoken Answer)
// ============================================================================

const VIVA_QUESTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    question: {
      type: Type.STRING,
      description: 'Warm oral exam question Professor Nova asks aloud (1-2 clear sentences).',
    },
    boardPrompt: {
      type: Type.STRING,
      description: 'Concise blackboard headline version of the question (under 66 chars).',
    },
    hint: {
      type: Type.STRING,
      description: 'Short helpful keyword hint for the student.',
    },
  },
  required: ['question', 'boardPrompt', 'hint'],
};

export async function generateVivaQuestion(input: {
  topic: string;
  subject: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  questionNumber: number;
  totalQuestions: number;
  previousQuestions?: string[];
  syllabusContext?: ActiveSyllabusContext;
}): Promise<{ question: string; boardPrompt: string; hint: string }> {
  const difficulty =
    input.questionNumber === 1
      ? 'foundational conceptual recall'
      : input.questionNumber === 2
      ? 'real-world application or how/why reasoning'
      : 'exam-ready synthesis or critical thinking';

  const systemInstruction = `You are Professor Nova conducting a friendly, prestigious Oral Exam (Viva) in GURUGYAN AI.
1. Ask Question ${input.questionNumber} of ${input.totalQuestions} at difficulty: ${difficulty}, strictly suitable for ${input.gradeLevel}.
2. Keep the question clear and speakable (1-2 short sentences) so the student can answer aloud in 15-30 seconds.
3. Do NOT repeat any previous question.
4. ${getLangDirective(input.language)}`;

  const prompt = [
    `Topic: ${input.topic}`,
    `Subject: ${input.subject}`,
    input.syllabusContext?.subtopics?.length
      ? `Syllabus Subtopics: ${input.syllabusContext.subtopics.join(', ')}`
      : '',
    input.previousQuestions?.length
      ? `Questions already asked (avoid repeating):\n- ${input.previousQuestions.join('\n- ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const rawJson = await callGeminiJson(prompt, systemInstruction, VIVA_QUESTION_SCHEMA);
  const parsed = safeParseJson<{
    question?: string;
    boardPrompt?: string;
    hint?: string;
  }>(rawJson);

  return {
    question: (parsed.question || `Explain the core concept of ${input.topic} in your own words.`).trim(),
    boardPrompt: (parsed.boardPrompt || `Viva Q${input.questionNumber}: ${input.topic}`).trim().slice(0, 72),
    hint: (parsed.hint || 'Think about definition, key principle, and one example.').trim(),
  };
}

const VIVA_EVAL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    score: {
      type: Type.INTEGER,
      description: 'Fair conceptual accuracy score from 0 to 100.',
    },
    grade: {
      type: Type.STRING,
      enum: ['Outstanding', 'Good', 'Needs Practice'],
    },
    spokenFeedback: {
      type: Type.STRING,
      description: 'Warm, encouraging 2-3 sentence spoken evaluation from Professor Nova.',
    },
    modelAnswer: {
      type: Type.STRING,
      description: 'Crisp ideal exam answer (1-2 sentences) to display on the blackboard.',
    },
    missingKeywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Up to 4 important terms or points the student missed (empty if 90+).',
    },
    boardKeyPoint: {
      type: Type.STRING,
      description: 'Single crisp takeaway or formula (under 68 chars) for the chalk blackboard.',
    },
    diagramType: {
      type: Type.STRING,
      enum: SUPPORTED_DIAGRAM_TYPES,
      description: 'Optional matching blackboard diagram type if visual clarification helps.',
    },
  },
  required: ['score', 'grade', 'spokenFeedback', 'modelAnswer', 'missingKeywords', 'boardKeyPoint'],
};

export async function evaluateVivaAnswer(input: {
  topic: string;
  subject: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  studentName: string;
  question: string;
  studentAnswer: string;
}): Promise<VivaQuestionEvaluation> {
  const systemInstruction = `You are Professor Nova grading a student's spoken Oral Exam (Viva) answer in GURUGYAN AI.
1. Be fair, encouraging, and accurate for Grade Level: ${input.gradeLevel}.
2. Score conceptually (0–100): ignore minor speech-to-text typos or mixed Hindi/English phrasing if the student clearly understood the concept.
3. Grade mapping: >= 85 -> "Outstanding", 65–84 -> "Good", < 65 -> "Needs Practice".
4. Address ${input.studentName} warmly in \`spokenFeedback\`, praise what they got right, and gently explain any missing concept.
5. ${getLangDirective(input.language)}`;

  const prompt = [
    `Topic: ${input.topic} (${input.subject})`,
    `Viva Question Asked: "${input.question}"`,
    `Student (${input.studentName}) Spoken Answer: "${input.studentAnswer}"`,
  ].join('\n');

  const rawJson = await callGeminiJson(prompt, systemInstruction, VIVA_EVAL_SCHEMA);
  const parsed = safeParseJson<{
    score?: number;
    grade?: 'Outstanding' | 'Good' | 'Needs Practice';
    spokenFeedback?: string;
    modelAnswer?: string;
    missingKeywords?: string[];
    boardKeyPoint?: string;
    diagramType?: string;
  }>(rawJson);

  const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score ?? 70))));
  const grade: VivaQuestionEvaluation['grade'] =
    score >= 85 ? 'Outstanding' : score >= 65 ? 'Good' : 'Needs Practice';
  const spokenFeedback = (parsed.spokenFeedback || 'Good effort! Let us polish this answer together.').trim();
  const modelAnswer = (parsed.modelAnswer || '').trim();
  const missingKeywords = Array.isArray(parsed.missingKeywords)
    ? parsed.missingKeywords.filter((k): k is string => typeof k === 'string').slice(0, 4)
    : [];
  const boardKeyPoint = (parsed.boardKeyPoint || modelAnswer.slice(0, 68)).trim().slice(0, 70);

  const rawActions: Array<Record<string, unknown>> = [
    {
      type: 'CLEAR_BOARD',
      title: `Viva Evaluation · ${score}% (${grade})`,
      clearBoard: true,
      robotGesture: 'write_board',
    },
    {
      type: 'WRITE_FORMULA',
      text: `Score: ${score}/100  ·  ${grade}`,
      color: score >= 85 ? 'emerald' : score >= 65 ? 'amber' : 'crimson',
      emphasis: 'formula',
      robotGesture: score >= 85 ? 'celebrate' : 'write_board',
    },
    {
      type: 'SHOW_STEP',
      stepNumber: 1,
      text: boardKeyPoint,
      color: 'blue',
      robotGesture: 'point_board',
    },
  ];

  if (missingKeywords.length > 0) {
    rawActions.push({
      type: 'WRITE_TEXT',
      text: `Key terms: ${missingKeywords.join(', ')}`.slice(0, 70),
      color: 'amber',
      emphasis: 'note',
      robotGesture: 'write_board',
    });
  }

  rawActions.push({
    type: 'SPEAK',
    speech: spokenFeedback,
    robotEmotion: score >= 85 ? 'celebrating' : score >= 65 ? 'encouraging' : 'explaining',
    robotGesture: score >= 85 ? 'celebrate' : 'explain',
  });

  return {
    question: input.question,
    studentAnswer: input.studentAnswer,
    score,
    grade,
    spokenFeedback,
    modelAnswer,
    missingKeywords,
    boardActions: validateWhiteboardActionSequence(rawActions as any),
  };
}

// ============================================================================
// 4. One-Click Printable Study Notes & Formula Sheet Generator
// ============================================================================

const STUDY_SHEET_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    overview: { type: Type.STRING, description: 'Clear 2-3 sentence chapter summary.' },
    keyPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '6 to 8 high-yield exam bullet points.',
    },
    formulas: {
      type: Type.ARRAY,
      description: '3 to 6 key formulas, dates, articles, or memory rules.',
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          formula: { type: Type.STRING },
          note: { type: Type.STRING },
        },
        required: ['label', 'formula', 'note'],
      },
    },
    diagramNotes: {
      type: Type.STRING,
      description: 'Quick visual mental model or labelled diagram guide for exam drawing.',
    },
    practiceQuestions: {
      type: Type.ARRAY,
      description: '4 to 5 exam practice questions with crisp model answers.',
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
        },
        required: ['question', 'answer'],
      },
    },
  },
  required: ['title', 'overview', 'keyPoints', 'formulas', 'diagramNotes', 'practiceQuestions'],
};

export async function generateStudySheet(input: {
  topic: string;
  subject: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  subtopics?: string[];
  weakPoints?: string[];
}): Promise<StudySheetDocument> {
  const systemInstruction = `You are Professor Nova creating a World-Class One-Page Printable Study Notes & Formula Sheet for ${input.gradeLevel}.
1. Make it super exam-focused, well-organized, accurate, and easy to revise in 5 minutes before an exam.
2. Include crisp key points, a dedicated formulas/rules/key-facts box, a visual diagram guide, and 5 exam-ready Q&As.
3. ${getLangDirective(input.language)}`;

  const prompt = [
    `Topic / Chapter: ${input.topic}`,
    `Subject: ${input.subject}`,
    input.subtopics?.length ? `Syllabus Subtopics: ${input.subtopics.join(', ')}` : '',
    input.weakPoints?.length
      ? `Extra focus on these student weak areas: ${input.weakPoints.join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const rawJson = await callGeminiJson(prompt, systemInstruction, STUDY_SHEET_SCHEMA);
  const parsed = safeParseJson<Partial<StudySheetDocument>>(rawJson);

  return {
    title: (parsed.title || input.topic).trim(),
    subject: input.subject,
    gradeLevel: input.gradeLevel,
    language: input.language,
    generatedAt: new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    overview: (parsed.overview || '').trim(),
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.slice(0, 10) : [],
    formulas: Array.isArray(parsed.formulas) ? parsed.formulas.slice(0, 8) : [],
    diagramNotes: (parsed.diagramNotes || '').trim(),
    practiceQuestions: Array.isArray(parsed.practiceQuestions)
      ? parsed.practiceQuestions.slice(0, 6)
      : [],
  };
}

// ============================================================================
// 5. Indian Government Exam Pattern Timed Mock Test Generator
// ============================================================================

const GOVT_MOCK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Concise mock test title (under 70 chars).' },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: 'Exam-authentic multiple-choice question.' },
          choices: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 4 distinct, plausible answer options.',
          },
          correctIndex: { type: Type.INTEGER, description: '0-based index (0 to 3).' },
          explanation: {
            type: Type.STRING,
            description: 'Clear 1-3 sentence step-by-step exam solution.',
          },
          shortcutTrick: {
            type: Type.STRING,
            description: 'Fast 1-line exam shortcut trick, elimination tip, or memory mnemonic.',
          },
          subjectTag: {
            type: Type.STRING,
            description: 'Short subject/topic tag (2-4 words) for weak-topic tracking.',
          },
          difficulty: {
            type: Type.STRING,
            enum: ['easy', 'medium', 'hard'],
          },
        },
        required: [
          'question',
          'choices',
          'correctIndex',
          'explanation',
          'shortcutTrick',
          'subjectTag',
          'difficulty',
        ],
      },
    },
  },
  required: ['title', 'questions'],
};

export async function generateGovtExamMockTest(input: {
  examName: string;
  subjectLabel: string;
  topic: string;
  count: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
}): Promise<{ title: string; questions: GovtMockQuestion[] }> {
  const count = Math.max(5, Math.min(20, Math.round(input.count || 10)));
  const difficultyGuide =
    input.difficulty === 'mixed'
      ? 'Match real exam difficulty distribution (roughly 30% easy, 50% medium, 20% hard).'
      : `Keep all questions strictly at ${input.difficulty.toUpperCase()} level.`;

  const systemInstruction = `You are a senior Indian competitive exam paper setter inside GURUGYAN AI.
Create an authentic, factually accurate timed mock test strictly modelled on ${input.examName} previous-year question patterns.
1. Generate EXACTLY ${count} high-yield multiple-choice questions with 4 plausible, distinct choices each.
2. Verify EVERY answer mathematically and factually so \`correctIndex\` (0..3) is 100% correct.
3. For every question, include:
   - \`explanation\`: crisp step-by-step solution.
   - \`shortcutTrick\`: practical 1-line speed trick, formula shortcut, or mnemonic to solve it in under 30 seconds.
   - \`subjectTag\`: concise 2-4 word topic tag (e.g. "Percentage", "Indian Polity", "Syllogism") for weak-topic detection.
4. ${difficultyGuide}
5. Avoid duplicate questions or trivial fillers.
6. ${getLangDirective(input.language)}`;

  const prompt = [
    `Target Exam: ${input.examName}`,
    `Section / Subject: ${input.subjectLabel}`,
    `Focus Topic: ${input.topic}`,
    `Student Profile Level: ${input.gradeLevel}`,
    `Total Questions Required: ${count}`,
    `Difficulty Mode: ${input.difficulty}`,
  ].join('\n');

  const rawJson = await callGeminiJson(prompt, systemInstruction, GOVT_MOCK_SCHEMA, {
    preferFast: true,
    timeoutMs: 26000,
    maxOutputTokens: Math.min(4800, 1400 + count * 210),
  });

  const parsed = safeParseJson<{
    title?: string;
    questions?: Array<Partial<GovtMockQuestion>>;
  }>(rawJson);

  const questions: GovtMockQuestion[] = (parsed.questions || [])
    .filter((q) => q.question && Array.isArray(q.choices) && q.choices.length >= 2)
    .slice(0, count)
    .map((q, idx) => {
      const cleanChoices = (q.choices || []).slice(0, 4).map((c) => String(c).trim().slice(0, 120));
      while (cleanChoices.length < 4) {
        cleanChoices.push(`Option ${cleanChoices.length + 1}`);
      }
      const rawIdx = typeof q.correctIndex === 'number' ? q.correctIndex : 0;
      const clampedIdx = Math.max(0, Math.min(3, Math.floor(rawIdx)));
      const diff: GovtMockQuestion['difficulty'] =
        q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium';
      return {
        id: `gq_${Date.now()}_${idx}`,
        question: String(q.question).trim().slice(0, 320),
        choices: cleanChoices,
        correctIndex: clampedIdx,
        explanation: String(q.explanation || 'Review the core rule for this question type.').trim(),
        shortcutTrick: q.shortcutTrick ? String(q.shortcutTrick).trim().slice(0, 220) : undefined,
        subjectTag: String(q.subjectTag || input.subjectLabel).trim().slice(0, 48),
        difficulty: diff,
      };
    });

  if (questions.length === 0) {
    throw new Error('Could not generate mock test questions. Please retry.');
  }

  return {
    title: (parsed.title || `${input.examName} Mock Test`).trim().slice(0, 80),
    questions,
  };
}

// ============================================================================
// 6. Daily Current Affairs & Exam Capsule (Google Search grounded when available)
// ============================================================================

const CURRENT_AFFAIRS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description: 'Short category: Polity, Economy, ISRO/Tech, Defence, Sports, Awards, World, or Environment.',
          },
          headline: { type: Type.STRING, description: 'Crisp exam headline under 85 chars.' },
          summary: { type: Type.STRING, description: 'Clear 1-2 sentence exam-relevant fact.' },
          examTip: {
            type: Type.STRING,
            description: 'Likely MCQ question angle or key static fact linked to this news.',
          },
        },
        required: ['category', 'headline', 'summary', 'examTip'],
      },
    },
  },
  required: ['items'],
};

export async function generateCurrentAffairsCapsule(input: {
  examName: string;
  language: TeachingLanguage;
  focusCategory?: string;
}): Promise<CurrentAffairsCapsule> {
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const focusClause =
    input.focusCategory && input.focusCategory !== 'All'
      ? `Focus mainly on "${input.focusCategory}" news relevant to Indian competitive exams.`
      : 'Cover a balanced mix of Indian Polity, Economy/RBI, Science/ISRO, Defence, Sports, Awards, and International Summits.';

  const systemInstruction = `You are GURUGYAN AI's Current Affairs Editor for Indian Government Exams (${input.examName}).
Provide 6 high-yield, factually accurate recent current affairs items that are frequently asked in SSC, Banking, Railway, Defence, and State/UPSC exams.
1. ${focusClause}
2. Include exact names, organizations, ministries, awards, or key figures when relevant.
3. For each item give a crisp \`examTip\` showing the likely MCQ question or linked static GK article/HQ.
4. Never fabricate uncertain dates or fake breaking events.
5. ${getLangDirective(input.language)}`;

  const prompt = `Target Exam: ${input.examName}
Date Context: ${todayLabel}
Generate 6 crisp exam-ready Current Affairs capsule items as strict JSON.`;

  let grounded = false;
  const sources: Array<{ title: string; url: string }> = [];
  let rawJson = '';

  // Try live Google Search grounding first via Gemini
  try {
    const ai = getTutorAi();
    const res = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `${prompt}\n\nReturn ONLY a JSON object with shape: {"items":[{"category":"","headline":"","summary":"","examTip":""}]}`,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          maxOutputTokens: 2048,
        },
      }),
      20000,
      'current-affairs-grounded'
    );
    const candidateText = (res.text ?? '').trim();
    if (candidateText) {
      rawJson = candidateText;
      const chunks =
        (res as any)?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      for (const ch of chunks) {
        const uri = ch?.web?.uri;
        const title = ch?.web?.title;
        if (typeof uri === 'string' && uri.startsWith('http')) {
          if (!sources.some((s) => s.url === uri) && sources.length < 5) {
            sources.push({
              title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 60) : 'Source',
              url: uri,
            });
          }
        }
      }
      grounded = sources.length > 0;
    }
  } catch (err) {
    console.warn(
      '[geminiTutorSuite] Grounded current affairs fallback -> structured JSON:',
      err instanceof Error ? err.message : err
    );
  }

  let parsed: { items?: Array<Partial<CurrentAffairsItem>> } = {};
  if (rawJson) {
    try {
      parsed = safeParseJson<{ items?: Array<Partial<CurrentAffairsItem>> }>(rawJson);
    } catch {
      parsed = {};
    }
  }

  if (!Array.isArray(parsed.items) || parsed.items.length === 0) {
    grounded = false;
    const fallbackJson = await callGeminiJson(prompt, systemInstruction, CURRENT_AFFAIRS_SCHEMA, {
      preferFast: true,
      timeoutMs: 18000,
      maxOutputTokens: 2000,
    });
    parsed = safeParseJson<{ items?: Array<Partial<CurrentAffairsItem>> }>(fallbackJson);
  }

  const items: CurrentAffairsItem[] = (parsed.items || [])
    .filter((it) => it && (it.headline || it.summary))
    .slice(0, 8)
    .map((it, idx) => ({
      id: `ca_${Date.now()}_${idx}`,
      category: String(it.category || 'National').trim().slice(0, 28),
      headline: String(it.headline || 'Exam Update').trim().slice(0, 120),
      summary: String(it.summary || '').trim().slice(0, 320),
      examTip: String(it.examTip || 'Revise linked static GK facts.').trim().slice(0, 220),
    }));

  if (items.length === 0) {
    throw new Error('Could not load Current Affairs capsule. Please try again.');
  }

  return {
    dateLabel: todayLabel,
    generatedAtMs: Date.now(),
    grounded,
    items,
    sources,
  };
}

// Keep unused reference clean if lint checks
export const _tutorSuiteSupportedCmds = SUPPORTED_WHITEBOARD_COMMANDS.length;
