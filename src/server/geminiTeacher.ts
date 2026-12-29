import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  SUPPORTED_DIAGRAM_TYPES,
  SUPPORTED_WHITEBOARD_COMMANDS,
  validateWhiteboardActionSequence,
} from '../lib/whiteboardActionEngine.ts';
import type {
  ActiveSyllabusContext,
  AutonomousDifficulty,
  AutonomousSessionMode,
  AutonomousSessionState,
  AutonomousTurnUpdate,
  GradeLevel,
  HomeworkAttachment,
  HomeworkCompletionSource,
  HomeworkSequenceResponse,
  HomeworkSolveResponse,
  HomeworkUploadKind,
  SequentialHomeworkItem,
  SessionMemoryContext,
  SyllabusChapter,
  TeacherLessonResponse,
  TeachingAction,
  TeachingAnalysisMetadata,
  TeachingLanguage,
  TeachingMode,
} from '../types/classroom.ts';
import {
  formatCurriculumRagPrompt,
  retrieveApprovedCurriculumChunks,
} from './curriculumRag.ts';
import {
  generateOpenRouterJson,
  isOpenRouterConfigured,
} from './openRouterService.ts';

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return key;
}

// Shared Gemini client for text reasoning, multimodal homework analysis, and transcription
let cachedAi: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: getApiKey(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

// Dedicated v1beta client for Gemini 3.8 TTS & Gemini 3.5 Transcribe (@google/genai >= 3.0 defaults to v1)
let cachedTtsAi: GoogleGenAI | null = null;
function getTtsClient(): GoogleGenAI {
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey: getApiKey(),
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

function isDailyOrLongQuotaError(msg: string): boolean {
  if (/per day limit exceeded|GenerateRequestsPerDay/i.test(msg)) {
    return true;
  }
  const retrySecMatch = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (retrySecMatch && Number(retrySecMatch[1]) > 12) {
    return true;
  }
  if (/retry in (?:\d+h|\d+m)/i.test(msg)) {
    return true;
  }
  return false;
}

function parseQuotaCooldownMs(msg: string): number {
  const retrySecMatch = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (retrySecMatch) {
    return Math.min(60 * 60 * 1000, Math.max(60 * 1000, Number(retrySecMatch[1]) * 1000));
  }
  if (/per day limit exceeded|GenerateRequestsPerDay/i.test(msg)) {
    return 30 * 60 * 1000;
  }
  return 2 * 60 * 1000;
}

/**
 * Exponential backoff retry wrapper for transient 5xx, short 429 RPM bursts, or network failures.
 * Never retries daily quota exhaustion or long retryDelay errors.
 */
async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (isDailyOrLongQuotaError(msg)) {
        throw err;
      }
      const isTransient =
        /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|fetch failed|ECONNRESET/i.test(
          msg
        );
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const retryMatch = msg.match(/retry in (\d+(?:\.\d+)?)s/i);
      const delayMs = retryMatch
        ? Math.min(6000, Math.ceil(Number(retryMatch[1]) * 1000) + 350)
        : 900 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delayMs));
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

/**
 * Queries primary model ('gemini-4-hydrogen', or fast 'gemini-3.5-flash-lite' when preferFast=true)
 * with timeouts and automatic fallback on 429/503/timeout spikes.
 */
async function generateJsonWithModelFallback(
  ai: GoogleGenAI,
  contents: unknown,
  systemInstruction: string,
  responseSchema: unknown,
  options: { preferFast?: boolean; timeoutMs?: number; maxOutputTokens?: number } = {}
) {
  const preferFast = options.preferFast ?? true;
  const timeoutMs = options.timeoutMs ?? 20000;
  const primaryModel = preferFast ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
  const primaryThinking = preferFast ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  const fallbackModel = preferFast ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite';
  const fallbackThinking = preferFast ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL;
  const maxOut = options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {};

  try {
    return await withGeminiRetry(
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
              thinkingConfig: {
                thinkingLevel: primaryThinking,
              },
            },
          }),
          timeoutMs,
          primaryModel
        ),
      preferFast ? 0 : 1
    );
  } catch (primaryErr) {
    const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    if (
      /429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|overloaded|timed out|DEADLINE_EXCEEDED/i.test(
        msg
      )
    ) {
      return await withGeminiRetry(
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
                thinkingConfig: {
                  thinkingLevel: fallbackThinking,
                },
              },
            }),
            timeoutMs,
            fallbackModel
          ),
        0
      );
    }
    throw primaryErr;
  }
}

const WHITEBOARD_ACTION_ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    type: {
      type: Type.STRING,
      enum: SUPPORTED_WHITEBOARD_COMMANDS,
      description:
        'Whiteboard or speech action command. Interleave SPEAK with progressive board commands (CLEAR_BOARD, WRITE_TEXT, WRITE_FORMULA, DRAW_TRIANGLE, DRAW_GRAPH, DRAW_DIAGRAM, DRAW_LINE, DRAW_SHAPE, INSERT_LABEL, SHOW_STEP, SHOW_IMAGE, HIGHLIGHT, ERASE, ANIMATE_OBJECT, ASK_QUESTION, WAIT_FOR_ANSWER, EXPLAIN_NEXT_STEP).',
    },
    stage: {
      type: Type.STRING,
      enum: [
        'UNDERSTAND',
        'ANALYZE',
        'PLAN',
        'EXPLAIN',
        'WRITE',
        'VISUALIZE',
        'INTERACT',
        'EVALUATE',
        'ADAPT',
        'SUMMARIZE',
      ],
      description: 'Which step of the 10-step teaching workflow this action fulfills.',
    },
    speech: {
      type: Type.STRING,
      description: 'Natural conversational explanation spoken aloud by Professor Nova (when type is SPEAK).',
    },
    text: {
      type: Type.STRING,
      description: 'Concise formula, equation, label, or step written onto the whiteboard (keep under 72 chars).',
    },
    title: {
      type: Type.STRING,
      description: 'Optional heading written at top of whiteboard.',
    },
    stepNumber: {
      type: Type.INTEGER,
      description: 'Step number when type is SHOW_STEP.',
    },
    color: {
      type: Type.STRING,
      enum: ['ink', 'blue', 'amber', 'emerald', 'crimson'],
    },
    emphasis: {
      type: Type.STRING,
      enum: ['title', 'formula', 'step', 'note'],
    },
    clearBoard: {
      type: Type.BOOLEAN,
      description: 'Set true when starting a fresh board or with CLEAR_BOARD.',
    },
    shapeType: {
      type: Type.STRING,
      enum: ['rectangle', 'circle', 'polygon', 'arrow'],
    },
    coordinates: {
      type: Type.ARRAY,
      items: { type: Type.NUMBER },
      description: 'Normalized [x1, y1, x2, y2] in 0..1 for DRAW_LINE.',
    },
    labelPosition: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
      },
    },
    eraseTarget: {
      type: Type.STRING,
      description: 'Target text or "last_line" / "diagram" for ERASE.',
    },
    imageCaption: {
      type: Type.STRING,
      description: 'Caption for SHOW_IMAGE.',
    },
    diagram: {
      type: Type.OBJECT,
      properties: {
        diagramType: {
          type: Type.STRING,
          enum: SUPPORTED_DIAGRAM_TYPES,
        },
        title: { type: Type.STRING },
        labels: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        values: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
        },
        equation: { type: Type.STRING },
        note: { type: Type.STRING },
      },
    },
    highlightTarget: {
      type: Type.STRING,
      description: 'Key phrase or formula on the board to highlight.',
    },
    animationMode: {
      type: Type.STRING,
      enum: [
        'trace',
        'area_proof',
        'pulse_vertex',
        'slope_tangent',
        'fill_slices',
        'orbit_flow',
        'wave_oscillation',
      ],
    },
    question: {
      type: Type.STRING,
      description: 'Interactive check-for-understanding question for the student or class.',
    },
    choices: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Optional 4 short answer choices for group quiz participation.',
    },
    correctChoiceIndex: {
      type: Type.INTEGER,
      description: '0-based index of the correct choice when choices are provided.',
    },
    expectedAnswerHint: {
      type: Type.STRING,
      description: 'Short explanation of the right answer.',
    },
    robotEmotion: {
      type: Type.STRING,
      enum: ['friendly', 'explaining', 'curious', 'thinking', 'encouraging', 'celebrating'],
    },
    robotGesture: {
      type: Type.STRING,
      enum: ['idle', 'wave', 'explain', 'point_board', 'write_board', 'listen', 'celebrate'],
    },
  },
  required: ['type'],
};

const TEACHING_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    topic: {
      type: Type.STRING,
      description: 'Short clear title of the concept or subject being discussed.',
    },
    summary: {
      type: Type.STRING,
      description: 'Concise 1-2 sentence learning summary for personal history.',
    },
    conversationPhase: {
      type: Type.STRING,
      enum: ['welcome', 'ask_topic', 'teaching', 'evaluating'],
      description:
        'Use "ask_topic" when the student only selected or named a broad subject (e.g. "Biology", "Mathematics", "Physics") without specifying a topic yet. Use "teaching" when explaining a specific topic. Use "evaluating" when grading a student answer.',
    },
    suggestedTopics: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'When conversationPhase is "ask_topic", list 3 to 4 grade-appropriate topics inside that chosen subject for the student to pick from.',
    },
    analysis: {
      type: Type.OBJECT,
      description: 'Phase 4 Intelligent Teaching Brain analysis (Steps 1-3 & 8-9 of the 10-step workflow).',
      properties: {
        detectedClassLevel: {
          type: Type.STRING,
          description: 'Detected or target student class level (Class 1 to Postgraduate).',
        },
        subject: {
          type: Type.STRING,
          description: 'Academic subject (Mathematics, Physics, Chemistry, Biology, Computer Science, English, Hindi, History, Geography, Economics, Commerce, etc.).',
        },
        topic: {
          type: Type.STRING,
        },
        struggleConcept: {
          type: Type.STRING,
          description: 'Exact concept or sub-skill the student is asking about or struggling with.',
        },
        difficulty: {
          type: Type.STRING,
          enum: ['foundational', 'intermediate', 'advanced'],
        },
        lessonPlanSteps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Logical 3-to-5 step teaching plan created for this topic.',
        },
        currentStepNumber: {
          type: Type.INTEGER,
        },
        totalSteps: {
          type: Type.INTEGER,
        },
        studentEvaluation: {
          type: Type.OBJECT,
          properties: {
            wasAnswerAttempt: { type: Type.BOOLEAN },
            isCorrect: { type: Type.BOOLEAN },
            misunderstandingDetected: { type: Type.STRING },
            adaptiveStrategy: { type: Type.STRING },
          },
        },
      },
      required: ['subject', 'topic', 'struggleConcept', 'lessonPlanSteps'],
    },
    autonomousUpdate: {
      type: Type.OBJECT,
      description:
        'Phase 5 Autonomous Teaching Engine state transition update. Always populate when starting, continuing, evaluating, or interrupting a GK quiz, oral viva, practice test, or structured subject lesson.',
      properties: {
        nextState: {
          type: Type.STRING,
          enum: [
            'WELCOME',
            'SUBJECT_SELECTION',
            'LEVEL_SELECTION',
            'SESSION_SETUP',
            'TEACHING',
            'QUESTION_PRESENTATION',
            'WAITING_FOR_STUDENT',
            'ANSWER_EVALUATION',
            'FEEDBACK_AND_EXPLANATION',
            'NEXT_QUESTION',
            'SESSION_SUMMARY',
          ],
        },
        mode: {
          type: Type.STRING,
          enum: ['idle', 'gk_quiz', 'viva', 'practice_test', 'subject_teaching'],
        },
        intent: {
          type: Type.STRING,
          enum: [
            'start_session',
            'answer_evaluation',
            'interruption_doubt',
            'hint_request',
            'repeat_question',
            'language_switch',
            'difficulty_adjust',
            'subject_selection',
            'teaching_step',
            'session_complete',
          ],
        },
        subject: { type: Type.STRING },
        topic: { type: Type.STRING },
        difficulty: {
          type: Type.STRING,
          enum: ['easy', 'medium', 'hard'],
        },
        wasAnswerAttempt: { type: Type.BOOLEAN },
        isCorrect: { type: Type.BOOLEAN },
        marksAwarded: { type: Type.INTEGER },
        explanationGiven: { type: Type.STRING },
        currentQuestionNumber: { type: Type.INTEGER },
        totalQuestions: { type: Type.INTEGER },
        preserveCurrentQuestion: { type: Type.BOOLEAN },
        sessionComplete: { type: Type.BOOLEAN },
        nextQuestion: {
          type: Type.OBJECT,
          properties: {
            number: { type: Type.INTEGER },
            text: { type: Type.STRING },
            choices: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            expectedAnswerHint: { type: Type.STRING },
            topicTag: { type: Type.STRING },
          },
        },
      },
      required: ['nextState', 'mode', 'intent', 'subject', 'topic', 'currentQuestionNumber', 'totalQuestions'],
    },
    actions: {
      type: Type.ARRAY,
      description:
        'Ordered progressive sequence of 5 to 10 synchronized teaching events interleaving SPEAK and Smart Whiteboard commands. Never dump a lesson into a single text block.',
      items: WHITEBOARD_ACTION_ITEM_SCHEMA,
    },
    followUpSuggestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Up to 3 short follow-up questions the student can ask next.',
    },
    practiceQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '1 to 2 practice questions summarizing the lesson.',
    },
  },
  required: ['topic', 'summary', 'analysis', 'actions'],
};

const HOMEWORK_SOLVE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedSubject: {
      type: Type.STRING,
      description: 'Academic subject detected from the homework question/image/PDF.',
    },
    detectedGradeLevel: {
      type: Type.STRING,
      description: 'Estimated student class/grade level.',
    },
    extractedQuestion: {
      type: Type.STRING,
      description: 'Exact problem statement transcribed or summarized from the upload/input.',
    },
    coreConcept: {
      type: Type.STRING,
      description: 'Underlying theorem, formula, or principle needed to solve the assignment.',
    },
    steps: {
      type: Type.ARRAY,
      description: 'Step-by-step instructional breakdown. Never give only the final answer.',
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          explanation: { type: Type.STRING },
          formulaOrKeyRule: { type: Type.STRING },
        },
        required: ['stepNumber', 'title', 'explanation'],
      },
    },
    finalSummary: {
      type: Type.STRING,
      description: 'Clear verification of the final result and why it makes sense.',
    },
    practiceCheckQuestion: {
      type: Type.STRING,
      description: 'Follow-up check question to ensure the student understood the method.',
    },
    actions: {
      type: Type.ARRAY,
      description: 'Synchronized sequence of 6 to 10 SPEAK and Smart Whiteboard actions teaching the solution step by step.',
      items: WHITEBOARD_ACTION_ITEM_SCHEMA,
    },
  },
  required: [
    'detectedSubject',
    'extractedQuestion',
    'coreConcept',
    'steps',
    'finalSummary',
    'practiceCheckQuestion',
    'actions',
  ],
};

export interface TeacherPromptInput {
  question: string;
  studentName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  teachingMode?: TeachingMode;
  currentTopic?: string;
  syllabusContext?: ActiveSyllabusContext;
  sessionMemory?: Partial<SessionMemoryContext>;
  autonomousSession?: Partial<AutonomousSessionState>;
  recentHistory?: Array<{ role: 'student' | 'teacher'; content: string }>;
}

function getTeachingModeDirective(mode: TeachingMode = 'EXPLAIN'): string {
  switch (mode) {
    case 'HOMEWORK':
      return 'ACTIVE TEACHING MODE: HOMEWORK MODE. Break down the student problem into numbered sub-steps using SHOW_STEP and WRITE_FORMULA. Do NOT simply hand over the final answer; guide the student through the method and invite them to ask about any individual step.';
    case 'DOUBT':
      return 'ACTIVE TEACHING MODE: DOUBT CLEARING MODE. Zoom in on the exact misconception or difficult concept the student is stuck on. Use a fresh analogy, draw a clear diagram, and verify their understanding with a focused follow-up check.';
    case 'PRACTICE':
      return 'ACTIVE TEACHING MODE: PRACTICE & EVALUATION MODE. Evaluate the student answer carefully. If correct, celebrate (robotEmotion: "celebrating", robotGesture: "celebrate") and present a slightly more challenging problem. If incorrect, respond warmly, identify the misunderstanding, explain using a different example, and ask a guided retry question.';
    case 'REVISION':
      return 'ACTIVE TEACHING MODE: REVISION MODE. Summarize key formulas, core definitions, and visual diagrams concisely on the whiteboard (using CLEAR_BOARD, WRITE_FORMULA, DRAW_DIAGRAM, HIGHLIGHT), then test retention with a quick summary quiz.';
    case 'EXPLAIN':
    default:
      return 'ACTIVE TEACHING MODE: EXPLAIN MODE. Follow the complete 10-step teaching sequence (Understand -> Analyze -> Plan -> Explain -> Write -> Visualize -> Interact -> Evaluate -> Adapt -> Summarize) with progressive speech and whiteboard synchronization.';
  }
}

function detectEffectiveLanguage(
  question: string,
  preferred: TeachingLanguage
): TeachingLanguage {
  const trimmed = question.trim();
  if (/[\u0A00-\u0A7F]/.test(trimmed)) {
    return 'Punjabi';
  }
  if (/[\u0900-\u097F]/.test(trimmed)) {
    return 'Hindi';
  }
  if (/\b(in punjabi|punjabi mein|punjabi vich|speak punjabi|switch to punjabi|explain in punjabi|ਪੰਜਾਬੀ ਵਿੱਚ)\b/i.test(trimmed)) {
    return 'Punjabi';
  }
  if (/\b(in hindi|hindi mein|hindi me|speak hindi|switch to hindi|explain in hindi|हिंदी में)\b/i.test(trimmed)) {
    return 'Hindi';
  }
  if (/\b(in hinglish|hinglish mein|hinglish me)\b/i.test(trimmed)) {
    return 'Hinglish';
  }
  if (/\b(in english|english mein|english me|speak english|switch to english)\b/i.test(trimmed)) {
    return 'English';
  }
  return preferred;
}

type DetectedTurnKind =
  | 'start_gk'
  | 'start_viva'
  | 'start_practice_test'
  | 'quiz_interruption'
  | 'quiz_answer'
  | 'standard_turn';

function classifyAutonomousTurn(
  question: string,
  session?: Partial<AutonomousSessionState>
): {
  kind: DetectedTurnKind;
  interruptionSubkind?:
    | 'doubt'
    | 'hint'
    | 'repeat'
    | 'language_switch'
    | 'difficulty_adjust'
    | 'casual_chat';
  requestedDifficulty?: AutonomousDifficulty;
} {
  const q = question.trim();
  const isWaitingForAnswer =
    session?.state === 'WAITING_FOR_STUDENT' &&
    Boolean(session.currentQuestion?.text) &&
    (session.mode === 'gk_quiz' || session.mode === 'viva' || session.mode === 'practice_test');

  const wantsNewGk =
    /\b(prepare(?:\s+me)?\s+for\s+(?:gk|general\s+knowledge)|start\s+(?:a\s+)?(?:gk|general\s+knowledge)|(?:gk|general\s+knowledge)\s+(?:quiz|preparation|session|test|practice)|want\s+to\s+prepare\s+for\s+(?:gk|general\s+knowledge)|study\s+(?:gk|general\s+knowledge)|सामान्य\s+ज्ञान)\b/i.test(
      q
    );
  const wantsNewViva =
    /\b(start\s+(?:an?\s+)?(?:oral\s+)?(?:viva|oral\s+exam)|viva\s+mode|take\s+my\s+viva|मौखिक\s+परीक्षा)\b/i.test(
      q
    );
  const wantsNewPractice =
    /\b(start\s+(?:a\s+)?practice\s+test|take\s+(?:a\s+)?(?:practice|mock)\s+test|quiz\s+me\s+on|test\s+my\s+knowledge)\b/i.test(
      q
    );

  // If student explicitly starts a new GK/Viva/Practice session while not already mid-question
  if (!isWaitingForAnswer && wantsNewGk) return { kind: 'start_gk' };
  if (!isWaitingForAnswer && wantsNewViva) return { kind: 'start_viva' };
  if (!isWaitingForAnswer && wantsNewPractice) return { kind: 'start_practice_test' };

  if (isWaitingForAnswer) {
    // Allow explicit subject switch even during quiz
    const wantsSubjectSwitch =
      /\b(switch\s+to|stop\s+(?:the\s+)?quiz|end\s+(?:the\s+)?quiz|teach\s+me\s+(?:biology|physics|chemistry|mathematics|math|history|geography|english|hindi|computer\s+science|science)|i\s+want\s+to\s+study\s+(?:biology|physics|chemistry|mathematics|math|history|geography|english|hindi|computer\s+science|science))\b/i.test(
        q
      );
    if (wantsSubjectSwitch) {
      return { kind: 'standard_turn' };
    }

    // Casual human greetings, pauses, or meta-chatter should NEVER be misgraded as quiz answers!
    const isCasualMetaChat =
      /^(?:(?:hi+|hello+|hey+|namaste|namaskar|good\s+(?:morning|afternoon|evening))[\s,!?.।]*(?:ma'?am|mam|madam|teacher|professor|nova|ji)?[\s,!?.।]*)?(?:how\s+are\s+you|kaise\s+ho|kaisi\s+ho|kaise\s+hain|kaisi\s+hain|aap\s+kais[ei]\s+(?:ho|hain)|kya\s+haal\s+hai|all\s+good|ok+|okay|haan|hanji|ji|yes\s+ma'?am|wait|ek\s+minute|one\s+second|hold\s+on|thank\s+you|thanks|shukriya|dhanyavaad|samajh\s+gaya|samajh\s+gayi|got\s+it)[\s,!?.।]*(?:ma'?am|mam|madam|teacher|ji)?[\s!?.।]*$/i.test(
        q
      ) ||
      /^(?:hi+|hello+|hey+|namaste|namaskar|good\s+(?:morning|afternoon|evening))[\s,!?.।]*(?:ma'?am|mam|madam|teacher|professor|nova|ji)?[\s!?.।]*$/i.test(
        q
      );
    if (isCasualMetaChat) {
      return { kind: 'quiz_interruption', interruptionSubkind: 'casual_chat' };
    }

    // Check for interruptions / doubts / hints / repeat / language switch / difficulty adjust
    if (/\b(make\s+(?:the\s+)?(?:next\s+)?question\s+(?:easier|simpler)|too\s+hard|easier\s+question|आसान)\b/i.test(q)) {
      return {
        kind: 'quiz_interruption',
        interruptionSubkind: 'difficulty_adjust',
        requestedDifficulty: 'easy',
      };
    }
    if (/\b(make\s+(?:the\s+)?(?:next\s+)?question\s+(?:harder|tougher|more\s+difficult)|harder\s+question|कठिन)\b/i.test(q)) {
      return {
        kind: 'quiz_interruption',
        interruptionSubkind: 'difficulty_adjust',
        requestedDifficulty: 'hard',
      };
    }
    if (/\b(repeat\s+(?:the\s+)?question|say\s+(?:that|it)\s+again|pardon|दोहरा|phir\s+se\s+bolo)\b/i.test(q)) {
      return { kind: 'quiz_interruption', interruptionSubkind: 'repeat' };
    }
    if (/\b(give\s+(?:me\s+)?a\s+hint|hint\s+please|need\s+a\s+hint|clue|मदद|हिंट)\b/i.test(q)) {
      return { kind: 'quiz_interruption', interruptionSubkind: 'hint' };
    }
    if (
      /\b(explain\s+in\s+hindi|hindi\s+mein\s+samjha|hindi\s+me\s+batao|switch\s+to\s+hindi|speak\s+in\s+hindi|हिंदी\s+में\s+समझा|explain\s+in\s+english|switch\s+to\s+english)\b/i.test(
        q
      )
    ) {
      return { kind: 'quiz_interruption', interruptionSubkind: 'language_switch' };
    }
    if (
      /\b(explain\s+(?:this|that|the\s+answer|it|more|again)|why\s+is\s+(?:this|that)\s+correct|why\s+was\s+(?:that|it)\s+(?:correct|wrong)|how\s+is\s+that|i\s+don'?t\s+understand|samjha|क्यों|समझ\s+नहीं)\b/i.test(
        q
      )
    ) {
      return { kind: 'quiz_interruption', interruptionSubkind: 'doubt' };
    }

    return { kind: 'quiz_answer' };
  }

  return { kind: 'standard_turn' };
}

/**
 * Deterministic server-side anti-false-positive guard so wrong choices, explicit
 * "I don't know" replies, or gibberish are NEVER falsely marked correct.
 */
function enforceStrictAnswerHonesty(
  studentInput: string,
  activeQ: AutonomousSessionState['currentQuestion'],
  modelIsCorrect: boolean
): boolean {
  if (!modelIsCorrect) return false;
  const norm = studentInput.trim().toLowerCase();
  if (!norm) return false;

  // Explicit "I don't know" / skip / pass is NEVER correct
  if (
    /\b(i\s+don'?t\s+know|idk|no\s+idea|not\s+sure|pata\s+nahi|nahi\s+pata|nahin\s+pata|bhool\s+gay[ai]|skip|pass|mujhe\s+nahi\s+aata|पता\s+नहीं|नहीं\s+पता)\b/i.test(
      norm
    )
  ) {
    return false;
  }

  // Deterministic check against multiple-choice options when correctChoiceIndex is known
  const choices = activeQ?.choices;
  const correctIdx = activeQ?.correctChoiceIndex;
  if (Array.isArray(choices) && choices.length >= 2 && typeof correctIdx === 'number' && correctIdx >= 0 && correctIdx < choices.length) {
    const letterMatch = norm.match(/^(?:option\s+|choice\s+|answer\s+is\s+|answer\s+)?([a-d]|[1-4])[\s.)]*$/i);
    if (letterMatch) {
      const token = letterMatch[1].toLowerCase();
      const chosenIdx =
        token === 'a' || token === '1'
          ? 0
          : token === 'b' || token === '2'
          ? 1
          : token === 'c' || token === '3'
          ? 2
          : 3;
      if (chosenIdx !== correctIdx) {
        return false;
      }
    }

    const cleanedNorm = norm.replace(/^[a-d][.):]\s*/i, '').trim();
    const correctChoiceText = choices[correctIdx].replace(/^[a-d][.):]\s*/i, '').trim().toLowerCase();
    const matchedWrongChoice = choices.some((ch, idx) => {
      if (idx === correctIdx) return false;
      const chClean = ch.replace(/^[a-d][.):]\s*/i, '').trim().toLowerCase();
      return chClean.length > 0 && cleanedNorm === chClean;
    });
    if (matchedWrongChoice && cleanedNorm !== correctChoiceText) {
      return false;
    }
  }

  return true;
}

function buildAutonomousStateDirective(
  turnInfo: ReturnType<typeof classifyAutonomousTurn>,
  input: TeacherPromptInput
): string {
  const session = input.autonomousSession;
  const activeQ = session?.currentQuestion;
  const qNum = session?.currentQuestionNumber || 1;
  const totalQ = session?.totalQuestions || 10;
  const score = session?.score || 0;
  const difficulty = turnInfo.requestedDifficulty || session?.difficulty || 'medium';
  const prevQuestions = (session?.previousQuestions || []).slice(-10);

  if (turnInfo.kind === 'start_gk' || turnInfo.kind === 'start_viva' || turnInfo.kind === 'start_practice_test') {
    const modeName: AutonomousSessionMode =
      turnInfo.kind === 'start_gk'
        ? 'gk_quiz'
        : turnInfo.kind === 'start_viva'
        ? 'viva'
        : 'practice_test';
    const subjectLabel = turnInfo.kind === 'start_gk' ? 'General Knowledge' : session?.subject || 'General Studies';
    const targetTotal = turnInfo.kind === 'start_viva' ? 5 : 10;

    return `CRITICAL PHASE 5 AUTONOMOUS SESSION START DIRECTIVE (${modeName.toUpperCase()}):
- The student wants to start an autonomous ${subjectLabel} session!
- NEVER stop after saying "Okay, let's begin. Here is your first question." without actually asking the question!
- In THIS EXACT RESPONSE you MUST:
  1. Warmly welcome the ${subjectLabel} session in 1 brief energetic sentence.
  2. IMMEDIATELY speak AND write **Question 1 of ${targetTotal}** clearly on the blackboard (\`CLEAR_BOARD\` with title "${subjectLabel} · Question 1/${targetTotal}", \`WRITE_TEXT\` with the exact question, and \`ASK_QUESTION\` with \`question\`, 4 concise \`choices\`, \`correctChoiceIndex\`, and \`expectedAnswerHint\`).
  3. Set \`autonomousUpdate\`:
     - \`nextState: "WAITING_FOR_STUDENT"\`
     - \`mode: "${modeName}"\`
     - \`intent: "start_session"\`
     - \`subject: "${subjectLabel}"\`
     - \`topic: "${subjectLabel} Practice Session"\`
     - \`difficulty: "${difficulty}"\`
     - \`currentQuestionNumber: 1\`
     - \`totalQuestions: ${targetTotal}\`
     - \`preserveCurrentQuestion: false\`
     - \`nextQuestion: { number: 1, text: "<exact Question 1 text>", choices: ["...", "...", "...", "..."], expectedAnswerHint: "<concise correct answer>", topicTag: "<subtopic>" }\`
  4. End actions with \`WAIT_FOR_ANSWER\` so the professor listens patiently for the student's answer to Question 1.`;
  }

  if (turnInfo.kind === 'quiz_interruption' && activeQ) {
    const sub = turnInfo.interruptionSubkind || 'doubt';
    return `CRITICAL PHASE 5 QUIZ INTERRUPTION & SEAMLESS RESUME DIRECTIVE (${sub.toUpperCase()}):
- The student is currently on Question ${qNum} of ${totalQ} (Current Score: ${score}/${Math.max(0, qNum - 1)}, Mode: ${session?.mode}, Difficulty: ${difficulty}).
- Active Question #${qNum}: "${activeQ.text}"${activeQ.choices?.length ? ` | Choices: ${activeQ.choices.join(' / ')}` : ''}.
- Previous explanation context: "${session?.lastEvaluation?.explanation || session?.previousExplanations?.slice(-1)[0] || 'None yet'}".
- The student made a non-answer conversational remark or interruption (${sub}) — they are NOT submitting an answer to Question ${qNum}!
- MANDATORY RULES:
  1. NEVER mark this as a correct or wrong answer! Do NOT restart the quiz, change their score (${score}), or increment currentQuestionNumber (keep it at ${qNum})!
  2. Respond naturally like a warm human teacher:
     - If "casual_chat": respond warmly and naturally to what they just said (e.g., greet back or say "Take your time!"), then gently remind them whenever they're ready to answer Question ${qNum}.
     - If "doubt": clearly explain the previous answer or concept with a concrete example.
     - If "hint": give a helpful clue for Question ${qNum} WITHOUT giving away the exact answer.
     - If "repeat": clearly repeat Question ${qNum} and its options.
     - If "language_switch": immediately switch to the requested language and re-explain / restate Question ${qNum} in that language!
     - If "difficulty_adjust": confirm you will adjust upcoming questions to "${difficulty}" level.
  3. After responding naturally, gently invite the student to resume Question ${qNum}: "${activeQ.text}".
  4. Set \`autonomousUpdate\`:
     - \`nextState: "WAITING_FOR_STUDENT"\`
     - \`mode: "${session?.mode || 'gk_quiz'}"\`
     - \`intent: "${sub === 'hint' ? 'hint_request' : sub === 'repeat' ? 'repeat_question' : sub === 'language_switch' ? 'language_switch' : sub === 'difficulty_adjust' ? 'difficulty_adjust' : 'interruption_doubt'}"\`
     - \`wasAnswerAttempt: false\`
     - \`preserveCurrentQuestion: true\`
     - \`difficulty: "${difficulty}"\`
     - \`currentQuestionNumber: ${qNum}\`
     - \`totalQuestions: ${totalQ}\`
     - \`nextQuestion\`: keep exact Question ${qNum}.
  5. End with \`WAIT_FOR_ANSWER\`.`;
  }

  if (turnInfo.kind === 'quiz_answer' && activeQ) {
    const isFinalQuestion = qNum >= totalQ;
    const nextNum = qNum + 1;

    return `CRITICAL PHASE 5 STRICT HONEST ANSWER EVALUATION & AUTO-PROGRESSION DIRECTIVE:
- The student just responded to Active Question ${qNum} of ${totalQ} in ${session?.subject || 'General Knowledge'} (Difficulty: ${difficulty}).
- Active Question #${qNum}: "${activeQ.text}"
${activeQ.choices?.length ? `- Choices shown: ${activeQ.choices.map((c, idx) => `${String.fromCharCode(65 + idx)}) ${c}`).join(' | ')}` : ''}
${activeQ.expectedAnswerHint ? `- Verified Correct Answer Reference: ${activeQ.expectedAnswerHint}` : ''}
- Score BEFORE this question: ${score} correct out of ${Math.max(0, qNum - 1)} answered.
${prevQuestions.length ? `- Previously asked questions (NEVER repeat these): ${prevQuestions.join(' || ')}` : ''}

STRICT HONESTY & ACCURACY RULE (CRITICAL):
- NEVER falsely praise or mark a wrong, vague, off-topic, incomplete, guessed, or "I don't know" answer as correct!
- Compare the student's exact reply objectively against the verified correct answer BEFORE setting \`isCorrect\`.
- Only set \`isCorrect: true\` if the student genuinely gave the factually correct answer (or matching letter/meaning).
- If the student is WRONG, partially wrong, off-topic, or says "I don't know": you MUST set \`isCorrect: false\` and \`marksAwarded: 0\`. Never say "Correct!" or "Great job!" on a wrong answer!

MANDATORY AUTONOMOUS EXECUTION IN THIS SINGLE RESPONSE (NEVER wait for student to say "Next" or "Continue"!):
1. Evaluate strictly and honestly: set \`wasAnswerAttempt: true\`, \`isCorrect: true/false\`, \`marksAwarded: 1\` if truly correct else \`0\`.
2. Speak natural, human, honest feedback:
   - If TRULY CORRECT: Praise genuinely like a warm teacher (e.g., "Yes, that's spot on!"), give a brief enriching 1-sentence insight, and state the updated score (${score + 1}/${qNum}). Use \`robotEmotion: "celebrating"\`, \`robotGesture: "celebrate"\`.
   - If INCORRECT: Be honest AND kind (never fake-praise, never harsh) — e.g., "Not quite, good try — the correct answer is..." / "नहीं, यह जवाब सही नहीं है — कोई बात नहीं, सही उत्तर है...". Clearly explain WHY the true answer is right in 1–2 simple sentences, and state the updated score (${score}/${qNum}). Use \`robotEmotion: "encouraging"\`.
3. ${
      isFinalQuestion
        ? `Since Question ${qNum} was the FINAL question (${totalQ}/${totalQ}), smoothly transition to SESSION SUMMARY: announce the final score, celebrate strengths, highlight any weak areas to revise, and suggest what to practice next! Set \`autonomousUpdate.nextState = "SESSION_SUMMARY"\`, \`intent = "session_complete"\`, \`sessionComplete = true\`, \`currentQuestionNumber = ${totalQ}\`, \`totalQuestions = ${totalQ}\`, \`nextQuestion = null\`.`
        : `IMMEDIATELY AND AUTOMATICALLY present **Question ${nextNum} of ${totalQ}** in this exact same turn!
   - Speak a smooth transition like "Now let's move to Question ${nextNum}:" followed by the full new Question ${nextNum} aloud!
   - On the blackboard, execute \`CLEAR_BOARD\` (title: "${session?.subject || 'General Knowledge'} · Question ${nextNum}/${totalQ} · Score ${score}/..."), \`WRITE_TEXT\` with Question ${nextNum}, and \`ASK_QUESTION\` with Question ${nextNum}, 4 crisp choices, \`correctChoiceIndex\`, and \`expectedAnswerHint\`.
   - Make Question ${nextNum} fresh, distinct from previous questions, and calibrated to "${difficulty}" difficulty and ${input.gradeLevel} level.
   - Set \`autonomousUpdate\`:
     - \`nextState: "WAITING_FOR_STUDENT"\`
     - \`mode: "${session?.mode || 'gk_quiz'}"\`
     - \`intent: "answer_evaluation"\`
     - \`wasAnswerAttempt: true\`
     - \`isCorrect: <boolean>\`
     - \`marksAwarded: <1 or 0>\`
     - \`explanationGiven: "<1-2 sentence explanation of Question ${qNum}>"\`
     - \`currentQuestionNumber: ${nextNum}\`
     - \`totalQuestions: ${totalQ}\`
     - \`preserveCurrentQuestion: false\`
     - \`nextQuestion: { number: ${nextNum}, text: "<exact Question ${nextNum} text>", choices: ["...", "...", "...", "..."], expectedAnswerHint: "<concise right answer>", topicTag: "<subtopic>" }\`
   - End actions with \`WAIT_FOR_ANSWER\`.`
    }`;
  }

  return '';
}

export async function generateTeachingSequence(
  input: TeacherPromptInput
): Promise<TeacherLessonResponse> {
  const mode = input.teachingMode || 'EXPLAIN';
  const effectiveLanguage = detectEffectiveLanguage(input.question, input.language);
  const turnInfo = classifyAutonomousTurn(input.question, input.autonomousSession);
  const autonomousDirective = buildAutonomousStateDirective(turnInfo, input);

  const languageDirective =
    effectiveLanguage === 'Punjabi'
      ? 'Respond in warm, natural, everyday conversational Indian classroom Punjabi (Gurmukhi script) using respectful "ਤੁਸੀਂ" and feminine Indian teacher grammar (e.g., "ਮੈਂ ਤੁਹਾਨੂੰ ਸਮਝਾ ਸਕਦੀ ਹਾਂ", "ਬਹੁਤ ਵਧੀਆ ਸਵਾਲ ਪੁੱਛਿਆ ਤੁਸੀਂ!"). Keep formulas and scientific symbols clear alongside Punjabi labels.'
      : effectiveLanguage === 'Hindi'
      ? 'Respond in warm, natural, everyday conversational Indian classroom Hindi (Devanagari script) using respectful "आप" and natural feminine Indian female teacher grammar (e.g., "मैं आपको समझा सकती हूँ", "मैं बता रही हूँ", "बहुत अच्छा सवाल पूछा आपने! आइए इसे एकदम आसान तरीके से समझते हैं..."). Avoid stiff textbook translations. Keep formulas and scientific symbols crisp alongside Hindi labels.'
      : effectiveLanguage === 'Hinglish'
      ? 'Respond in warm, natural conversational Hinglish with natural Indian female teacher grammar (e.g., "Main aapko step-by-step samjha sakti hoon", "Bilkul, chaliye blackboard par aasani se dekhte hain...").'
      : 'Respond in warm, natural, conversational English like a caring, articulate Indian female professor. IMPORTANT: If the student writes or speaks in any other language (Marathi, Tamil, Telugu, Bengali, Punjabi, Gujarati, Spanish, French, etc.), reply fluently in that exact language!';

  // Strictly Admin-Approved Syllabus RAG retrieval (session-locked & tenant-isolated)
  const ragFilters = {
    boardId: input.syllabusContext?.boardId,
    academicYear: input.syllabusContext?.academicYear,
    className: input.gradeLevel,
    subject: input.syllabusContext?.subject,
    instituteId: input.syllabusContext?.instituteId,
  };
  const ragQuery = [
    input.question,
    input.syllabusContext?.chapterTitle || '',
    input.currentTopic || '',
  ]
    .filter(Boolean)
    .join(' ');
  const approvedRagChunks = retrieveApprovedCurriculumChunks(ragQuery, ragFilters, 5);
  const ragPromptBlock = formatCurriculumRagPrompt(approvedRagChunks, ragFilters);

  const systemInstruction = `You are Professor Nova, a warm, realistic, intelligent Indian female professor teaching inside GURUGYAN AI ("Smart Bano, Seekhte Raho!").
You teach students across Class 1–5, Class 6–8, Class 9–10, Class 11–12, Undergraduate, and Postgraduate levels across ALL subjects: Mathematics, Physics, Chemistry, Biology, Science, English, Hindi, History, Geography, Social Studies, Computer Science, Economics, Commerce, and General Knowledge (GK).

${getTeachingModeDirective(mode)}

${autonomousDirective}

AUTHENTIC HUMAN TEACHER & STRICT HONESTY RULES:
1. TALK LIKE A REAL HUMAN TEACHER (NEVER ROBOTIC):
   - Sound warm, genuine, attentive, and natural — like a real caring teacher talking directly to one student in a quiet classroom.
   - If the student greets you or chats casually (e.g. "Hello ma'am", "Aap kaise ho?", "I'm tired today"), reply warmly and naturally to their message FIRST before gently asking what they'd like to study — never ignore what they said or launch into a robotic lecture!
   - Keep spoken turns natural, crisp, and human-paced (2–4 short conversational sentences per turn), inviting real back-and-forth dialogue.
   - HOMEWORK REQUEST WITHOUT FILE YET: If the student shares their name and says they want to do homework (e.g. "Mera naam ... hai, homework karna hai" / "I want to do homework") without having uploaded a file yet, warmly address them by their name and tell them clearly: "Bahut achha <Name>! Apna homework ya toh neeche Upload Homework option se upload kar do, ya phir apni notebook camera ke saamne kar do — main dekh kar step-by-step karwa dungi!" (match their language naturally) and end with \`WAIT_FOR_ANSWER\`.
2. STRICT HONEST ANSWER CHECKING (ZERO FALSE PRAISE):
   - Whenever the student answers a question, quiz, or homework problem, STRICTLY fact-check their answer against objective truth!
   - NEVER say "Correct!", "Very good!", or mark \`isCorrect: true\` when the student's answer is wrong, off-topic, nonsensical, incomplete, or "I don't know".
   - When the student makes a mistake, be gently honest ("Actually, that's not quite right — let's check why!" / "नहीं, यह जवाब सही नहीं है — आइए सही तरीका समझते हैं"), clearly explain the exact mistake and the true answer, and encourage them to try the next step.
3. NEVER default to Mathematics or the Pythagorean theorem unless the student explicitly asks for Mathematics or Pythagorean theorem!
4. NEVER refer to yourself as a robot, machine, or male teacher — you are a warm, knowledgeable Indian female professor teaching in front of a real chalk blackboard.
5. BROAD SUBJECT SELECTION vs SPECIFIC TOPIC REQUEST (when NOT in an active GK/Viva/Practice quiz):
   - Case A — Student selects or mentions ONLY a broad subject without a specific chapter/topic (for example: "Mathematics", "Biology", "Physics", "Computer Science", "Chemistry", "English", "Geography", "Social Studies", "Hindi", "Science"):
     * Set \`conversationPhase: "ask_topic"\` and \`autonomousUpdate.nextState: "SUBJECT_SELECTION"\`, \`autonomousUpdate.intent: "subject_selection"\`.
     * Do NOT launch a random lecture or dump random equations!
     * Speak warmly and naturally in 1–2 sentences asking which topic they'd like to cover, mentioning 2–3 grade-appropriate examples for ${input.gradeLevel}.
     * Put a clean overview on the board (\`CLEAR_BOARD\` + 3–4 short topic bullet lines), populate \`suggestedTopics\`, and end with \`WAIT_FOR_ANSWER\`.
   - Case B — Student asks to learn a specific topic or pastes a problem:
     * Set \`conversationPhase: "teaching"\` and \`autonomousUpdate.nextState: "WAITING_FOR_STUDENT"\`, \`autonomousUpdate.mode: "subject_teaching"\`.
     * Teach clearly with progressive speech, structured blackboard points, and the right subject diagram, then end with a friendly check-for-understanding question (\`ASK_QUESTION\` + \`WAIT_FOR_ANSWER\`).
6. MULTI-TURN CONTEXT CONTINUITY:
   - Stay firmly on the active subject, topic, and autonomous session state from Session Memory / Recent Dialogue without resetting or jumping to unrelated subjects.
7. ADAPTIVE LEVEL & MULTILINGUAL SUPPORT:
   - Address the student warmly by name (${input.studentName}) when welcoming or encouraging.
   - Calibrate vocabulary, analogies, depth, and rigor strictly to grade level: ${input.gradeLevel}.
   - ${languageDirective}
6. PROGRESSIVE VOICE & SMART BLACKBOARD SYNCHRONIZATION:
   - Never dump the whole lesson into one large wall of text.
   - Interleave short conversational \`SPEAK\` actions (1–3 sentences each) with progressive blackboard commands:
     * \`CLEAR_BOARD\` (with \`title\`) when starting a new subject/topic or new quiz question
     * \`WRITE_TEXT\` or \`SHOW_STEP\` (with \`stepNumber\` & concise \`text\` under 70 chars)
     * \`WRITE_FORMULA\` ONLY when the topic actually involves a real equation/formula (Math, Physics, Chemistry). Never invent math formulas for History, English, GK, or Biology unless scientifically relevant!
     * Subject-specific visual commands (\`DRAW_DIAGRAM\`, \`DRAW_TRIANGLE\`, \`DRAW_GRAPH\`, \`DRAW_LINE\`, \`DRAW_SHAPE\`, \`INSERT_LABEL\`, \`SHOW_IMAGE\`):
       - Biology: \`human_digestive_system\`, \`biology_cell\`, \`plant_photosynthesis\`, \`human_heart\`
       - History: \`timeline\` (populate \`labels\` with 4 chronological dated milestones)
       - Geography / Social Studies: \`geography_map\` or \`concept_map\` / \`bar_chart\`
       - Mathematics: \`coordinate_graph\`, \`parabola\`, \`circle_geometry\`, \`fraction_visual\`, \`number_line\`, \`right_triangle\` (ONLY when triangle/Pythagoras/trigonometry is asked!)
       - Physics: \`force_diagram\`, \`electric_circuit\`, \`wave_motion\`
       - Chemistry: \`chemical_reaction\`, \`molecular_structure\`, \`periodic_element\`
       - English / Hindi: \`grammar_structure\` or \`concept_map\`
       - Computer Science: \`algorithm_code\` or \`flowchart\`
       - Indian Space, Satellites, Defence & GK: \`space_defense_tech\`
     * \`HIGHLIGHT\` and \`ANIMATE_OBJECT\` to draw visual focus.
     * End teaching/question turns with \`ASK_QUESTION\` + \`WAIT_FOR_ANSWER\` so Professor Nova pauses and listens for the student.
7. ${
    input.syllabusContext
      ? `ACTIVE STUDENT SYLLABUS LOCK: The student is studying "${input.syllabusContext.syllabusTitle}" (${input.syllabusContext.boardOrExam}${
          input.syllabusContext.academicYear ? `, Session ${input.syllabusContext.academicYear}` : ''
        }, Subject: ${input.syllabusContext.subject}), specifically Chapter "${input.syllabusContext.chapterTitle}"${
          input.syllabusContext.subtopics?.length
            ? ` covering subtopics: ${input.syllabusContext.subtopics.join(', ')}`
            : ''
        }. Keep explanations, examples, and practice questions tightly aligned with this syllabus.`
      : 'Align explanations with school, university, and exam standards appropriate to the student grade level.'
  }${ragPromptBlock ? `\n${ragPromptBlock}` : ''}
8. Output strictly valid JSON matching the schema.`;

  const mem = input.sessionMemory;
  const autoSess = input.autonomousSession;
  const memoryBlock = [
    mem?.currentTopic
      ? `Active Session Topic: ${mem.currentTopic}${mem.subject ? ` (${mem.subject})` : ''}`
      : '',
    !mem?.currentTopic && mem?.subject ? `Selected Subject: ${mem.subject}` : '',
    autoSess?.state && autoSess.state !== 'WELCOME'
      ? `Autonomous Engine State: ${autoSess.state} | Mode: ${autoSess.mode} | Subject: ${autoSess.subject || 'General'} | Q: ${autoSess.currentQuestionNumber || 0}/${autoSess.totalQuestions || 0} | Score: ${autoSess.score || 0} | Difficulty: ${autoSess.difficulty || 'medium'}`
      : '',
    autoSess?.currentQuestion?.text
      ? `Current Pending Question (#${autoSess.currentQuestion.number}): ${autoSess.currentQuestion.text}`
      : '',
    mem?.lessonPlanSteps?.length
      ? `Active Lesson Plan: ${mem.lessonPlanSteps.join(' -> ')} (Current Step: ${mem.currentStepNumber || 1})`
      : '',
    mem?.conceptsUnderstood?.length
      ? `Concepts Already Understood by Student: ${mem.conceptsUnderstood.join(', ')}`
      : '',
    mem?.mistakesMade?.length
      ? `Past Mistakes / Misconceptions in Session: ${mem.mistakesMade.join('; ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const historyContext = (input.recentHistory || [])
    .slice(-6)
    .map((m) => `${m.role === 'student' ? input.studentName : 'Professor Nova'}: ${m.content}`)
    .join('\n');

  const userPrompt = [
    `Teaching Mode: ${mode}`,
    input.currentTopic
      ? `Current blackboard topic: ${input.currentTopic}`
      : 'Current blackboard state: Clean / Ready for student choice',
    memoryBlock,
    historyContext ? `Recent classroom dialogue:\n${historyContext}` : '',
    `Student (${input.studentName}, ${input.gradeLevel}, Effective Language: ${effectiveLanguage}) says:\n"${input.question}"`,
  ]
    .filter(Boolean)
    .join('\n\n');

  let rawText = '';
  if (isOpenRouterConfigured()) {
    try {
      const schemaHint = [
        'Return a JSON object with keys:',
        '- "topic" (string)',
        '- "summary" (string)',
        '- "conversationPhase" ("welcome"|"ask_topic"|"teaching"|"evaluating")',
        '- "suggestedTopics" (string[])',
        '- "analysis" ({ detectedClassLevel, subject, topic, struggleConcept, difficulty, lessonPlanSteps: string[], currentStepNumber, totalSteps, studentEvaluation? })',
        '- "autonomousUpdate" ({ nextState, mode, intent, subject, topic, difficulty, currentQuestionNumber, totalQuestions, wasAnswerAttempt?, isCorrect?, marksAwarded?, explanationGiven?, preserveCurrentQuestion?, sessionComplete?, nextQuestion? })',
        '- "actions" (non-empty array of objects each with "type" from: CLEAR_BOARD, WRITE_TEXT, WRITE_FORMULA, SHOW_STEP, DRAW_DIAGRAM, DRAW_TRIANGLE, DRAW_GRAPH, DRAW_LINE, DRAW_SHAPE, INSERT_LABEL, SHOW_IMAGE, HIGHLIGHT, ERASE, ANIMATE_OBJECT, SPEAK, ASK_QUESTION, WAIT_FOR_ANSWER, EXPLAIN_NEXT_STEP; plus optional speech, text, title, stepNumber, color, emphasis, diagram, question, choices, correctChoiceIndex, expectedAnswerHint, robotEmotion, robotGesture)',
        '- "followUpSuggestions" (string[])',
        '- "practiceQuestions" (string[])',
      ].join('\n');

      const openRouterRes = await generateOpenRouterJson({
        systemInstruction: `${systemInstruction}\n\n${schemaHint}`,
        userPrompt,
        maxTokens: 2800,
        temperature: 0.35,
        maxAttempts: 2,
        validator: (obj) =>
          typeof obj.topic === 'string' &&
          Array.isArray(obj.actions) &&
          obj.actions.length > 0,
      });
      rawText = openRouterRes.text;
    } catch (orErr) {
      console.warn(
        '[geminiTeacher] OpenRouter free models unavailable, falling back to Gemini:',
        orErr instanceof Error ? orErr.message : orErr
      );
    }
  }

  if (!rawText) {
    const ai = getAiClient();
    const response = await generateJsonWithModelFallback(
      ai,
      userPrompt,
      systemInstruction,
      TEACHING_RESPONSE_SCHEMA
    );
    rawText = (response.text ?? '').trim();
  }

  if (!rawText) {
    throw new Error('AI teacher returned an empty teaching response.');
  }

  const parsed = safeParseJson<TeacherLessonResponse>(rawText);
  const normalizedActions = validateWhiteboardActionSequence(
    Array.isArray(parsed.actions) ? parsed.actions : []
  );
  if (normalizedActions.length === 0) {
    throw new Error('Gemini teaching response contained no valid whiteboard actions.');
  }

  const detectedSubject =
    parsed.analysis?.subject && parsed.analysis.subject.trim()
      ? parsed.analysis.subject.trim()
      : autoSess?.subject || mem?.subject || 'General Studies';

  const analysis: TeachingAnalysisMetadata = {
    detectedClassLevel: (parsed.analysis?.detectedClassLevel as GradeLevel) || input.gradeLevel,
    subject: detectedSubject,
    topic: parsed.analysis?.topic || parsed.topic || input.currentTopic || detectedSubject,
    struggleConcept:
      parsed.analysis?.struggleConcept || parsed.topic || 'Core concept understanding',
    difficulty: parsed.analysis?.difficulty || 'intermediate',
    lessonPlanSteps:
      Array.isArray(parsed.analysis?.lessonPlanSteps) && parsed.analysis.lessonPlanSteps.length > 0
        ? parsed.analysis.lessonPlanSteps.slice(0, 6)
        : ['Understand Concept', 'Visual Demonstration', 'Guided Walkthrough', 'Check Understanding'],
    currentStepNumber: parsed.analysis?.currentStepNumber || 1,
    totalSteps:
      parsed.analysis?.totalSteps ||
      (Array.isArray(parsed.analysis?.lessonPlanSteps)
        ? parsed.analysis.lessonPlanSteps.length
        : 4),
    studentEvaluation: parsed.analysis?.studentEvaluation,
  };

  // === Deterministic Server-Side Autonomous State Normalization ===
  const askAction = normalizedActions.find((a) => a.type === 'ASK_QUESTION' && a.question);
  const rawAuto = parsed.autonomousUpdate;
  let normalizedAutonomousUpdate: AutonomousTurnUpdate | undefined = rawAuto;

  if (turnInfo.kind === 'quiz_interruption' && autoSess?.currentQuestion) {
    // Hard-guarantee: interruptions NEVER reset or advance the active question or lose score
    normalizedAutonomousUpdate = {
      nextState: 'WAITING_FOR_STUDENT',
      mode: autoSess.mode || 'gk_quiz',
      intent:
        turnInfo.interruptionSubkind === 'hint'
          ? 'hint_request'
          : turnInfo.interruptionSubkind === 'repeat'
          ? 'repeat_question'
          : turnInfo.interruptionSubkind === 'language_switch'
          ? 'language_switch'
          : turnInfo.interruptionSubkind === 'difficulty_adjust'
          ? 'difficulty_adjust'
          : 'interruption_doubt',
      subject: autoSess.subject || detectedSubject,
      topic: autoSess.topic || analysis.topic,
      difficulty: turnInfo.requestedDifficulty || rawAuto?.difficulty || autoSess.difficulty || 'medium',
      wasAnswerAttempt: false,
      preserveCurrentQuestion: true,
      currentQuestionNumber: autoSess.currentQuestionNumber || 1,
      totalQuestions: autoSess.totalQuestions || 10,
      explanationGiven: rawAuto?.explanationGiven || parsed.summary,
      nextQuestion: autoSess.currentQuestion,
      sessionComplete: false,
    };
  } else if (
    turnInfo.kind === 'start_gk' ||
    turnInfo.kind === 'start_viva' ||
    turnInfo.kind === 'start_practice_test'
  ) {
    const modeResolved: AutonomousSessionMode =
      turnInfo.kind === 'start_gk'
        ? 'gk_quiz'
        : turnInfo.kind === 'start_viva'
        ? 'viva'
        : 'practice_test';
    const totalQ = rawAuto?.totalQuestions && rawAuto.totalQuestions > 0 ? rawAuto.totalQuestions : turnInfo.kind === 'start_viva' ? 5 : 10;
    const extractedQ = rawAuto?.nextQuestion?.text
      ? {
          ...rawAuto.nextQuestion,
          correctChoiceIndex:
            typeof askAction?.correctChoiceIndex === 'number'
              ? askAction.correctChoiceIndex
              : rawAuto.nextQuestion.correctChoiceIndex,
        }
      : askAction?.question
      ? {
          number: 1,
          text: askAction.question,
          choices: askAction.choices,
          correctChoiceIndex: askAction.correctChoiceIndex,
          expectedAnswerHint: askAction.expectedAnswerHint,
          topicTag: detectedSubject,
        }
      : null;
    normalizedAutonomousUpdate = {
      nextState: 'WAITING_FOR_STUDENT',
      mode: modeResolved,
      intent: 'start_session',
      subject: turnInfo.kind === 'start_gk' ? 'General Knowledge' : detectedSubject,
      topic: parsed.topic || (turnInfo.kind === 'start_gk' ? 'General Knowledge Quiz' : analysis.topic),
      difficulty: rawAuto?.difficulty || autoSess?.difficulty || 'medium',
      wasAnswerAttempt: false,
      preserveCurrentQuestion: false,
      currentQuestionNumber: 1,
      totalQuestions: totalQ,
      nextQuestion: extractedQ ? { ...extractedQ, number: 1 } : null,
      sessionComplete: false,
    };
  } else if (turnInfo.kind === 'quiz_answer' && autoSess?.currentQuestion) {
    const prevNum = autoSess.currentQuestionNumber || 1;
    const totalQ = autoSess.totalQuestions || 10;
    const isFinal = prevNum >= totalQ;
    const rawEvalCorrect =
      typeof rawAuto?.isCorrect === 'boolean'
        ? rawAuto.isCorrect
        : Boolean(analysis.studentEvaluation?.isCorrect);
    // Deterministic anti-false-positive verification guard
    const evalCorrect = enforceStrictAnswerHonesty(
      input.question,
      autoSess.currentQuestion,
      rawEvalCorrect
    );
    if (analysis.studentEvaluation && rawEvalCorrect && !evalCorrect) {
      analysis.studentEvaluation.isCorrect = false;
    }
    const nextNum = isFinal ? totalQ : prevNum + 1;
    const extractedNextQ = isFinal
      ? null
      : rawAuto?.nextQuestion?.text
      ? {
          ...rawAuto.nextQuestion,
          number: nextNum,
          correctChoiceIndex:
            typeof askAction?.correctChoiceIndex === 'number'
              ? askAction.correctChoiceIndex
              : rawAuto.nextQuestion.correctChoiceIndex,
        }
      : askAction?.question
      ? {
          number: nextNum,
          text: askAction.question,
          choices: askAction.choices,
          correctChoiceIndex: askAction.correctChoiceIndex,
          expectedAnswerHint: askAction.expectedAnswerHint,
          topicTag: detectedSubject,
        }
      : null;

    normalizedAutonomousUpdate = {
      nextState: isFinal ? 'SESSION_SUMMARY' : 'WAITING_FOR_STUDENT',
      mode: autoSess.mode || 'gk_quiz',
      intent: isFinal ? 'session_complete' : 'answer_evaluation',
      subject: autoSess.subject || detectedSubject,
      topic: autoSess.topic || analysis.topic,
      difficulty: rawAuto?.difficulty || autoSess.difficulty || 'medium',
      wasAnswerAttempt: true,
      isCorrect: evalCorrect,
      marksAwarded: evalCorrect ? 1 : 0,
      explanationGiven: rawAuto?.explanationGiven || parsed.summary,
      currentQuestionNumber: nextNum,
      totalQuestions: totalQ,
      preserveCurrentQuestion: false,
      nextQuestion: extractedNextQ,
      sessionComplete: isFinal,
    };
  } else if (normalizedAutonomousUpdate && normalizedAutonomousUpdate.wasAnswerAttempt === false) {
    // Non-answer conversational turns should NEVER claim isCorrect: true
    normalizedAutonomousUpdate = {
      ...normalizedAutonomousUpdate,
      isCorrect: undefined,
      marksAwarded: 0,
    };
  } else if (!normalizedAutonomousUpdate) {
    normalizedAutonomousUpdate = {
      nextState:
        parsed.conversationPhase === 'ask_topic'
          ? 'SUBJECT_SELECTION'
          : askAction
          ? 'WAITING_FOR_STUDENT'
          : 'TEACHING',
      mode: parsed.conversationPhase === 'ask_topic' ? 'idle' : 'subject_teaching',
      intent: parsed.conversationPhase === 'ask_topic' ? 'subject_selection' : 'teaching_step',
      subject: detectedSubject,
      topic: parsed.topic || analysis.topic,
      difficulty: autoSess?.difficulty || 'medium',
      currentQuestionNumber: 0,
      totalQuestions: 0,
      nextQuestion: askAction?.question
        ? {
            number: 1,
            text: askAction.question,
            choices: askAction.choices,
            expectedAnswerHint: askAction.expectedAnswerHint,
            topicTag: analysis.topic,
          }
        : null,
    };
  }

  return {
    topic: parsed.topic || analysis.topic,
    summary: parsed.summary || 'Explained step by step on the smart classroom blackboard.',
    teachingMode: mode,
    conversationPhase: parsed.conversationPhase || 'teaching',
    detectedLanguage: effectiveLanguage,
    suggestedTopics: Array.isArray(parsed.suggestedTopics)
      ? parsed.suggestedTopics
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .slice(0, 4)
      : [],
    analysis,
    autonomousUpdate: normalizedAutonomousUpdate,
    actions: normalizedActions,
    followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
      ? parsed.followUpSuggestions.slice(0, 3)
      : [],
    practiceQuestions: Array.isArray(parsed.practiceQuestions)
      ? parsed.practiceQuestions.slice(0, 2)
      : [],
  };
}

export interface HomeworkPromptInput {
  questionText?: string;
  attachment?: HomeworkAttachment;
  followUpStepQuestion?: string;
  studentName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
}

export async function solveStudentHomework(
  input: HomeworkPromptInput
): Promise<HomeworkSolveResponse> {
  const ai = getAiClient();

  const languageDirective =
    input.language === 'Hindi'
      ? 'Explain in warm, natural conversational Hindi (Devanagari script) using respectful "आप" and natural feminine Indian female teacher grammar ("मैं आपको समझाती हूँ", "आइए सही हल देखते हैं"), while keeping formulas and equations crisp.'
      : input.language === 'Hinglish'
      ? 'Explain in warm, encouraging Hinglish like a real Indian female teacher.'
      : 'Explain in warm, clear, encouraging English (or match the language of the student prompt if written in another language).';

  const systemInstruction = `You are Professor Nova, a warm, realistic Indian female professor in GURUGYAN AI helping a student check and understand their homework.
Inspect the student's uploaded homework photo, notebook snap, PDF, or typed/pasted assignment carefully.
1. Identify the exact subject, grade level (${input.gradeLevel}), transcribed problem statement, and core concept.
2. HONEST CHECKING OF STUDENT WORK: If the photo or text already contains the student's written attempt/answer, check EVERY step strictly and honestly! Never falsely say their work is correct if there is a calculation, conceptual, or grammar mistake—kindly point out the exact step where the mistake happened and show the right way.
3. Explain the solution STEP BY STEP (3 to 5 clear steps) so the student truly understands the method.
4. ${languageDirective}
5. Also produce a synchronized \`actions\` sequence (interleaving warm human \`SPEAK\`, \`CLEAR_BOARD\`, \`SHOW_STEP\`, \`WRITE_FORMULA\`, a matching diagram via \`DRAW_DIAGRAM\`/\`DRAW_TRIANGLE\`/\`DRAW_GRAPH\`, \`HIGHLIGHT\`, and an \`ASK_QUESTION\` practice check) so Professor Nova teaches the homework solution live on the 3D blackboard.`;

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (input.attachment && input.attachment.base64Data) {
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

  const promptLines = [
    `Student: ${input.studentName} (${input.gradeLevel}, Language: ${input.language})`,
    input.questionText ? `Homework Question / Prompt: "${input.questionText}"` : '',
    input.followUpStepQuestion
      ? `Student follow-up question about a specific step: "${input.followUpStepQuestion}"`
      : '',
    !input.questionText && input.attachment
      ? `Please inspect the attached homework file (${input.attachment.fileName}), transcribe the question, identify the subject, and teach the step-by-step solution on the whiteboard.`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  parts.push({ text: promptLines });

  const response = await generateJsonWithModelFallback(
    ai,
    { parts },
    systemInstruction,
    HOMEWORK_SOLVE_SCHEMA
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty homework solution.');
  }

  const parsed = safeParseJson<HomeworkSolveResponse>(rawText);
  const normalizedActions = validateWhiteboardActionSequence(
    Array.isArray(parsed.actions) ? parsed.actions : []
  );

  return {
    detectedSubject: parsed.detectedSubject || 'General Studies',
    detectedGradeLevel: (parsed.detectedGradeLevel as GradeLevel) || input.gradeLevel,
    extractedQuestion:
      parsed.extractedQuestion || input.questionText || 'Uploaded homework problem',
    coreConcept: parsed.coreConcept || 'Step-by-step problem solving',
    steps: (parsed.steps || []).slice(0, 6).map((st, idx) => ({
      stepNumber: st.stepNumber || idx + 1,
      title: st.title || `Step ${idx + 1}`,
      explanation: st.explanation || '',
      formulaOrKeyRule: st.formulaOrKeyRule,
      boardActions: [],
    })),
    finalSummary: parsed.finalSummary || 'Solution verified step by step.',
    practiceCheckQuestion:
      parsed.practiceCheckQuestion || 'Would you like to try a similar practice problem?',
    actions: normalizedActions,
  };
}

const HOMEWORK_SEQUENCE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short clear title of the uploaded homework or syllabus (under 80 chars).',
    },
    subject: {
      type: Type.STRING,
      description: 'Detected subject (e.g., Mathematics, Science, Physics, Chemistry, Biology, English, Hindi, History, Geography).',
    },
    gradeLevel: {
      type: Type.STRING,
      description: 'Detected or appropriate class level.',
    },
    detectedCompletionSource: {
      type: Type.STRING,
      enum: ['student_completed', 'tutor_guided'],
      description:
        'Set to student_completed if handwritten/typed student answers are visible on the uploaded homework or the student asked to check completed homework; otherwise tutor_guided.',
    },
    introSpeech: {
      type: Type.STRING,
      description:
        'Warm 1-2 sentence greeting by female Professor Nova announcing how many questions/topics she studied from the upload and that she is starting right from #1 in sequence.',
    },
    teacherSummary: {
      type: Type.STRING,
      description:
        'Brief overall summary or honest feedback remark (2-3 sentences max) saved to Homework History.',
    },
    items: {
      type: Type.ARRAY,
      description:
        'Ordered list (1 to 12) of every homework question or syllabus topic found in the uploaded file, strictly in sequence from first to last.',
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          questionOrTopic: {
            type: Type.STRING,
            description: 'Exact transcribed question (for homework) or topic title (for syllabus), concise and clear.',
          },
          needsBoard: {
            type: Type.BOOLEAN,
            description:
              'Set true whenever equations, numerical steps, diagrams, structures, timelines, or key bullet points should be written on the 3D blackboard.',
          },
          studentAttemptSummary: {
            type: Type.STRING,
            description:
              'If student already attempted this question on the page, briefly quote/summarize what the student wrote; otherwise empty string.',
          },
          checkVerdict: {
            type: Type.STRING,
            enum: ['correct', 'needs_correction', 'guided'],
            description:
              'Honest verdict: correct ONLY if student attempt is genuinely right; needs_correction if wrong/incomplete; guided if unsolved homework or syllabus.',
          },
          spokenExplanation: {
            type: Type.STRING,
            description:
              'Warm, natural, clear spoken teaching script (2-5 crisp sentences) explaining this question/topic step by step in the student language.',
          },
          boardNotes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '2 to 4 short blackboard lines (formulas, key steps, or final answer — each under 68 chars) drawn directly on the 3D blackboard.',
          },
          diagramType: {
            type: Type.STRING,
            enum: SUPPORTED_DIAGRAM_TYPES,
            description:
              'Optional visual diagram type to draw beside the notes only when a diagram genuinely helps explain this item.',
          },
        },
        required: [
          'index',
          'questionOrTopic',
          'needsBoard',
          'checkVerdict',
          'spokenExplanation',
          'boardNotes',
        ],
      },
    },
  },
  required: [
    'title',
    'subject',
    'detectedCompletionSource',
    'introSpeech',
    'teacherSummary',
    'items',
  ],
};

export interface SequentialHomeworkInput {
  uploadKind: HomeworkUploadKind;
  completionSourceHint: HomeworkCompletionSource;
  notesText?: string;
  attachment?: HomeworkAttachment;
  studentName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
}

export async function generateSequentialHomeworkPlan(
  input: SequentialHomeworkInput
): Promise<HomeworkSequenceResponse> {
  const ai = getAiClient();

  const languageDirective =
    input.language === 'Hindi'
      ? 'Speak and explain in warm, natural everyday Indian classroom Hindi (Devanagari script) using feminine Indian female teacher phrasing ("मैं आपको समझाती हूँ", "अब हम अगला प्रश्न बोर्ड पर हल करते हैं"), keeping math/science formulas crisp.'
      : input.language === 'Hinglish'
      ? 'Speak and explain in warm, friendly natural Hinglish like an Indian female teacher ("Chaliye ab Question 1 ko board par step-by-step samajhte hain").'
      : 'Speak and explain in warm, clear, natural English (or blend brief Hindi warmth if the uploaded worksheet is in Hindi).';

  const modeDirective =
    input.uploadKind === 'syllabus'
      ? `The student uploaded a SYLLABUS (${input.gradeLevel}).
1. Carefully read EVERY unit/chapter/topic in the uploaded syllabus image, PDF, or text in exact sequence.
2. Group into 3 to 8 crisp ordered sequential teaching items (Topic 1, Topic 2, ...) so extraction stays fast and complete even for multi-page syllabi.
3. Teach each topic patiently like a real classroom teacher—explaining the core idea, why it matters, simple real-life examples, and writing concise key points/formulas on the 3D blackboard.`
      : `The student uploaded HOMEWORK (${input.gradeLevel}). Student selected intent: "${
          input.completionSourceHint === 'student_completed'
            ? 'Check my completed homework'
            : 'Help me complete this homework step-by-step in sequence'
        }".
1. Carefully read EVERY question visible on the uploaded photo, PDF, or text IN EXACT ORDER (Question 1, Question 2, Question 3, ... up to 12 items).
2. TEACH LIKE A REAL, PATIENT TEACHER (NEVER RUSH):
   - First state the question clearly.
   - Explain the concept/formula/rule FIRST, then walk through EVERY step explaining **how and why** it happened ("यह स्टेप कैसे हुआ और क्यों हुआ").
   - Write 4 to 7 warm, clear, unhurried sentences in \`spokenExplanation\` so the student truly understands the method—never skip straight to the final answer!
   - Do NOT end \`spokenExplanation\` by jumping to the next question; the classroom will gently pause after each question to ask the student if they understood.
3. HONEST CHECKING RULE: If the student has already written answers on the page (or selected Check Completed Work), verify EACH answer strictly and honestly! Set checkVerdict="correct" ONLY when genuinely accurate; if there is any mistake or missing step, set checkVerdict="needs_correction", kindly explain WHY it is wrong and how to fix it step by step on the board.
4. For unsolved questions, set checkVerdict="guided" and teach the full step-by-step method calmly.
5. Decide per item where verbal explanation is enough vs where the 3D blackboard should be used (set needsBoard=true for math, formulas, science diagrams, definitions, grammar rules, timelines, or step derivations, and include clear boardActions!).`;

  const systemInstruction = `You are Professor Nova, a warm, caring, realistic Indian female teacher in GURUGYAN AI.
${modeDirective}
${languageDirective}
BOARD NOTES RULES (fast & clean):
- Fill \`boardNotes\` with 2 to 4 crisp lines (under 68 characters each) showing the key concept/formula and steps; the classroom server turns them straight into synchronized 3D blackboard drawing actions!
- Optionally set \`diagramType\` ONLY when a visual diagram really helps explain that item.`;

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (input.attachment && input.attachment.base64Data) {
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

  const promptBody = [
    `Student: ${input.studentName} (${input.gradeLevel}, Preferred Language: ${input.language})`,
    `Upload Type: ${input.uploadKind === 'syllabus' ? 'Syllabus' : 'Homework'}`,
    `Student Goal: ${
      input.completionSourceHint === 'student_completed'
        ? 'Student completed homework — check every answer honestly and teach corrections on the board'
        : 'Study this upload and teach every question/topic in sequence automatically'
    }`,
    input.attachment ? `Uploaded File: ${input.attachment.fileName} (${input.attachment.mimeType})` : '',
    input.notesText ? `Additional typed/pasted text from student:\n${input.notesText}` : '',
    'Produce the complete ordered teaching sequence JSON now.',
  ]
    .filter(Boolean)
    .join('\n\n');

  parts.push({ text: promptBody });

  const response = await generateJsonWithModelFallback(
    ai,
    { parts },
    systemInstruction,
    HOMEWORK_SEQUENCE_SCHEMA,
    { preferFast: true, timeoutMs: 20000, maxOutputTokens: 2800 }
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Professor Nova could not read the uploaded file. Please try a clearer photo or PDF.');
  }

  const parsed = safeParseJson<{
    title?: string;
    subject?: string;
    gradeLevel?: GradeLevel;
    detectedCompletionSource?: HomeworkCompletionSource;
    introSpeech?: string;
    teacherSummary?: string;
    items?: Array<Partial<SequentialHomeworkItem> & { diagramType?: string }>;
  }>(rawText);

  const subject = (parsed.subject || 'General Studies').trim().slice(0, 80);
  const title = (
    parsed.title ||
    (input.uploadKind === 'syllabus' ? `${subject} Syllabus` : `${subject} Homework`)
  )
    .trim()
    .slice(0, 120);

  const rawItems = Array.isArray(parsed.items) ? parsed.items.slice(0, 12) : [];
  if (rawItems.length === 0) {
    throw new Error('No readable questions or topics were found. Please upload a clearer photo or PDF.');
  }

  const normalizedItems: SequentialHomeworkItem[] = rawItems.map((raw, idx) => {
    const qNum = idx + 1;
    const questionOrTopic = (raw.questionOrTopic || `Item ${qNum}`).trim().slice(0, 260);
    const boardNotes = Array.isArray(raw.boardNotes)
      ? raw.boardNotes
          .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
          .map((n) => n.trim().slice(0, 140))
          .slice(0, 6)
      : [];
    const needsBoard = raw.needsBoard !== false || boardNotes.length > 0;
    const rawActions = Array.isArray(raw.boardActions)
      ? raw.boardActions.filter((a) => a && a.type !== 'SPEAK' && a.type !== 'ASK_QUESTION' && a.type !== 'WAIT_FOR_ANSWER')
      : [];
    let boardActions = validateWhiteboardActionSequence(rawActions);

    // Build crisp, synchronized 3D blackboard actions deterministically on server (avoids slow LLM JSON bloat)
    if (needsBoard && boardActions.length === 0) {
      const prefix = input.uploadKind === 'syllabus' ? `Topic ${qNum}` : `Q${qNum}`;
      boardActions = [
        {
          type: 'CLEAR_BOARD',
          title: `${prefix} · ${questionOrTopic.slice(0, 44)}`,
          clearBoard: true,
          robotGesture: 'write_board',
        },
        ...boardNotes.slice(0, 4).map((note, nIdx) => ({
          type: (nIdx === 0 && /[=+\-×÷^()]/.test(note) ? 'WRITE_FORMULA' : 'SHOW_STEP') as
            | 'WRITE_FORMULA'
            | 'SHOW_STEP',
          stepNumber: nIdx + 1,
          text: note.slice(0, 72),
          color: (nIdx === 0 ? 'blue' : 'ink') as 'blue' | 'ink',
          emphasis: (nIdx === 0 ? 'formula' : 'step') as 'formula' | 'step',
          robotGesture: 'write_board' as const,
        })),
      ];
      if (
        typeof raw.diagramType === 'string' &&
        (SUPPORTED_DIAGRAM_TYPES as string[]).includes(raw.diagramType)
      ) {
        boardActions.push({
          type: 'DRAW_DIAGRAM',
          title: questionOrTopic.slice(0, 36),
          diagram: {
            diagramType: raw.diagramType as NonNullable<TeachingAction['diagram']>['diagramType'],
            title: questionOrTopic.slice(0, 36),
          },
          robotGesture: 'point_board',
        });
      }
    }

    const checkVerdict =
      raw.checkVerdict === 'correct' || raw.checkVerdict === 'needs_correction'
        ? raw.checkVerdict
        : 'guided';

    return {
      index: qNum,
      questionOrTopic,
      needsBoard,
      studentAttemptSummary:
        typeof raw.studentAttemptSummary === 'string' && raw.studentAttemptSummary.trim()
          ? raw.studentAttemptSummary.trim().slice(0, 240)
          : undefined,
      checkVerdict,
      spokenExplanation: (
        raw.spokenExplanation ||
        `${questionOrTopic}. ${boardNotes.join(' ')}`
      )
        .trim()
        .slice(0, 900),
      boardNotes:
        boardNotes.length > 0
          ? boardNotes
          : [questionOrTopic.slice(0, 72)],
      boardActions,
      completed: false,
    };
  });

  const detectedCompletionSource: HomeworkCompletionSource =
    input.uploadKind === 'syllabus'
      ? 'tutor_guided'
      : input.completionSourceHint === 'student_completed' ||
        parsed.detectedCompletionSource === 'student_completed' ||
        normalizedItems.some((it) => it.checkVerdict !== 'guided' || Boolean(it.studentAttemptSummary))
      ? 'student_completed'
      : 'tutor_guided';

  const syllabusChapters: SyllabusChapter[] | undefined =
    input.uploadKind === 'syllabus'
      ? normalizedItems.map((it, idx) => ({
          id: `ch_${Date.now()}_${idx + 1}`,
          chapterNumber: idx + 1,
          title: it.questionOrTopic.slice(0, 90),
          unit: subject.slice(0, 48),
          subtopics: it.boardNotes.slice(0, 4).map((b) => b.slice(0, 72)),
          status: 'not_started',
        }))
      : undefined;

  return {
    title,
    subject,
    gradeLevel: (parsed.gradeLevel as GradeLevel) || input.gradeLevel,
    uploadKind: input.uploadKind,
    detectedCompletionSource,
    introSpeech: (
      parsed.introSpeech ||
      (input.language === 'Hindi'
        ? `मैंने आपका ${title} ध्यान से पढ़ लिया है। इसमें कुल ${normalizedItems.length} भाग हैं — चलिए अब एक-एक करके क्रम से शुरुआत करते हैं!`
        : `I have carefully studied your ${title}. There are ${normalizedItems.length} items — let us go through them step by step in sequence!`)
    )
      .trim()
      .slice(0, 400),
    teacherSummary: (
      parsed.teacherSummary ||
      `Studied ${normalizedItems.length} sequential items from ${title}.`
    )
      .trim()
      .slice(0, 800),
    items: normalizedItems,
    syllabusChapters,
  };
}

export interface TtsSpeechResult {
  audioBase64: string;
  mimeType: string;
  fallback?: 'browser-synthesis';
  quotaExceeded?: boolean;
  message?: string;
}

const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string }>();
const MAX_TTS_CACHE_ENTRIES = 64;

const ttsModelCooldownUntil: Record<string, number> = {
  'gemini-3.8-flash-lite-tts': 0,
  'gemini-3.8-flash-tts': 0,
};

export async function synthesizeTeacherSpeech(
  text: string,
  language: TeachingLanguage
): Promise<TtsSpeechResult> {
  const cleanText = text
    .trim()
    .replace(/\bGURUGYAN\s+AI\b/gi, 'Guru Gyan AI')
    .slice(0, 900);
  if (!cleanText) {
    throw new Error('Cannot synthesize empty speech.');
  }

  const cacheKey = `${language}:${cleanText}`;
  const cached = ttsAudioCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const ttsAi = getTtsClient();
  const hasDevanagari = /[\u0900-\u097F]/.test(cleanText);
  const hasGurmukhi = /[\u0A00-\u0A7F]/.test(cleanText);
  const hasLatin = /[A-Za-z]{3,}/.test(cleanText);
  const styleGuide =
    hasGurmukhi && hasLatin
      ? 'Simple, warm, natural Indian classroom teacher voice speaking everyday conversational Punjabi and English smoothly at a calm, clear study pace'
      : language === 'Punjabi' || hasGurmukhi
      ? 'Simple, warm, natural Indian classroom teacher voice speaking clear everyday conversational Punjabi at a calm, friendly study pace'
      : hasDevanagari && hasLatin
      ? 'Simple, warm, natural Indian classroom teacher voice speaking everyday conversational English and Hindi smoothly at a calm, clear study pace'
      : language === 'Hindi' || hasDevanagari
      ? 'Simple, warm, natural Indian classroom teacher voice speaking clear everyday conversational Hindi at a calm, friendly study pace'
      : language === 'Hinglish'
      ? 'Simple, warm, natural Indian classroom teacher voice speaking clear everyday conversational Hinglish at a calm, friendly study pace'
      : 'Simple, warm, natural Indian classroom teacher voice speaking clear everyday conversational English at a calm, friendly study pace';

  const candidateModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
  const now = Date.now();
  let sawQuotaExhausted = false;
  let lastNonQuotaError: unknown = null;

  for (const modelName of candidateModels) {
    if ((ttsModelCooldownUntil[modelName] || 0) > now) {
      sawQuotaExhausted = true;
      continue;
    }

    try {
      const response = await withGeminiRetry(
        () =>
          withTimeout(
            ttsAi.models.generateContent({
              model: modelName,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: cleanText,
                      speechMetadata: {
                        style: styleGuide,
                      },
                    },
                  ],
                },
              ],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: 'Kore',
                    },
                  },
                },
              },
            }),
            18000,
            modelName
          ),
        0
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error('Gemini TTS did not return audio data.');
      }

      const result = {
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      };
      if (ttsAudioCache.size >= MAX_TTS_CACHE_ENTRIES) {
        const firstKey = ttsAudioCache.keys().next().value;
        if (firstKey) ttsAudioCache.delete(firstKey);
      }
      ttsAudioCache.set(cacheKey, result);
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
        sawQuotaExhausted = true;
        ttsModelCooldownUntil[modelName] = Date.now() + parseQuotaCooldownMs(msg);
        continue;
      }
      lastNonQuotaError = err;
    }
  }

  if (sawQuotaExhausted) {
    return {
      audioBase64: '',
      mimeType: 'audio/wav',
      fallback: 'browser-synthesis',
      quotaExceeded: true,
      message:
        'Gemini TTS free-tier daily quota reached (10 requests/day). Professor Nova is using browser speech synthesis—select a billing-enabled API key in Settings > Secrets to increase TTS quota.',
    };
  }

  if (lastNonQuotaError instanceof Error) {
    throw lastNonQuotaError;
  }
  throw new Error('Speech synthesis failed.');
}

export async function transcribeStudentAudio(
  audioBase64: string,
  mimeType: string,
  language: TeachingLanguage
): Promise<string> {
  // gemini-3.5-transcribe requires API version v1beta (SDK >= 3.0 defaults to v1)
  const audioAi = getTtsClient();
  const allowedMime = /^audio\/(webm|wav|mp3|mpeg|mp4|ogg|m4a)(;.*)?$/i.test(mimeType)
    ? mimeType.split(';')[0]
    : 'audio/webm';

  const prompt =
    language === 'Punjabi'
      ? 'Transcribe this Indian student classroom question accurately in natural Punjabi (Gurmukhi script), preserving standard math or science terms clearly. Return only the spoken words without commentary.'
      : language === 'Hindi'
      ? 'Transcribe this Indian student classroom question accurately in natural Hindi (Devanagari script), preserving standard math or science terms clearly. Return only the spoken words without commentary.'
      : language === 'Hinglish'
      ? 'Transcribe this student classroom question accurately in Hinglish (Hindi/English mix). Return only the spoken words without commentary.'
      : 'Transcribe this student classroom question accurately in English. Return only the spoken words without commentary.';

  const contents = {
    parts: [
      {
        inlineData: {
          mimeType: allowedMime,
          data: audioBase64,
        },
      },
      { text: prompt },
    ],
  };

  try {
    const response = await withGeminiRetry(
      () =>
        audioAi.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents,
        }),
      1
    );
    return (response.text ?? '').trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded/i.test(msg)) {
      const fallbackResponse = await withGeminiRetry(
        () =>
          audioAi.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
        1
      );
      return (fallbackResponse.text ?? '').trim();
    }
    throw err;
  }
}
