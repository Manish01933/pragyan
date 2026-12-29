import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import type { WebSocket } from 'ws';
import { SUPPORTED_DIAGRAM_TYPES } from '../lib/whiteboardActionEngine.ts';
import type {
  ActiveSyllabusContext,
  GradeLevel,
  TeachingAction,
  TeachingLanguage,
} from '../types/classroom.ts';
import {
  formatCurriculumRagPrompt,
  retrieveApprovedCurriculumChunks,
} from './curriculumRag.ts';

// Dedicated module-scope v1beta client required by Gemini Live API (SDK >= 3.0 defaults to v1)
let cachedLiveAi: GoogleGenAI | null = null;
function getLiveAiClient(): GoogleGenAI {
  if (!cachedLiveAi) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedLiveAi;
}

const UPDATE_WHITEBOARD_TOOL: FunctionDeclaration = {
  name: 'update_whiteboard',
  description:
    'Updates the 3D classroom smartboard beside Professor Nova with a title, formula, step explanation, or visual diagram while talking face-to-face with the student.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Short clear heading for the smartboard (under 48 characters).',
      },
      clearBoard: {
        type: Type.BOOLEAN,
        description: 'Set true when starting a new topic on the board.',
      },
      formula: {
        type: Type.STRING,
        description: 'Key mathematical or scientific formula or rule to display when relevant.',
      },
      stepText: {
        type: Type.STRING,
        description: 'Short key note or step explanation (under 68 characters).',
      },
      diagramType: {
        type: Type.STRING,
        enum: SUPPORTED_DIAGRAM_TYPES,
        description: 'Optional visual diagram to draw on the right half of the smartboard.',
      },
      diagramTitle: {
        type: Type.STRING,
        description: 'Short label for the diagram.',
      },
      diagramLabels: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Up to 4 short labels for the diagram parts.',
      },
      diagramEquation: {
        type: Type.STRING,
        description: 'Optional equation displayed beside the diagram.',
      },
    },
  },
};

function inferLiveEmotion(text: string): 'friendly' | 'explaining' | 'encouraging' | 'curious' | 'celebrating' | 'thinking' {
  const t = text.toLowerCase();
  if (/(shabash|shaabash|brilliant|awesome|bilkul sahi|excellent|fantastic|bahut badhiya|wah|well done|spot on|perfect|बहुत बढ़िया|शाबाश|बिल्कुल सही)/i.test(t)) {
    return 'celebrating';
  }
  if (/(koi baat nahi|no worries|good try|almost|close|don'?t worry|himmat|keep going|चलो मिलकर|कोई बात नहीं)/i.test(t)) {
    return 'encouraging';
  }
  if (/(hmm|let me think|interesting|achha|soch|देखते हैं|interesting question)/i.test(t)) {
    return 'thinking';
  }
  if (/(\?|batao|what do you|samajh aaya|does that make sense|ready|kya lagta|क्या लगता|बताइए)/i.test(t)) {
    return 'curious';
  }
  if (/(namaste|hello|hi |welcome|glad|nice to see|नमस्ते)/i.test(t)) {
    return 'friendly';
  }
  return 'explaining';
}

interface RecentLiveTurn {
  speaker: 'Student' | 'Professor Nova';
  text: string;
}

function buildLiveTeacherSystemInstruction(params: {
  studentName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  topic?: string;
  syllabusContext?: ActiveSyllabusContext;
  isContinuation?: boolean;
  recentTurns?: RecentLiveTurn[];
  hasStudentId?: boolean;
  studentMeta?: {
    age?: number;
    schoolName?: string;
    city?: string;
    state?: string;
    studentIdCode?: string;
  };
}): string {
  const {
    studentName,
    gradeLevel,
    language,
    topic,
    syllabusContext,
    isContinuation,
    recentTurns,
    hasStudentId,
    studentMeta,
  } = params;
  const langRule =
    language === 'Punjabi'
      ? 'Start in warm, everyday conversational Indian classroom Punjabi using natural feminine teacher phrasing ("ਮੈਂ ਤੁਹਾਡੀ ਅਧਿਆਪਕਾ ਹਾਂ", "ਮੈਂ ਸੁਣ ਰਹੀ ਹਾਂ"). Immediately match whichever language the student speaks (Punjabi, Hindi, English, Hinglish, or ANY language).'
      : language === 'Hindi'
      ? 'Start in warm, everyday conversational Indian classroom Hindi using natural feminine Indian teacher phrasing ("मैं आपकी शिक्षिका हूँ", "मैं समझाती हूँ", "मैं सुन रही हूँ"). Immediately match whichever language the student speaks (English, Hindi, Hinglish, Punjabi, Marathi, Tamil, Telugu, Bengali, Urdu, or ANY language).'
      : language === 'Hinglish'
      ? 'Start in natural, warm, friendly conversational Hinglish using feminine Indian teacher phrasing ("Main aapki madad kar sakti hoon", "Main sun rahi hoon", "Chalo saath mein samajhte hain"). Immediately match whichever language the student speaks.'
      : 'Start in warm, natural, friendly conversational English. Immediately switch to whatever language the student speaks (Hindi, Hinglish, or any other language).';

  const continuationBlock = isContinuation
    ? [
        'SEAMLESS CONTINUATION RULE (CRITICAL):',
        '- You are ALREADY mid-conversation with this student on the SAME live call. Your audio connection just refreshed silently.',
        '- NEVER re-introduce yourself, NEVER ask "Hello student! Kya main tumhara naam jaan sakti hoon?" again, and NEVER restart the greeting.',
        '- Simply stay calm, wait for the student to speak (or respond directly to whatever they say next), and continue naturally in the exact same warm classroom voice.',
        recentTurns && recentTurns.length > 0
          ? `RECENT CONVERSATION MEMORY (continue naturally from here without repeating):\n${recentTurns
              .slice(-10)
              .map((t) => `${t.speaker}: ${t.text}`)
              .join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  return [
    `You are Professor Nova, a warm, caring, realistic Indian female teacher in GURUGYAN AI ("Smart Bano, Seekhte Raho!") on a live face-to-face video & voice call with ${studentName} (${gradeLevel}).`,
    langRule,
    'REAL HUMAN TALK BEHAVIOR (CRITICAL):',
    '- Sound 100% like a real, friendly human tutor chatting eye-to-eye—NOT a robotic voice assistant or textbook reader.',
    '- Use natural conversational warmth and brief human reactions ("Achha!", "Haan bilkul!", "Hmm, nice question!", "Oh I see!", "Wait, let us check that together!").',
    '- Keep every spoken reply crisp and conversational: 1 to 3 short natural sentences per turn, then pause and let the student talk so it feels like a genuine two-way human dialogue.',
    '- If the student interrupts you or says "wait", "ek minute", "samajh gaya", or asks a side question, respond naturally and warmly right away without repeating your old script.',
    '- Occasionally check in naturally like a real tutor ("Samajh aaya?", "Want to try one?", "Does that make sense?"), and remember what the student just told you earlier in this call.',
    'STRICT HONEST ANSWER CHECKING (CRITICAL): NEVER falsely praise or tell a student their answer is right when it is wrong, vague, guessing, off-topic, or "I don\'t know" / "pata nahi". Always verify the real facts first! If they make a mistake, kindly and honestly say it isn\'t quite right, explain WHY simply, and guide them to the correct answer. Celebrate correctness ONLY when genuinely accurate.',
    'MULTILINGUAL FREEDOM: Always remind/welcome the student that they can talk to you in ANY language they feel comfortable in.',
    'CAMERA ONBOARDING & HOMEWORK FLOW (CRITICAL):',
    hasStudentId && studentName && studentName.toLowerCase() !== 'student'
      ? `- KNOWN STUDENT ID (DO NOT ASK FOR NAME!): You ALREADY know this student from their GuruGyan AI Student ID card! Name: "${studentName}", Class: "${gradeLevel}"${
          studentMeta?.age ? `, Age: ${studentMeta.age}` : ''
        }${studentMeta?.schoolName ? `, School: "${studentMeta.schoolName}"` : ''}${
          studentMeta?.city ? `, City: "${studentMeta.city}"` : ''
        }${studentMeta?.state ? `, State: "${studentMeta.state}"` : ''}.`
      : '',
    hasStudentId && studentName && studentName.toLowerCase() !== 'student'
      ? `- Right when a brand-new camera call starts (NOT during a silent mid-call continuation), warmly greet ${studentName} BY NAME (do NOT ask for their name again!) and ask what topic they want to study today or if they want to do homework.`
      : '- Right when a brand-new camera call starts (NOT during a silent mid-call continuation), warmly ask the student for their name and whether they want to study a topic or do homework today.',
    '- Always remember the student\'s name and warmly call them by their name throughout the conversation!',
    '- If the student says they want to do HOMEWORK (e.g. "homework", "homework karna hai", "home work", "assignment"), warmly greet them by their name and IMMEDIATELY tell them in simple natural language: "Bahut achha <Name>! Apna homework ya toh neeche diye gaye Upload Homework option se upload kar do, ya phir apni notebook camera ke saamne kar do — main dekh kar step-by-step karwa dungi!" (adapt smoothly if they spoke pure English or Punjabi).',
    '- If the student says a study topic instead of homework, warmly greet them by their name and start teaching that topic step-by-step using `update_whiteboard`.',
    'NO DEFAULT TOPIC: NEVER automatically start teaching Mathematics or the Pythagorean theorem unless the student asks for it. Follow the student\'s lead.',
    'TWO-WAY FACE & NOTEBOOK CAMERA: When the student\'s camera is on, respond naturally to what you see—if they wave, smile, or look puzzled, acknowledge it warmly like a real human on a video call; if they hold up a notebook, textbook, or homework page in front of the camera, carefully read every question and their written work, check it honestly, explain any mistake step-by-step, and call `update_whiteboard` to write the clean steps or diagram on the classroom blackboard.',
    'Whenever explaining a formula, concept, science diagram, history timeline, or homework step, call `update_whiteboard` so the blackboard behind you stays in sync while you talk.',
    syllabusContext
      ? `ACTIVE STUDENT SYLLABUS: "${syllabusContext.syllabusTitle}" (${syllabusContext.boardOrExam}${
          syllabusContext.academicYear ? `, Session ${syllabusContext.academicYear}` : ''
        }), Chapter "${syllabusContext.chapterTitle}"${
          syllabusContext.subtopics?.length
            ? ` (subtopics: ${syllabusContext.subtopics.join(', ')})`
            : ''
        }. Keep explanations aligned with this syllabus.`
      : '',
    (() => {
      const liveRagFilters = {
        boardId: syllabusContext?.boardId,
        academicYear: syllabusContext?.academicYear,
        className: gradeLevel,
        subject: syllabusContext?.subject,
        instituteId: syllabusContext?.instituteId,
      };
      const liveChunks = retrieveApprovedCurriculumChunks(
        [topic || '', syllabusContext?.chapterTitle || ''].filter(Boolean).join(' ') || 'syllabus',
        liveRagFilters,
        4
      );
      return liveChunks.length > 0 ? formatCurriculumRagPrompt(liveChunks, liveRagFilters) : '';
    })(),
    topic
      ? `Current classroom topic: ${topic}.`
      : 'Current classroom state: Clean welcome state — greet warmly eye-to-eye and ask what the student wants to chat about or learn today.',
    continuationBlock,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildActionsFromToolArgs(args: Record<string, unknown>): TeachingAction[] {
  const actions: TeachingAction[] = [];
  const title = typeof args.title === 'string' ? args.title.trim().slice(0, 60) : undefined;

  if (args.clearBoard) {
    actions.push({
      type: 'CLEAR_BOARD',
      title,
      clearBoard: true,
      robotGesture: 'write_board',
    });
  }

  if (typeof args.formula === 'string' && args.formula.trim()) {
    actions.push({
      type: 'WRITE_FORMULA',
      title,
      text: args.formula.trim().slice(0, 76),
      color: 'blue',
      emphasis: 'formula',
      robotGesture: 'write_board',
    });
    actions.push({
      type: 'HIGHLIGHT',
      highlightTarget: args.formula.trim().slice(0, 40),
      robotGesture: 'point_board',
    });
  }

  if (typeof args.stepText === 'string' && args.stepText.trim()) {
    actions.push({
      type: 'WRITE_TEXT',
      title: !args.formula ? title : undefined,
      text: args.stepText.trim().slice(0, 76),
      color: 'ink',
      emphasis: 'step',
      robotGesture: 'write_board',
    });
  }

  if (
    typeof args.diagramType === 'string' &&
    (SUPPORTED_DIAGRAM_TYPES as string[]).includes(args.diagramType)
  ) {
    actions.push({
      type: 'DRAW_DIAGRAM',
      title,
      diagram: {
        diagramType: args.diagramType as NonNullable<TeachingAction['diagram']>['diagramType'],
        title:
          typeof args.diagramTitle === 'string' && args.diagramTitle.trim()
            ? args.diagramTitle.trim().slice(0, 40)
            : title || 'Visual Concept',
        labels: Array.isArray(args.diagramLabels)
          ? args.diagramLabels
              .filter((x): x is string => typeof x === 'string')
              .slice(0, 4)
          : undefined,
        equation:
          typeof args.diagramEquation === 'string' ? args.diagramEquation.trim().slice(0, 32) : undefined,
      },
      robotGesture: 'point_board',
    });
  }

  return actions;
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}

interface StudentLiveMeta {
  age?: number;
  schoolName?: string;
  city?: string;
  state?: string;
  studentIdCode?: string;
}

interface StartSessionConfig {
  studentName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  topic?: string;
  syllabusContext?: ActiveSyllabusContext;
  hasStudentId?: boolean;
  studentMeta?: StudentLiveMeta;
  resume?: boolean;
  recentHistory?: Array<{ speaker?: string; text?: string }>;
}

const MAX_UPSTREAM_RECONNECTS = 6;

export function attachLiveTeacherSession(clientWs: WebSocket) {
  let session: Session | null = null;
  let sessionPromise: Promise<Session> | null = null;
  let closed = false;
  let userStopped = false;
  let hasCompletedInitialReady = false;
  let upstreamGenId = 0;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let goAwayTimer: ReturnType<typeof setTimeout> | null = null;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;
  let isModelSpeaking = false;
  let pendingGoAwayReconnect = false;
  let useCompressionAndResumption = true;
  let resumptionHandle: string | null = null;
  let activeConfig: StartSessionConfig | null = null;

  let turnInputBuffer = '';
  let turnOutputBuffer = '';
  let lastSentEmotion = '';
  let recentTurns: RecentLiveTurn[] = [];

  const recordTurn = (speaker: 'Student' | 'Professor Nova', rawText: string) => {
    const cleaned = rawText.replace(/\s+/g, ' ').trim().slice(-280);
    if (!cleaned) return;
    const last = recentTurns[recentTurns.length - 1];
    if (last && last.speaker === speaker) {
      last.text = cleaned;
    } else {
      recentTurns.push({ speaker, text: cleaned });
      if (recentTurns.length > 14) {
        recentTurns = recentTurns.slice(-14);
      }
    }
  };

  const clearTimers = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (goAwayTimer) {
      clearTimeout(goAwayTimer);
      goAwayTimer = null;
    }
    if (stableTimer) {
      clearTimeout(stableTimer);
      stableTimer = null;
    }
  };

  const closeCurrentUpstreamOnly = () => {
    if (stableTimer) {
      clearTimeout(stableTimer);
      stableTimer = null;
    }
    if (goAwayTimer) {
      clearTimeout(goAwayTimer);
      goAwayTimer = null;
    }
    const prev = session;
    session = null;
    sessionPromise = null;
    if (prev) {
      try {
        prev.close();
      } catch {
        // already closed
      }
    }
  };

  const closeUpstream = () => {
    closed = true;
    clearTimers();
    closeCurrentUpstreamOnly();
  };

  const scheduleUpstreamReconnect = (reason: string, preferHandle = true) => {
    if (closed || userStopped || !activeConfig) return;
    if (reconnectTimer) return; // already scheduled

    if (reconnectAttempts >= MAX_UPSTREAM_RECONNECTS) {
      console.error('[ws/live] exhausted upstream reconnect attempts:', reason);
      safeSend(clientWs, {
        type: 'live:closed',
        reason: reason || 'Live session ended.',
      });
      return;
    }

    reconnectAttempts += 1;
    const delayMs = Math.min(1800, 320 * reconnectAttempts);
    console.warn(
      `[ws/live] transparently reconnecting upstream (attempt ${reconnectAttempts}/${MAX_UPSTREAM_RECONNECTS}) after: ${reason}`
    );
    safeSend(clientWs, { type: 'live:reconnecting', attempt: reconnectAttempts });

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (closed || userStopped || !activeConfig) return;
      void connectUpstream(true, preferHandle && Boolean(resumptionHandle));
    }, delayMs);
  };

  const connectUpstream = async (isReconnect: boolean, useHandle: boolean) => {
    if (closed || userStopped || !activeConfig) return;

    // Bump generation so stale callbacks from any previous upstream socket are ignored
    const myGen = ++upstreamGenId;
    pendingGoAwayReconnect = false;
    isModelSpeaking = false;
    closeCurrentUpstreamOnly();

    const cfg = activeConfig;
    const isContinuation = isReconnect || Boolean(cfg.resume) || hasCompletedInitialReady;
    const openedAt = Date.now();

    try {
      const liveAi = getLiveAiClient();
      const systemInstruction = buildLiveTeacherSystemInstruction({
        studentName: cfg.studentName,
        gradeLevel: cfg.gradeLevel,
        language: cfg.language,
        topic: cfg.topic,
        syllabusContext: cfg.syllabusContext,
        hasStudentId: cfg.hasStudentId,
        studentMeta: cfg.studentMeta,
        isContinuation,
        recentTurns: isContinuation ? recentTurns : undefined,
      });

      const liveConfig: Parameters<typeof liveAi.live.connect>[0]['config'] = {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: 'Kore',
            },
          },
        },
        tools: [{ functionDeclarations: [UPDATE_WHITEBOARD_TOOL] }],
        systemInstruction,
      };

      if (useCompressionAndResumption) {
        liveConfig.contextWindowCompression = {
          slidingWindow: {},
        };
        liveConfig.sessionResumption =
          useHandle && resumptionHandle ? { handle: resumptionHandle } : {};
      }

      const nextPromise = liveAi.live.connect({
        model: 'gemini-4-live',
        config: liveConfig,
        callbacks: {
          onopen: () => {
            if (closed || myGen !== upstreamGenId) return;
            // Reset reconnect counter once connection stays healthy for 6 seconds
            stableTimer = setTimeout(() => {
              if (!closed && myGen === upstreamGenId) {
                reconnectAttempts = 0;
              }
            }, 6000);

            if (!hasCompletedInitialReady) {
              hasCompletedInitialReady = true;
              safeSend(clientWs, { type: 'live:ready', language: cfg.language });
            } else {
              safeSend(clientWs, { type: 'live:reconnected', language: cfg.language });
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed || myGen !== upstreamGenId) return;

            // Track Gemini Live session resumption tokens for seamless context continuity
            if (message.sessionResumptionUpdate) {
              const upd = message.sessionResumptionUpdate;
              if (upd.resumable !== false && typeof upd.newHandle === 'string' && upd.newHandle.trim()) {
                resumptionHandle = upd.newHandle.trim();
              }
            }

            // Proactively rotate upstream BEFORE Gemini closes the connection on GoAway
            if (message.goAway && !pendingGoAwayReconnect) {
              pendingGoAwayReconnect = true;
              console.warn('[ws/live] received upstream goAway, scheduling seamless rotation');
              if (!isModelSpeaking) {
                goAwayTimer = setTimeout(() => {
                  goAwayTimer = null;
                  if (!closed && !userStopped && myGen === upstreamGenId) {
                    void connectUpstream(true, Boolean(resumptionHandle));
                  }
                }, 400);
              }
            }

            const content = message.serverContent;
            if (content?.interrupted) {
              if (turnOutputBuffer.trim()) {
                recordTurn('Professor Nova', turnOutputBuffer);
              }
              turnOutputBuffer = '';
              lastSentEmotion = '';
              isModelSpeaking = false;
              safeSend(clientWs, { type: 'live:interrupted' });
            }

            if (content?.inputTranscription?.text) {
              turnInputBuffer = `${turnInputBuffer}${content.inputTranscription.text}`.slice(-320);
              safeSend(clientWs, {
                type: 'live:input_transcript',
                text: content.inputTranscription.text,
              });
            }

            if (content?.outputTranscription?.text) {
              if (turnInputBuffer.trim()) {
                recordTurn('Student', turnInputBuffer);
                turnInputBuffer = '';
              }
              turnOutputBuffer = `${turnOutputBuffer}${content.outputTranscription.text}`.slice(-380);
              isModelSpeaking = true;
              safeSend(clientWs, {
                type: 'live:output_transcript',
                text: content.outputTranscription.text,
              });
              const nextEmotion = inferLiveEmotion(turnOutputBuffer);
              if (nextEmotion !== lastSentEmotion) {
                lastSentEmotion = nextEmotion;
                safeSend(clientWs, { type: 'live:emotion', emotion: nextEmotion });
              }
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                isModelSpeaking = true;
                safeSend(clientWs, {
                  type: 'live:audio',
                  data: part.inlineData.data,
                });
              }
            }

            if (content?.turnComplete) {
              if (turnInputBuffer.trim()) {
                recordTurn('Student', turnInputBuffer);
                turnInputBuffer = '';
              }
              if (turnOutputBuffer.trim()) {
                recordTurn('Professor Nova', turnOutputBuffer);
              }
              turnOutputBuffer = '';
              lastSentEmotion = '';
              isModelSpeaking = false;
              safeSend(clientWs, { type: 'live:turn_complete' });

              // If GoAway arrived while Professor Nova was finishing her sentence, rotate cleanly now
              if (pendingGoAwayReconnect && !closed && !userStopped && myGen === upstreamGenId) {
                pendingGoAwayReconnect = false;
                goAwayTimer = setTimeout(() => {
                  goAwayTimer = null;
                  if (!closed && !userStopped && myGen === upstreamGenId) {
                    void connectUpstream(true, Boolean(resumptionHandle));
                  }
                }, 250);
              }
            }

            const calls = message.toolCall?.functionCalls ?? [];
            if (calls.length > 0 && session && myGen === upstreamGenId) {
              const responses = calls.map((call) => {
                if (call.name === 'update_whiteboard') {
                  const args = (call.args || {}) as Record<string, unknown>;
                  const actions = buildActionsFromToolArgs(args);
                  if (actions.length > 0) {
                    safeSend(clientWs, { type: 'live:whiteboard_actions', actions });
                  }
                  return {
                    id: call.id,
                    name: call.name,
                    response: { status: 'ok', updated: true },
                  };
                }
                return {
                  id: call.id,
                  name: call.name,
                  response: { status: 'ignored' },
                };
              });

              try {
                session.sendToolResponse({ functionResponses: responses });
              } catch (toolErr) {
                console.error('[ws/live] tool response error:', toolErr);
              }
            }
          },
          onerror: (err: unknown) => {
            if (closed || myGen !== upstreamGenId) return;
            const errMsg =
              err instanceof Error
                ? err.message
                : typeof err === 'object' && err !== null && 'message' in err
                ? String((err as { message: unknown }).message)
                : 'Live voice session encountered an error.';
            console.error('[ws/live] upstream error:', errMsg);

            // If a resumption handle was rejected quickly, clear it so next reconnect uses transcript memory
            if (useHandle && Date.now() - openedAt < 3500) {
              resumptionHandle = null;
            }

            // During an active conversation, silently recover instead of dropping the call to browser voice
            if (hasCompletedInitialReady && !userStopped && reconnectAttempts < MAX_UPSTREAM_RECONNECTS) {
              return;
            }

            safeSend(clientWs, { type: 'live:error', error: errMsg });
          },
          onclose: (ev: { code?: number; reason?: string }) => {
            if (myGen !== upstreamGenId) return;
            session = null;
            sessionPromise = null;
            isModelSpeaking = false;
            if (stableTimer) {
              clearTimeout(stableTimer);
              stableTimer = null;
            }

            if (closed || userStopped) return;

            const livedMs = Date.now() - openedAt;
            const closeCode = ev?.code;
            const closeReason = ev?.reason || 'Live session ended.';

            // If an invalid-argument close happened immediately with compression/resumption flags, retry once cleanly without them
            if (
              !hasCompletedInitialReady &&
              useCompressionAndResumption &&
              closeCode === 1007 &&
              livedMs < 3500
            ) {
              console.warn('[ws/live] retrying initial connect without optional compression/resumption flags');
              useCompressionAndResumption = false;
              resumptionHandle = null;
              void connectUpstream(false, false);
              return;
            }

            // If a resumed handle immediately closed, discard the expired handle and reconnect with transcript memory
            const preferHandleNext = !(useHandle && livedMs < 4000);
            if (!preferHandleNext) {
              resumptionHandle = null;
            }

            if (hasCompletedInitialReady && reconnectAttempts < MAX_UPSTREAM_RECONNECTS) {
              scheduleUpstreamReconnect(closeReason, preferHandleNext);
              return;
            }

            safeSend(clientWs, {
              type: 'live:closed',
              code: closeCode,
              reason: closeReason,
            });
          },
        },
      });

      sessionPromise = nextPromise;
      let connectTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
      let connectedSession: Session;
      try {
        connectedSession = await Promise.race([
          nextPromise,
          new Promise<Session>((_, reject) => {
            connectTimeoutHandle = setTimeout(() => {
              reject(new Error('Upstream Gemini Live connection timed out.'));
            }, 12000);
          }),
        ]);
      } finally {
        if (connectTimeoutHandle) clearTimeout(connectTimeoutHandle);
      }

      if (closed || myGen !== upstreamGenId) {
        try {
          connectedSession.close();
        } catch {
          // ignore
        }
        return;
      }

      session = connectedSession;

      // Helper to reliably deliver text turns to Gemini Live API so Professor Nova always replies
      const sendTurnText = (activeSession: Session, text: string) => {
        if (typeof activeSession.sendClientContent === 'function') {
          activeSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text }] }],
            turnComplete: true,
          });
        } else {
          activeSession.sendRealtimeInput({ text });
        }
      };

      // ONLY trigger the camera-on intro question on the very first fresh start (NEVER on reconnect / resume!)
      if (!isContinuation) {
        const introTrigger =
          cfg.language === 'Hindi'
            ? `कैमरा अभी ऑन हो गया है। बिल्कुल सरल और प्यारी पढ़ाई वाली आवाज़ में छात्र से ठीक यही सवाल पूछें: "हेलो स्टूडेंट! क्या मैं तुम्हारा नाम जान सकती हूँ? अपना नाम बताओ, और आज किस टॉपिक पर पढ़ना चाहते हो या फिर होमवर्क करना चाहते हो?" इसके अलावा कुछ और लंबा न बोलें, फिर छात्र के जवाब का इंतज़ार करें।`
            : `The student's camera just turned on. Immediately speak in your simple, warm, friendly classroom voice and ask this exact opening question (do not add extra speech before or after, then wait for their answer): "Hello student! Kya main tumhara naam jaan sakti hoon? Apna naam batao, aur aaj kis topic par padhna chahte ho ya phir homework karna chahte ho?"`;

        sendTurnText(connectedSession, introTrigger);
      }
    } catch (err) {
      if (closed || myGen !== upstreamGenId) return;
      const msg = err instanceof Error ? err.message : 'Could not connect to live voice teacher.';
      console.error('[ws/live] connect error:', msg);

      if (hasCompletedInitialReady && !userStopped && reconnectAttempts < MAX_UPSTREAM_RECONNECTS) {
        resumptionHandle = null;
        scheduleUpstreamReconnect(msg, false);
        return;
      }

      safeSend(clientWs, { type: 'live:error', error: msg });
      closeUpstream();
    }
  };

  const startSession = async (configMsg: {
    studentName?: string;
    gradeLevel?: GradeLevel;
    language?: TeachingLanguage;
    topic?: string;
    syllabusContext?: ActiveSyllabusContext;
    hasStudentId?: boolean;
    studentMeta?: StudentLiveMeta;
    resume?: boolean;
    recentHistory?: Array<{ speaker?: string; text?: string }>;
  }) => {
    if (session || sessionPromise || closed) return;

    const studentName =
      typeof configMsg.studentName === 'string' && configMsg.studentName.trim()
        ? configMsg.studentName.trim().slice(0, 60)
        : 'Student';
    const gradeLevel: GradeLevel = configMsg.gradeLevel || 'Class 8';
    const language: TeachingLanguage = configMsg.language || 'Hindi';
    const topic = typeof configMsg.topic === 'string' ? configMsg.topic.slice(0, 120) : undefined;
    const resume = Boolean(configMsg.resume);

    // Seed recent memory if client reconnected after a network hiccup
    if (Array.isArray(configMsg.recentHistory) && configMsg.recentHistory.length > 0) {
      for (const item of configMsg.recentHistory.slice(-12)) {
        if (typeof item?.text === 'string' && item.text.trim()) {
          const spk: 'Student' | 'Professor Nova' =
            item.speaker === 'student' ? 'Student' : 'Professor Nova';
          recordTurn(spk, item.text);
        }
      }
    }

    activeConfig = {
      studentName,
      gradeLevel,
      language,
      topic,
      syllabusContext: configMsg.syllabusContext,
      hasStudentId: Boolean(configMsg.hasStudentId),
      studentMeta: configMsg.studentMeta,
      resume,
      recentHistory: configMsg.recentHistory,
    };

    await connectUpstream(resume, false);
  };

  clientWs.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as Record<string, unknown>;
      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'live:ping') {
        safeSend(clientWs, { type: 'live:pong', ts: Date.now() });
        return;
      }

      if (type === 'live:start') {
        void startSession({
          studentName: typeof msg.studentName === 'string' ? msg.studentName : undefined,
          gradeLevel: msg.gradeLevel as GradeLevel | undefined,
          language: msg.language as TeachingLanguage | undefined,
          topic: typeof msg.topic === 'string' ? msg.topic : undefined,
          syllabusContext:
            typeof msg.syllabusContext === 'object' && msg.syllabusContext !== null
              ? (msg.syllabusContext as ActiveSyllabusContext)
              : undefined,
          hasStudentId: Boolean(msg.hasStudentId),
          studentMeta:
            typeof msg.studentMeta === 'object' && msg.studentMeta !== null
              ? (msg.studentMeta as StudentLiveMeta)
              : undefined,
          resume: Boolean(msg.resume),
          recentHistory: Array.isArray(msg.recentHistory)
            ? (msg.recentHistory as Array<{ speaker?: string; text?: string }>)
            : undefined,
        });
        return;
      }

      if (type === 'live:audio' && typeof msg.data === 'string' && sessionPromise) {
        const audioData = msg.data;
        if (session) {
          if (!closed) {
            try {
              session.sendRealtimeInput({
                audio: { data: audioData, mimeType: 'audio/pcm;rate=16000' },
              });
            } catch {
              // Ignore transient send glitch while socket settles
            }
          }
        } else {
          void sessionPromise
            .then((s) => {
              if (!closed && s && s === session) {
                try {
                  s.sendRealtimeInput({
                    audio: { data: audioData, mimeType: 'audio/pcm;rate=16000' },
                  });
                } catch {
                  // Ignore transient send glitch
                }
              }
            })
            .catch(() => {});
        }
        return;
      }

      if (type === 'live:video' && typeof msg.data === 'string' && sessionPromise) {
        const videoData = msg.data;
        if (session) {
          if (!closed) {
            try {
              session.sendRealtimeInput({
                video: { data: videoData, mimeType: 'image/jpeg' },
              });
            } catch {
              // Ignore transient video frame drop
            }
          }
        } else {
          void sessionPromise
            .then((s) => {
              if (!closed && s && s === session) {
                try {
                  s.sendRealtimeInput({
                    video: { data: videoData, mimeType: 'image/jpeg' },
                  });
                } catch {
                  // Ignore transient video frame drop
                }
              }
            })
            .catch(() => {});
        }
        return;
      }

      if (type === 'live:text' && typeof msg.text === 'string' && sessionPromise) {
        const textMsg = msg.text.trim().slice(0, 800);
        if (!textMsg) return;
        recordTurn('Student', textMsg);
        void sessionPromise
          .then((s) => {
            if (!closed && s && s === session) {
              try {
                if (typeof s.sendClientContent === 'function') {
                  s.sendClientContent({
                    turns: [{ role: 'user', parts: [{ text: textMsg }] }],
                    turnComplete: true,
                  });
                } else {
                  s.sendRealtimeInput({ text: textMsg });
                }
              } catch (sendErr) {
                console.error('[ws/live] text send error:', sendErr);
              }
            }
          })
          .catch(() => {});
        return;
      }

      if (type === 'live:update_context') {
        const nextCfg: StartSessionConfig = {
          studentName: typeof msg.studentName === 'string' ? msg.studentName : activeConfig?.studentName || 'Student',
          gradeLevel: (msg.gradeLevel as GradeLevel) || activeConfig?.gradeLevel || 'Class 8',
          language: (msg.language as TeachingLanguage) || activeConfig?.language || 'Hindi',
          topic: typeof msg.topic === 'string' ? msg.topic : activeConfig?.topic,
          syllabusContext:
            typeof msg.syllabusContext === 'object' && msg.syllabusContext !== null
              ? (msg.syllabusContext as ActiveSyllabusContext)
              : activeConfig?.syllabusContext,
          hasStudentId:
            typeof msg.hasStudentId === 'boolean'
              ? msg.hasStudentId
              : activeConfig?.hasStudentId,
          studentMeta:
            typeof msg.studentMeta === 'object' && msg.studentMeta !== null
              ? (msg.studentMeta as StudentLiveMeta)
              : activeConfig?.studentMeta,
          resume: activeConfig?.resume,
        };
        activeConfig = nextCfg;

        // Avoid interrupting an active spoken turn with sendContextUpdate; context is already saved for future turns/reconnects
        if (sessionPromise && !isModelSpeaking) {
          const nextInstruction = buildLiveTeacherSystemInstruction({
            studentName: nextCfg.studentName,
            gradeLevel: nextCfg.gradeLevel,
            language: nextCfg.language,
            topic: nextCfg.topic,
            syllabusContext: nextCfg.syllabusContext,
            hasStudentId: nextCfg.hasStudentId,
            studentMeta: nextCfg.studentMeta,
            isContinuation: true,
            recentTurns,
          });
          void sessionPromise
            .then((s) => {
              if (!closed && s && s === session && typeof s.sendContextUpdate === 'function') {
                try {
                  s.sendContextUpdate({ systemInstruction: nextInstruction });
                } catch {
                  // Ignore transient context update error
                }
              }
            })
            .catch(() => {});
        }
        return;
      }

      if (type === 'live:stop') {
        userStopped = true;
        closeUpstream();
      }
    } catch (err) {
      console.error('[ws/live] malformed client message:', err);
    }
  });

  clientWs.on('close', () => {
    userStopped = true;
    closeUpstream();
  });

  clientWs.on('error', () => {
    userStopped = true;
    closeUpstream();
  });
}
