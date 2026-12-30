export interface GovtExamSubject {
  id: string;
  label: string;
  labelHi: string;
  topics: string[];
}

export interface GovtExamPreset {
  id: string;
  name: string;
  shortName: string;
  nameHi: string;
  category: string;
  marksPerCorrect: number;
  negativeMark: number;
  defaultSecPerQuestion: number;
  patternHint: string;
  patternHintHi: string;
  subjects: GovtExamSubject[];
}

export interface GovtMockQuestion {
  id: string;
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  shortcutTrick?: string;
  subjectTag: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface GovtMockHistoryItem {
  id: string;
  examName: string;
  subjectLabel: string;
  totalQuestions: number;
  correct: number;
  wrong: number;
  skipped: number;
  netScore: number;
  maxScore: number;
  accuracyPct: number;
  wrongTags?: string[];
  completedAtMs: number;
}

export interface GovtMistakeItem {
  id: string;
  examName: string;
  subjectTag: string;
  question: string;
  choices: string[];
  correctIndex: number;
  userPickedIndex?: number;
  explanation: string;
  shortcutTrick?: string;
  savedAtMs: number;
  mastered: boolean;
}

export interface GovtDailyTask {
  id: string;
  title: string;
  subjectTag: string;
  done: boolean;
}

export interface GovtExamPlan {
  targetExamId: string;
  customExamName: string;
  dailyHours: string;
  targetWeeks: string;
  streakCount: number;
  lastActiveDate: string; // YYYY-MM-DD
  tasks: GovtDailyTask[];
  updatedAtMs: number;
}

export interface CurrentAffairsItem {
  id: string;
  category: string;
  headline: string;
  summary: string;
  examTip: string;
}

export interface CurrentAffairsCapsule {
  dateLabel: string;
  generatedAtMs: number;
  grounded: boolean;
  items: CurrentAffairsItem[];
  sources: Array<{ title: string; url: string }>;
}

export interface GovtLeaderboardEntry {
  userId: string;
  displayName: string;
  examShortName: string;
  bestAccuracyPct: number;
  totalMocks: number;
  streakCount: number;
  bestNetScore: number;
  bestMaxScore: number;
  updatedAtMs: number;
}

export interface GovtSpeedGymBest {
  bestQpm: number;
  bestStreak: number;
  totalSolved: number;
}

export function getLocalIsoDate(dateObj: Date = new Date()): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultGovtDailyTasks(
  examShortName: string,
  isHindi: boolean
): GovtDailyTask[] {
  if (isHindi) {
    return [
      { id: 't_ca', title: 'आज के Current Affairs (10 min)', subjectTag: 'Current Affairs', done: false },
      { id: 't_quant', title: `${examShortName}: 20 Quant/Maths शॉर्ट ट्रिक सवाल`, subjectTag: 'Maths', done: false },
      { id: 't_reason', title: '15 Reasoning प्रैक्टिस प्रश्न', subjectTag: 'Reasoning', done: false },
      { id: 't_mock', title: '1 Timed Mini Mock + Mistake Review', subjectTag: 'Mock Test', done: false },
    ];
  }
  return [
    { id: 't_ca', title: 'Read Today’s Current Affairs Capsule', subjectTag: 'Current Affairs', done: false },
    { id: 't_quant', title: `${examShortName}: Solve 20 Quant Shortcut Qs`, subjectTag: 'Quant', done: false },
    { id: 't_reason', title: 'Practice 15 Reasoning Questions', subjectTag: 'Reasoning', done: false },
    { id: 't_mock', title: '1 Timed Mini Mock & Mistake Review', subjectTag: 'Mock Test', done: false },
  ];
}

export const GOVT_EXAM_PRESETS: GovtExamPreset[] = [
  {
    id: 'ssc',
    name: 'SSC (CGL / CHSL / MTS / GD)',
    shortName: 'SSC',
    nameHi: 'SSC (CGL / CHSL / MTS / GD)',
    category: 'Central',
    marksPerCorrect: 2,
    negativeMark: 0.5,
    defaultSecPerQuestion: 45,
    patternHint: '+2 right · -0.50 wrong · Quant, Reasoning, English, GS',
    patternHintHi: '+2 सही · -0.50 गलत · गणित, रीजनिंग, इंग्लिश, GK/GS',
    subjects: [
      {
        id: 'quant',
        label: 'Quantitative Aptitude',
        labelHi: 'गणित (Short Tricks)',
        topics: ['Percentage', 'Ratio & Proportion', 'Profit & Loss', 'Time & Work', 'Trigonometry', 'Algebra Identities'],
      },
      {
        id: 'reasoning',
        label: 'Reasoning',
        labelHi: 'रीजनिंग (Reasoning)',
        topics: ['Number Series', 'Coding-Decoding', 'Blood Relation', 'Syllogism', 'Direction Sense', 'Analogy'],
      },
      {
        id: 'gs',
        label: 'General Awareness / GS',
        labelHi: 'सामान्य ज्ञान (GK/GS)',
        topics: ['Indian Polity & Constitution', 'Modern Indian History', 'Geography & Rivers', 'General Science', 'Static GK'],
      },
      {
        id: 'english',
        label: 'English Grammar',
        labelHi: 'इंग्लिश ग्रामर',
        topics: ['Spotting Errors', 'Synonyms & Antonyms', 'Idioms & Phrases', 'Active-Passive Voice', 'One Word Substitution'],
      },
    ],
  },
  {
    id: 'railway',
    name: 'Railway (RRB NTPC / Group D / ALP)',
    shortName: 'Railway',
    nameHi: 'रेलवे (RRB NTPC / Group D / ALP)',
    category: 'Central',
    marksPerCorrect: 1,
    negativeMark: 0.33,
    defaultSecPerQuestion: 50,
    patternHint: '+1 right · -0.33 wrong · Maths, Reasoning, Science, GA',
    patternHintHi: '+1 सही · -0.33 गलत · गणित, रीजनिंग, साइंस, GA',
    subjects: [
      {
        id: 'science',
        label: 'General Science',
        labelHi: 'सामान्य विज्ञान',
        topics: ['Physics Laws & Electricity', 'Chemistry Periodic Table', 'Human Body & Diseases', 'SI Units & Instruments'],
      },
      {
        id: 'maths',
        label: 'Mathematics',
        labelHi: 'गणित',
        topics: ['Number System', 'LCM & HCF', 'Speed, Time & Train', 'Simple & Compound Interest', 'Mensuration'],
      },
      {
        id: 'reasoning',
        label: 'Reasoning',
        labelHi: 'रीजनिंग',
        topics: ['Seating Arrangement', 'Calendar & Clock', 'Missing Number', 'Statement & Conclusion'],
      },
      {
        id: 'ga',
        label: 'General Awareness',
        labelHi: 'सामान्य जागरूकता',
        topics: ['Indian Railways Facts', 'ISRO & Space Missions', 'Polity Basics', 'Geography & National Parks'],
      },
    ],
  },
  {
    id: 'banking',
    name: 'Banking (SBI / IBPS PO & Clerk)',
    shortName: 'Banking',
    nameHi: 'बैंकिंग (SBI / IBPS PO व क्लर्क)',
    category: 'Banking',
    marksPerCorrect: 1,
    negativeMark: 0.25,
    defaultSecPerQuestion: 40,
    patternHint: '+1 right · -0.25 wrong · Speed Maths, DI, Reasoning, English',
    patternHintHi: '+1 सही · -0.25 गलत · स्पीड मैथ्स, DI, रीजनिंग, इंग्लिश',
    subjects: [
      {
        id: 'quant',
        label: 'Quant & DI',
        labelHi: 'मैथ्स व DI',
        topics: ['Simplification & Approximation', 'Quadratic Equations', 'Number Series', 'Data Interpretation', 'Percentage'],
      },
      {
        id: 'reasoning',
        label: 'Puzzles & Reasoning',
        labelHi: 'पज़ल्स व रीजनिंग',
        topics: ['Floor Puzzle', 'Inequality', 'Syllogism', 'Coding-Decoding', 'Seating Arrangement'],
      },
      {
        id: 'banking_ga',
        label: 'Banking Awareness',
        labelHi: 'बैंकिंग जागरूकता',
        topics: ['RBI & Monetary Policy', 'Inflation & Repo Rate', 'Financial Institutions', 'Digital Payments (UPI/NEFT/RTGS)'],
      },
      {
        id: 'english',
        label: 'English Language',
        labelHi: 'इंग्लिश',
        topics: ['Reading Comprehension', 'Error Detection', 'Para Jumbles', 'Cloze Test'],
      },
    ],
  },
  {
    id: 'police_state',
    name: 'Police, Patwari & State Exams',
    shortName: 'Police / State',
    nameHi: 'पुलिस, पटवारी व राज्य परीक्षा',
    category: 'State',
    marksPerCorrect: 1,
    negativeMark: 0.25,
    defaultSecPerQuestion: 50,
    patternHint: '+1 right · -0.25 wrong · Punjab, Haryana, UP, Bihar, Rajasthan',
    patternHintHi: '+1 सही · -0.25 गलत · पंजाब, हरियाणा, UP, बिहार, राजस्थान',
    subjects: [
      {
        id: 'state_gk',
        label: 'State GK & Polity',
        labelHi: 'राज्य GK व संविधान',
        topics: ['State History & Culture', 'Rivers & Geography', 'Indian Constitution Articles', 'Panchayati Raj System'],
      },
      {
        id: 'maths',
        label: 'Maths & Mensuration',
        labelHi: 'गणित व क्षेत्रमिति',
        topics: ['Average', 'Percentage', 'Land/Area Mensuration', 'Profit & Loss', 'Time & Distance'],
      },
      {
        id: 'reasoning',
        label: 'Mental Ability',
        labelHi: 'मेंटल एबिलिटी / रीजनिंग',
        topics: ['Direction Test', 'Blood Relation', 'Mirror & Water Image', 'Odd One Out'],
      },
      {
        id: 'computer_lang',
        label: 'Computer & Hindi/Punjabi',
        labelHi: 'कंप्यूटर व हिंदी/पंजाबी',
        topics: ['MS Office & Shortcuts', 'Computer Memory & Networking', 'Vyakaran / Grammar Basics', 'Idioms & Muhavare'],
      },
    ],
  },
  {
    id: 'defence',
    name: 'Defence (NDA / CDS / AFCAT / Agniveer)',
    shortName: 'Defence',
    nameHi: 'डिफेंस (NDA / CDS / अग्निवीर)',
    category: 'Defence',
    marksPerCorrect: 2.5,
    negativeMark: 0.83,
    defaultSecPerQuestion: 55,
    patternHint: 'High accuracy + SSB Interview focus',
    patternHintHi: 'उच्च सटीकता + SSB इंटरव्यू तैयारी',
    subjects: [
      {
        id: 'maths',
        label: 'Defence Maths',
        labelHi: 'गणित',
        topics: ['Trigonometry', 'Matrices & Determinants', 'Probability', 'Calculus Basics', 'Vectors'],
      },
      {
        id: 'gat',
        label: 'GAT Science & GK',
        labelHi: 'विज्ञान व GK',
        topics: ['DRDO Missiles & Defence', 'Optics & Mechanics', 'Modern History', 'World Geography'],
      },
      {
        id: 'english',
        label: 'English',
        labelHi: 'इंग्लिश',
        topics: ['Spotting Errors', 'Vocabulary & Antonyms', 'Sentence Ordering', 'Comprehension'],
      },
    ],
  },
  {
    id: 'upsc_pcs',
    name: 'UPSC Prelims & State PCS',
    shortName: 'UPSC / PCS',
    nameHi: 'UPSC प्रीलिम्स व State PCS',
    category: 'Civil Services',
    marksPerCorrect: 2,
    negativeMark: 0.66,
    defaultSecPerQuestion: 70,
    patternHint: '+2 right · -0.66 wrong · Conceptual GS + CSAT + Interview',
    patternHintHi: '+2 सही · -0.66 गलत · GS + CSAT + इंटरव्यू',
    subjects: [
      {
        id: 'polity',
        label: 'Indian Polity',
        labelHi: 'भारतीय राजव्यवस्था',
        topics: ['Fundamental Rights & DPSP', 'Parliament & President', 'Judiciary & Supreme Court', 'Constitutional Amendments'],
      },
      {
        id: 'history',
        label: 'History & Culture',
        labelHi: 'इतिहास व संस्कृति',
        topics: ['Indus Valley & Ancient India', 'Freedom Struggle (1857-1947)', 'Art & Architecture', 'Socio-Religious Reforms'],
      },
      {
        id: 'geo_env',
        label: 'Geography & Environment',
        labelHi: 'भूगोल व पर्यावरण',
        topics: ['Indian Monsoon & Soils', 'Biosphere Reserves & Wildlife', 'Climate Change Treaties', 'Drainage Systems'],
      },
      {
        id: 'economy',
        label: 'Indian Economy',
        labelHi: 'भारतीय अर्थव्यवस्था',
        topics: ['GDP, GNP & Inflation', 'Union Budget & Fiscal Policy', 'RBI Tools & Banking', 'Agriculture & MSP'],
      },
      {
        id: 'csat',
        label: 'CSAT Aptitude',
        labelHi: 'CSAT (रीजनिंग/गणित)',
        topics: ['Reading Inference', 'Number System', 'Permutations & Probability', 'Data Sufficiency'],
      },
    ],
  },
  {
    id: 'teaching',
    name: 'Teaching (CTET / HTET / PSTET / KVS)',
    shortName: 'CTET / TET',
    nameHi: 'टीचिंग (CTET / HTET / PSTET / KVS)',
    category: 'Teaching',
    marksPerCorrect: 1,
    negativeMark: 0,
    defaultSecPerQuestion: 60,
    patternHint: '+1 right · No negative marking · CDP + Subjects',
    patternHintHi: '+1 सही · कोई नेगेटिव मार्किंग नहीं · CDP + विषय',
    subjects: [
      {
        id: 'cdp',
        label: 'Child Development (CDP)',
        labelHi: 'बाल विकास व शिक्षाशास्त्र',
        topics: ['Piaget & Vygotsky Theories', 'Inclusive Education', 'Learning Disabilities', 'NEP 2020 Highlights'],
      },
      {
        id: 'evs_sci',
        label: 'EVS / Science Pedagogy',
        labelHi: 'पर्यावरण व विज्ञान',
        topics: ['Ecosystem & Food Web', 'Water & Shelter', 'NCF 2005 Guidelines', 'Activity-Based Learning'],
      },
      {
        id: 'maths_ped',
        label: 'Maths & Pedagogy',
        labelHi: 'गणित व शिक्षाशास्त्र',
        topics: ['Van Hiele Levels', 'Number Sense & Fractions', 'Diagnostic Testing', 'Word Problem Tricks'],
      },
      {
        id: 'lang_ped',
        label: 'Language Pedagogy',
        labelHi: 'भाषा शिक्षाशास्त्र',
        topics: ['LSRW Skills', 'Acquisition vs Learning', 'Multilingual Classroom', 'Grammar Teaching'],
      },
    ],
  },
];

export const CUSTOM_GOVT_EXAM_DEFAULT_SUBJECTS: GovtExamSubject[] = [
  {
    id: 'quant',
    label: 'Maths / Quant',
    labelHi: 'गणित (Short Tricks)',
    topics: ['Percentage', 'Profit & Loss', 'Ratio & Average', 'Time & Work'],
  },
  {
    id: 'reasoning',
    label: 'Reasoning',
    labelHi: 'रीजनिंग',
    topics: ['Number Series', 'Coding-Decoding', 'Blood Relation', 'Direction Sense'],
  },
  {
    id: 'gk',
    label: 'GK / GS / Current',
    labelHi: 'सामान्य ज्ञान (GK/GS)',
    topics: ['Indian Polity', 'Modern History', 'Geography', 'General Science'],
  },
  {
    id: 'language',
    label: 'English / Hindi / Computer',
    labelHi: 'इंग्लिश / हिंदी / कंप्यूटर',
    topics: ['Grammar & Errors', 'Vocabulary', 'Computer Basics', 'Shortcuts'],
  },
];
