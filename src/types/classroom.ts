export type GradeLevel =
  | 'Class 1'
  | 'Class 2'
  | 'Class 3'
  | 'Class 4'
  | 'Class 5'
  | 'Class 6'
  | 'Class 7'
  | 'Class 8'
  | 'Class 9'
  | 'Class 10'
  | 'Class 11'
  | 'Class 12'
  | 'Undergraduate'
  | 'Postgraduate'
  | 'Competitive Exams';

export const GRADE_LEVELS: GradeLevel[] = [
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Undergraduate',
  'Postgraduate',
  'Competitive Exams',
];

export type TeachingLanguage = 'English' | 'Hindi' | 'Hinglish' | 'Punjabi';

export const TEACHING_LANGUAGES: TeachingLanguage[] = ['English', 'Hindi', 'Hinglish', 'Punjabi'];

export type TeachingMode = 'EXPLAIN' | 'HOMEWORK' | 'DOUBT' | 'PRACTICE' | 'REVISION';

export const TEACHING_MODES: TeachingMode[] = [
  'EXPLAIN',
  'HOMEWORK',
  'DOUBT',
  'PRACTICE',
  'REVISION',
];

export type AcademicSubject =
  | 'Mathematics'
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'Science'
  | 'English'
  | 'Hindi'
  | 'History'
  | 'Geography'
  | 'Social Studies'
  | 'Computer Science'
  | 'Economics'
  | 'Commerce'
  | 'General Studies'
  | 'Other Subjects';

export const ACADEMIC_SUBJECTS: AcademicSubject[] = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Science',
  'English',
  'Hindi',
  'History',
  'Geography',
  'Social Studies',
  'Computer Science',
  'Economics',
  'Commerce',
  'General Studies',
  'Other Subjects',
];

export interface SubjectChoicePreset {
  id: AcademicSubject;
  label: string;
  hindiLabel: string;
  accent: string;
  starterTopics: string[];
  hindiStarterTopics: string[];
}

export const CLASSROOM_SUBJECT_CHOICES: SubjectChoicePreset[] = [
  {
    id: 'Mathematics',
    label: 'Mathematics',
    hindiLabel: 'गणित (Mathematics)',
    accent: 'sky',
    starterTopics: ['Linear Equations', 'Quadratic Equations', 'Fractions & Ratios', 'Trigonometry Basics'],
    hindiStarterTopics: ['रैखिक समीकरण (Linear Equations)', 'भिन्न और अनुपात', 'त्रिकोणमिति के मूल सिद्धांत', 'बीजगणित (Algebra)'],
  },
  {
    id: 'Physics',
    label: 'Physics',
    hindiLabel: 'भौतिकी (Physics)',
    accent: 'indigo',
    starterTopics: ["Newton's Laws of Motion", 'Electric Circuits & Ohm Law', 'Light & Reflection', 'Gravitation & Orbits'],
    hindiStarterTopics: ['न्यूटन के गति के नियम', 'विद्युत परिपथ और ओम का नियम', 'प्रकाश का परावर्तन', 'गुरुत्वाकर्षण'],
  },
  {
    id: 'Chemistry',
    label: 'Chemistry',
    hindiLabel: 'रसायन विज्ञान (Chemistry)',
    accent: 'amber',
    starterTopics: ['Balancing Chemical Equations', 'Periodic Table Trends', 'Acids, Bases & Salts', 'Atomic Structure'],
    hindiStarterTopics: ['रासायनिक समीकरण संतुलित करना', 'आवर्त सारणी (Periodic Table)', 'अम्ल, क्षार और लवण', 'परमाणु संरचना'],
  },
  {
    id: 'Biology',
    label: 'Biology',
    hindiLabel: 'जीव विज्ञान (Biology)',
    accent: 'emerald',
    starterTopics: ['Human Digestive System', 'Cell Structure & Organelles', 'Photosynthesis in Plants', 'Human Heart & Circulation'],
    hindiStarterTopics: ['मानव पाचन तंत्र', 'कोशिका की संरचना', 'प्रकाश संश्लेषण', 'मानव हृदय और रक्त परिसंचरण'],
  },
  {
    id: 'Science',
    label: 'Science',
    hindiLabel: 'विज्ञान (Science)',
    accent: 'teal',
    starterTopics: ['Solar System & Planets', 'Water Cycle & Weather', 'States of Matter', 'Renewable Energy'],
    hindiStarterTopics: ['सौर मंडल और ग्रह', 'जल चक्र और मौसम', 'पदार्थ की अवस्थाएँ', 'नवीकरणीय ऊर्जा'],
  },
  {
    id: 'English',
    label: 'English',
    hindiLabel: 'अंग्रेज़ी (English)',
    accent: 'rose',
    starterTopics: ['Tenses & Sentence Structure', 'Active & Passive Voice', 'Essay & Letter Writing', 'Reading Comprehension'],
    hindiStarterTopics: ['Tenses और वाक्य संरचना', 'Active & Passive Voice', 'निबंध और पत्र लेखन', 'English Vocabulary'],
  },
  {
    id: 'Hindi',
    label: 'Hindi',
    hindiLabel: 'हिंदी (Hindi)',
    accent: 'orange',
    starterTopics: ['समास और संधि (Samas & Sandhi)', 'अलंकार और रस', 'हिंदी व्याकरण के मूल नियम', 'पत्र और निबंध लेखन'],
    hindiStarterTopics: ['समास और संधि', 'अलंकार और छंद', 'संज्ञा, सर्वनाम और विशेषण', 'निबंध लेखन'],
  },
  {
    id: 'History',
    label: 'History',
    hindiLabel: 'इतिहास (History)',
    accent: 'amber',
    starterTopics: ['Indus Valley Civilization', 'Indian Freedom Struggle (1857–1947)', 'The French Revolution', 'Maurya & Gupta Empire'],
    hindiStarterTopics: ['सिंधु घाटी सभ्यता', 'भारतीय स्वतंत्रता संग्राम (1857-1947)', 'फ्रांसीसी क्रांति', 'मौर्य और गुप्त साम्राज्य'],
  },
  {
    id: 'Geography',
    label: 'Geography',
    hindiLabel: 'भूगोल (Geography)',
    accent: 'emerald',
    starterTopics: ['Indian Monsoon & Climate', 'Major Rivers of India', 'Continents, Latitudes & Longitudes', 'Volcanoes & Earthquakes'],
    hindiStarterTopics: ['भारतीय मानसून और जलवायु', 'भारत की प्रमुख नदियाँ', 'अक्षांश और देशांतर', 'ज्वालामुखी और भूकंप'],
  },
  {
    id: 'Social Studies',
    label: 'Social Studies',
    hindiLabel: 'सामाजिक विज्ञान',
    accent: 'violet',
    starterTopics: ['Indian Constitution & Rights', 'How Parliament Works', 'Democracy & Governance', 'Basics of Economics'],
    hindiStarterTopics: ['भारतीय संविधान और मौलिक अधिकार', 'संसद कैसे काम करती है', 'लोकतंत्र और शासन', 'अर्थशास्त्र के मूल सिद्धांत'],
  },
  {
    id: 'Computer Science',
    label: 'Computer Science',
    hindiLabel: 'कंप्यूटर साइंस',
    accent: 'cyan',
    starterTopics: ['Algorithms & Flowcharts', 'Python Loops & Functions', 'Data Structures Basics', 'How the Internet Works'],
    hindiStarterTopics: ['एल्गोरिदम और फ़्लोचार्ट', 'Python लूप और फ़ंक्शन', 'डेटा स्ट्रक्चर के मूल सिद्धांत', 'इंटरनेट कैसे काम करता है'],
  },
  {
    id: 'Other Subjects',
    label: 'Other Subjects',
    hindiLabel: 'अन्य विषय (GK / Exam)',
    accent: 'slate',
    starterTopics: ['ISRO & Indian Space Missions', 'General Knowledge & Current Affairs', 'Economics & Commerce Basics', 'Study Skills & Exam Strategy'],
    hindiStarterTopics: ['ISRO और भारतीय अंतरिक्ष मिशन', 'सामान्य ज्ञान (GK)', 'वाणिज्य और अर्थशास्त्र', 'परीक्षा की तैयारी के टिप्स'],
  },
];

export interface GradeLevelGroup {
  id: string;
  label: string;
  hindiLabel: string;
  defaultGrade: GradeLevel;
  grades: GradeLevel[];
}

export const GRADE_LEVEL_GROUPS: GradeLevelGroup[] = [
  {
    id: 'primary',
    label: 'Class 1–5',
    hindiLabel: 'कक्षा 1–5',
    defaultGrade: 'Class 4',
    grades: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'],
  },
  {
    id: 'middle',
    label: 'Class 6–8',
    hindiLabel: 'कक्षा 6–8',
    defaultGrade: 'Class 8',
    grades: ['Class 6', 'Class 7', 'Class 8'],
  },
  {
    id: 'secondary',
    label: 'Class 9–10',
    hindiLabel: 'कक्षा 9–10',
    defaultGrade: 'Class 10',
    grades: ['Class 9', 'Class 10'],
  },
  {
    id: 'senior',
    label: 'Class 11–12',
    hindiLabel: 'कक्षा 11–12',
    defaultGrade: 'Class 12',
    grades: ['Class 11', 'Class 12'],
  },
  {
    id: 'undergrad',
    label: 'Undergraduate',
    hindiLabel: 'स्नातक (UG)',
    defaultGrade: 'Undergraduate',
    grades: ['Undergraduate'],
  },
  {
    id: 'postgrad',
    label: 'Postgraduate',
    hindiLabel: 'स्नातकोत्तर (PG)',
    defaultGrade: 'Postgraduate',
    grades: ['Postgraduate'],
  },
  {
    id: 'competitive',
    label: 'Competitive Exams',
    hindiLabel: 'प्रतियोगी परीक्षाएँ',
    defaultGrade: 'Competitive Exams',
    grades: ['Competitive Exams'],
  },
];

export type TeachingStepStage =
  | 'UNDERSTAND'
  | 'ANALYZE'
  | 'PLAN'
  | 'EXPLAIN'
  | 'WRITE'
  | 'VISUALIZE'
  | 'INTERACT'
  | 'EVALUATE'
  | 'ADAPT'
  | 'SUMMARIZE';

export const TEACHING_WORKFLOW_STEPS: TeachingStepStage[] = [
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
];

// Preserves all Phase 1/2 action types and adds all 14 Phase 3 Smart Whiteboard commands
export type TeachingActionType =
  // Phase 1 & 2 compatible core commands
  | 'SPEAK'
  | 'WRITE'
  | 'DRAW'
  | 'HIGHLIGHT'
  | 'ANIMATE'
  | 'ASK_QUESTION'
  | 'WAIT_FOR_ANSWER'
  | 'EXPLAIN_NEXT_STEP'
  // Phase 3 Smart Whiteboard Action Engine commands
  | 'WRITE_TEXT'
  | 'WRITE_FORMULA'
  | 'DRAW_LINE'
  | 'DRAW_SHAPE'
  | 'DRAW_TRIANGLE'
  | 'DRAW_GRAPH'
  | 'DRAW_DIAGRAM'
  | 'INSERT_LABEL'
  | 'ERASE'
  | 'CLEAR_BOARD'
  | 'SHOW_IMAGE'
  | 'SHOW_STEP'
  | 'ANIMATE_OBJECT';

export type RobotEmotion =
  | 'friendly'
  | 'explaining'
  | 'curious'
  | 'thinking'
  | 'encouraging'
  | 'celebrating';

export type RobotGesture =
  | 'idle'
  | 'wave'
  | 'explain'
  | 'point_board'
  | 'write_board'
  | 'listen'
  | 'celebrate';

export type DiagramType =
  // Mathematics
  | 'right_triangle'
  | 'parabola'
  | 'coordinate_graph'
  | 'circle_geometry'
  | 'fraction_visual'
  | 'number_line'
  // Physics
  | 'force_diagram'
  | 'electric_circuit'
  | 'wave_motion'
  // Chemistry
  | 'chemical_reaction'
  | 'molecular_structure'
  | 'periodic_element'
  // Biology
  | 'biology_cell'
  | 'plant_photosynthesis'
  | 'human_heart'
  | 'human_digestive_system'
  // Computer Science, Humanities, Geography, Languages & Commerce
  | 'flowchart'
  | 'bar_chart'
  | 'timeline'
  | 'concept_map'
  | 'geography_map'
  | 'grammar_structure'
  | 'algorithm_code'
  | 'space_defense_tech';

export interface DiagramSpec {
  diagramType: DiagramType;
  title?: string;
  labels?: string[];
  values?: number[];
  equation?: string;
  note?: string;
}

export interface TeachingAction {
  type: TeachingActionType;
  stage?: TeachingStepStage;
  speech?: string;
  text?: string;
  title?: string;
  stepNumber?: number;
  color?: 'ink' | 'blue' | 'amber' | 'emerald' | 'crimson';
  emphasis?: 'title' | 'formula' | 'step' | 'note';
  clearBoard?: boolean;
  diagram?: DiagramSpec;
  shapeType?: 'rectangle' | 'circle' | 'polygon' | 'arrow';
  coordinates?: number[]; // [x1, y1, x2, y2] normalized 0..1 inside diagram panel
  labelPosition?: { x: number; y: number };
  eraseTarget?: string; // text substring or 'last_line' or 'diagram'
  imageCaption?: string;
  highlightTarget?: string;
  animationMode?:
    | 'trace'
    | 'area_proof'
    | 'pulse_vertex'
    | 'slope_tangent'
    | 'fill_slices'
    | 'orbit_flow'
    | 'wave_oscillation';
  question?: string;
  choices?: string[];
  correctChoiceIndex?: number;
  expectedAnswerHint?: string;
  robotEmotion?: RobotEmotion;
  robotGesture?: RobotGesture;
}

export interface TeachingAnalysisMetadata {
  detectedClassLevel: GradeLevel;
  subject: AcademicSubject | string;
  topic: string;
  struggleConcept: string;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
  lessonPlanSteps: string[];
  currentStepNumber: number;
  totalSteps: number;
  studentEvaluation?: {
    wasAnswerAttempt: boolean;
    isCorrect?: boolean;
    misunderstandingDetected?: string;
    adaptiveStrategy?: string;
  };
}

export interface TeacherLessonResponse {
  topic: string;
  summary: string;
  teachingMode?: TeachingMode;
  conversationPhase?: 'welcome' | 'ask_topic' | 'teaching' | 'evaluating';
  detectedLanguage?: TeachingLanguage;
  suggestedTopics?: string[];
  analysis?: TeachingAnalysisMetadata;
  autonomousUpdate?: AutonomousTurnUpdate;
  actions: TeachingAction[];
  followUpSuggestions?: string[];
  practiceQuestions?: string[];
}

export interface SessionMemoryContext {
  currentTopic: string;
  subject: string;
  teachingMode: TeachingMode;
  currentStepNumber: number;
  lessonPlanSteps: string[];
  previousExplanations: string[];
  studentAnswers: Array<{ question: string; answer: string; correct: boolean }>;
  mistakesMade: string[];
  conceptsUnderstood: string[];
}

export interface HomeworkAttachment {
  fileName: string;
  mimeType: string;
  base64Data: string;
}

export interface HomeworkSolutionStep {
  stepNumber: number;
  title: string;
  explanation: string;
  formulaOrKeyRule?: string;
  boardActions: TeachingAction[];
}

export interface HomeworkSolveResponse {
  detectedSubject: string;
  detectedGradeLevel: GradeLevel;
  extractedQuestion: string;
  coreConcept: string;
  steps: HomeworkSolutionStep[];
  finalSummary: string;
  practiceCheckQuestion: string;
  actions: TeachingAction[];
}

export interface ClassroomParticipant {
  clientId: string;
  uid: string;
  displayName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  handRaised: boolean;
  handRaisedAt: number | null;
  joinedAt: number;
}

export interface ClassroomChatEntry {
  id: string;
  authorId: string;
  authorName: string;
  role: 'student' | 'teacher';
  content: string;
  language: TeachingLanguage;
  timestamp: number;
}

export interface ActiveQuizState {
  id: string;
  question: string;
  choices: string[];
  correctChoiceIndex?: number;
  votes: Record<string, number>; // clientId -> choiceIndex
  revealed: boolean;
}

export interface SharedClassroomState {
  roomId: string;
  roomTitle: string;
  activeTopic: string;
  participants: ClassroomParticipant[];
  activeSpeakerClientId: string | null;
  activeSpeakerName: string | null;
  messages: ClassroomChatEntry[];
  activeQuiz: ActiveQuizState | null;
  latestActions: TeachingAction[];
  updatedAt: number;
}

export interface GuidedLessonStep {
  stepNumber: number;
  title: string;
  actions: TeachingAction[];
}

export interface GuidedLesson {
  id: string;
  title: string;
  subject: string;
  gradeRange: string;
  defaultGrade: GradeLevel;
  description: string;
  steps: GuidedLessonStep[];
}

export interface StudentProfileDoc {
  userId: string;
  displayName: string;
  gradeLevel: GradeLevel;
  preferredLanguage: TeachingLanguage;
  lessonsCompleted: number;
  questionsAsked: number;
}

export interface LearningHistoryItem {
  id: string;
  userId: string;
  roomId: string;
  topic: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  question: string;
  teacherSummary: string;
  createdAtMs: number;
}

// ============================================================================
// World No. 1 Personal AI Tutor Types (Syllabus, GK, Blackboard Quiz, Viva, Weak Topics, Study Sheets)
// ============================================================================

export type SyllabusChapterStatus =
  | 'not_started'
  | 'in_progress'
  | 'mastered'
  | 'needs_revision';

export interface SyllabusChapter {
  id: string;
  chapterNumber: number;
  title: string;
  unit: string;
  subtopics: string[];
  status: SyllabusChapterStatus;
  masteryScore?: number;
  lastStudiedAt?: number;
}

export interface StudentSyllabus {
  id: string;
  userId: string;
  title: string;
  boardOrExam: string;
  subject: string;
  gradeLevel: GradeLevel;
  chapters: SyllabusChapter[];
  activeChapterId?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ActiveSyllabusContext {
  syllabusTitle: string;
  boardOrExam: string;
  boardId?: string;
  academicYear?: string;
  stream?: string;
  subject: string;
  chapterTitle: string;
  subtopics: string[];
  instituteId?: string;
}

export type GkTrackId =
  | 'space_defense'
  | 'india_gk'
  | 'world_science'
  | 'daily_rapid_fire';

export interface GkTopicCard {
  id: string;
  trackId: GkTrackId;
  title: string;
  titleHi: string;
  subtitle: string;
  subject: string;
  diagramHint?: DiagramType;
  prompt: string;
  promptHi: string;
}

export interface TutorQuizQuestion {
  id: string;
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  topicTag: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface InteractiveQuizSession {
  id: string;
  title: string;
  subject: string;
  source: 'gk' | 'syllabus';
  chapterId?: string;
  questions: TutorQuizQuestion[];
  currentIndex: number;
  score: number;
  streak: number;
  bestStreak: number;
  selectedIndex: number | null;
  revealed: boolean;
  answers: Array<{
    questionIndex: number;
    chosenIndex: number;
    correct: boolean;
    topicTag: string;
  }>;
  finished: boolean;
}

export interface VivaQuestionEvaluation {
  question: string;
  studentAnswer: string;
  score: number; // 0-100
  grade: 'Outstanding' | 'Good' | 'Needs Practice';
  spokenFeedback: string;
  modelAnswer: string;
  missingKeywords: string[];
  boardActions: TeachingAction[];
}

export interface VivaSessionState {
  id: string;
  topic: string;
  subject: string;
  chapterId?: string;
  totalQuestions: number;
  currentQuestionNumber: number;
  currentQuestion: string;
  currentHint: string;
  loadingQuestion: boolean;
  evaluatingAnswer: boolean;
  latestEvaluation: VivaQuestionEvaluation | null;
  results: VivaQuestionEvaluation[];
  finished: boolean;
}

export interface WeakTopicRecord {
  id: string;
  topic: string;
  subject: string;
  source: 'quiz' | 'viva' | 'lesson';
  score: number;
  reason: string;
  detectedAtMs: number;
  resolved: boolean;
}

export interface StudySheetDocument {
  title: string;
  subject: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  generatedAt: string;
  overview: string;
  keyPoints: string[];
  formulas: Array<{ label: string; formula: string; note: string }>;
  diagramNotes: string;
  practiceQuestions: Array<{ question: string; answer: string }>;
}

// ============================================================================
// Phase 5 Autonomous Teaching State Machine & Persistent Session State
// ============================================================================

export type AutonomousTeachingState =
  | 'WELCOME'
  | 'SUBJECT_SELECTION'
  | 'LEVEL_SELECTION'
  | 'SESSION_SETUP'
  | 'TEACHING'
  | 'QUESTION_PRESENTATION'
  | 'WAITING_FOR_STUDENT'
  | 'ANSWER_EVALUATION'
  | 'FEEDBACK_AND_EXPLANATION'
  | 'NEXT_QUESTION'
  | 'SESSION_SUMMARY';

export type AutonomousSessionMode =
  | 'idle'
  | 'gk_quiz'
  | 'viva'
  | 'practice_test'
  | 'subject_teaching';

export type AutonomousDifficulty = 'easy' | 'medium' | 'hard';

export interface AutonomousActiveQuestion {
  number: number;
  text: string;
  choices?: string[];
  correctChoiceIndex?: number;
  expectedAnswerHint?: string;
  topicTag?: string;
}

export interface AutonomousSessionState {
  sessionId: string;
  state: AutonomousTeachingState;
  mode: AutonomousSessionMode;
  subject: string;
  topic: string;
  gradeLevel: GradeLevel;
  difficulty: AutonomousDifficulty;
  currentQuestionNumber: number;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  score: number;
  maxScore: number;
  currentQuestion: AutonomousActiveQuestion | null;
  previousQuestions: string[];
  previousExplanations: string[];
  lastEvaluation?: {
    studentAnswer: string;
    isCorrect: boolean;
    explanation: string;
  };
  updatedAt: number;
}

export interface AutonomousTurnUpdate {
  nextState: AutonomousTeachingState;
  mode: AutonomousSessionMode;
  intent:
    | 'start_session'
    | 'answer_evaluation'
    | 'interruption_doubt'
    | 'hint_request'
    | 'repeat_question'
    | 'language_switch'
    | 'difficulty_adjust'
    | 'subject_selection'
    | 'teaching_step'
    | 'session_complete';
  subject: string;
  topic: string;
  difficulty?: AutonomousDifficulty;
  wasAnswerAttempt?: boolean;
  isCorrect?: boolean;
  marksAwarded?: number;
  explanationGiven?: string;
  currentQuestionNumber: number;
  totalQuestions: number;
  nextQuestion?: AutonomousActiveQuestion | null;
  preserveCurrentQuestion?: boolean;
  sessionComplete?: boolean;
}

// ============================================================================
// Upload Your Homework, Sequential Auto-Teaching & Homework History Types
// ============================================================================

export type HomeworkUploadKind = 'homework' | 'syllabus';

export type HomeworkCompletionSource = 'student_completed' | 'tutor_guided';

export type HomeworkHistoryStatus = 'in_progress' | 'completed';

export type HomeworkCheckVerdict = 'correct' | 'needs_correction' | 'guided';

export interface SequentialHomeworkItem {
  index: number;
  questionOrTopic: string;
  needsBoard: boolean;
  studentAttemptSummary?: string;
  checkVerdict: HomeworkCheckVerdict;
  spokenExplanation: string;
  boardNotes: string[];
  boardActions: TeachingAction[];
  completed: boolean;
}

export interface HomeworkHistoryRecord {
  id: string;
  userId: string;
  title: string;
  subject: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  uploadKind: HomeworkUploadKind;
  completionSource: HomeworkCompletionSource;
  status: HomeworkHistoryStatus;
  totalItems: number;
  completedItems: number;
  items: SequentialHomeworkItem[];
  teacherSummary: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface HomeworkSequenceResponse {
  title: string;
  subject: string;
  gradeLevel: GradeLevel;
  uploadKind: HomeworkUploadKind;
  detectedCompletionSource: HomeworkCompletionSource;
  introSpeech: string;
  teacherSummary: string;
  items: SequentialHomeworkItem[];
  syllabusChapters?: SyllabusChapter[];
}

// ============================================================================
// Student ID Registration Form & Admin PDF Record Types
// ============================================================================

export interface StudentRegistrationFormInput {
  studentName: string;
  className: GradeLevel;
  age: number;
  schoolName: string;
  fatherName: string;
  motherName: string;
  mobileNo: string;
  city: string;
  state: string;
}

export interface StudentRegistration extends StudentRegistrationFormInput {
  id: string;
  studentIdCode: string;
  userId: string;
  registrationDate: string; // YYYY-MM-DD
  createdAtMs: number;
  updatedAtMs: number;
  syncedToCloud: boolean;
}

export const STUDENT_ID_VALIDATION = {
  studentIdCodeMax: 32,
  studentIdCodePattern: /^[A-Z0-9\-]+$/,
  studentNameMin: 2,
  studentNameMax: 80,
  ageMin: 3,
  ageMax: 99,
  schoolNameMin: 2,
  schoolNameMax: 120,
  parentNameMin: 2,
  parentNameMax: 80,
  mobileNoMin: 10,
  mobileNoMax: 15,
  mobileNoPattern: /^[0-9+\-\s]{10,15}$/,
  cityMin: 2,
  cityMax: 60,
  stateMin: 2,
  stateMax: 60,
  registrationDatePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
} as const;

export const ADMIN_EMAIL = 'manish98886@gmail.com';
