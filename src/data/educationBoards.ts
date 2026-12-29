import type {
  CurriculumBoardId,
  CurriculumType,
  DomainTrustTier,
  EducationBoardDef,
  StreamType,
} from '../types/curriculumEngine.ts';

export const ACADEMIC_SESSIONS: string[] = [
  '2026-27',
  '2025-26',
  '2024-25',
  '2027-28',
];

export const DEFAULT_ACADEMIC_SESSION = '2026-27';

export const STREAM_OPTIONS: StreamType[] = [
  'General',
  'Science (PCM)',
  'Science (PCB)',
  'Commerce',
  'Arts / Humanities',
  'Vocational',
];

export const CURRICULUM_TYPES: Array<{ id: CurriculumType; label: string; labelHi: string }> = [
  { id: 'official_syllabus', label: 'Official Syllabus', labelHi: 'आधिकारिक पाठ्यक्रम' },
  { id: 'revised', label: 'Revised Syllabus', labelHi: 'संशोधित पाठ्यक्रम' },
  { id: 'rationalized', label: 'Rationalized Content', labelHi: 'तर्कसंगत पाठ्यक्रम' },
  { id: 'textbook_index', label: 'Textbook / Chapters PDF', labelHi: 'पाठ्यपुस्तक / अध्याय PDF' },
  { id: 'sample_paper', label: 'Sample Paper / Blueprint', labelHi: 'सैंपल पेपर / ब्लूप्रिंट' },
  { id: 'institute_custom', label: 'Custom Institute Syllabus', labelHi: 'संस्थान पाठ्यक्रम' },
];

export const DEFAULT_EDUCATION_BOARDS: EducationBoardDef[] = [
  {
    id: 'cbse',
    shortName: 'CBSE',
    name: 'Central Board of Secondary Education',
    nameHi: 'केंद्रीय माध्यमिक शिक्षा बोर्ड (CBSE)',
    namePa: 'ਕੇਂਦਰੀ ਸੈਕੰਡਰੀ ਸਿੱਖਿਆ ਬੋਰਡ (CBSE)',
    country: 'India',
    region: 'National',
    officialDomains: ['cbseacademic.nic.in', 'cbse.gov.in'],
    seedPortalUrls: ['https://cbseacademic.nic.in/curriculum.html'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'ncert',
    shortName: 'NCERT',
    name: 'National Council of Educational Research and Training',
    nameHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    namePa: 'ਰਾਸ਼ਟਰੀ ਵਿੱਦਿਅਕ ਖੋਜ ਅਤੇ ਸਿਖਲਾਈ ਪ੍ਰੀਸ਼ਦ (NCERT)',
    country: 'India',
    region: 'National',
    officialDomains: ['ncert.nic.in', 'epathshala.nic.in'],
    seedPortalUrls: ['https://ncert.nic.in/syllabus.php'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'pseb',
    shortName: 'PSEB',
    name: 'Punjab School Education Board',
    nameHi: 'पंजाब स्कूल शिक्षा बोर्ड (PSEB)',
    namePa: 'ਪੰਜਾਬ ਸਕੂਲ ਸਿੱਖਿਆ ਬੋਰਡ (PSEB)',
    country: 'India',
    region: 'Punjab',
    officialDomains: ['pseb.ac.in'],
    seedPortalUrls: ['https://www.pseb.ac.in/en/syllabus'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'cisce',
    shortName: 'ICSE / ISC',
    name: 'Council for the Indian School Certificate Examinations',
    nameHi: 'भारतीय विद्यालय प्रमाणपत्र परीक्षा परिषद (CISCE)',
    namePa: 'ਭਾਰਤੀ ਸਕੂਲ ਸਰਟੀਫਿਕੇਟ ਪ੍ਰੀਖਿਆ ਪ੍ਰੀਸ਼ਦ (CISCE)',
    country: 'India',
    region: 'National',
    officialDomains: ['cisce.org'],
    seedPortalUrls: ['https://cisce.org/regulations-and-syllabuses/'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'nios',
    shortName: 'NIOS',
    name: 'National Institute of Open Schooling',
    nameHi: 'राष्ट्रीय मुक्त विद्यालयी शिक्षा संस्थान (NIOS)',
    namePa: 'ਰਾਸ਼ਟਰੀ ਓਪਨ ਸਕੂਲਿੰਗ ਸੰਸਥਾ (NIOS)',
    country: 'India',
    region: 'National',
    officialDomains: ['nios.ac.in'],
    seedPortalUrls: ['https://www.nios.ac.in/online-course-material.aspx'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'hbse',
    shortName: 'HBSE',
    name: 'Board of School Education Haryana (BSEH)',
    nameHi: 'हरियाणा विद्यालय शिक्षा बोर्ड (HBSE)',
    namePa: 'ਹਰਿਆਣਾ ਸਕੂਲ ਸਿੱਖਿਆ ਬੋਰਡ (HBSE)',
    country: 'India',
    region: 'Haryana',
    officialDomains: ['bseh.org.in'],
    seedPortalUrls: ['https://bseh.org.in/syllabus'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'rbse',
    shortName: 'RBSE',
    name: 'Board of Secondary Education Rajasthan',
    nameHi: 'माध्यमिक शिक्षा बोर्ड राजस्थान (RBSE)',
    namePa: 'ਰਾਜਸਥਾਨ ਸੈਕੰਡਰੀ ਸਿੱਖਿਆ ਬੋਰਡ (RBSE)',
    country: 'India',
    region: 'Rajasthan',
    officialDomains: ['rajeduboard.rajasthan.gov.in'],
    seedPortalUrls: ['https://rajeduboard.rajasthan.gov.in/books/index.htm'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'upmsp',
    shortName: 'UPMSP',
    name: 'Uttar Pradesh Madhyamik Shiksha Parishad',
    nameHi: 'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP)',
    namePa: 'ਉੱਤਰ ਪ੍ਰਦੇਸ਼ ਮਾਧਿਅਮਿਕ ਸਿੱਖਿਆ ਪ੍ਰੀਸ਼ਦ (UPMSP)',
    country: 'India',
    region: 'Uttar Pradesh',
    officialDomains: ['upmsp.edu.in'],
    seedPortalUrls: ['https://upmsp.edu.in/Syllabus.html'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'msbshse',
    shortName: 'MSBSHSE',
    name: 'Maharashtra State Board of Secondary & Higher Secondary Education',
    nameHi: 'महाराष्ट्र राज्य माध्यमिक एवं उच्च माध्यमिक शिक्षा बोर्ड',
    namePa: 'ਮਹਾਰਾਸ਼ਟਰ ਰਾਜ ਸੈਕੰਡਰੀ ਸਿੱਖਿਆ ਬੋਰਡ',
    country: 'India',
    region: 'Maharashtra',
    officialDomains: ['mahahsscboard.in', 'ebalbharati.in', 'maa.ac.in'],
    seedPortalUrls: ['https://www.mahahsscboard.in/'],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'other_state',
    shortName: 'State Board',
    name: 'Other Indian State Education Boards',
    nameHi: 'अन्य भारतीय राज्य शिक्षा बोर्ड',
    namePa: 'ਹੋਰ ਭਾਰਤੀ ਰਾਜ ਸਿੱਖਿਆ ਬੋਰਡ',
    country: 'India',
    region: 'State Boards',
    officialDomains: [
      'mpbse.nic.in',
      'biharboardonline.bihar.gov.in',
      'gseb.org',
      'wbbse.wb.gov.in',
      'tnscert.org',
      'scert.kerala.gov.in',
      'kseab.karnataka.gov.in',
      'bse.telangana.gov.in',
      'bse.ap.gov.in',
      'jac.jharkhand.gov.in',
      'ubse.uk.gov.in',
      'hpbose.org',
      'jkbose.nic.in',
      'cgbse.nic.in',
    ],
    seedPortalUrls: [],
    supportsStreams: true,
    enabled: true,
  },
  {
    id: 'custom',
    shortName: 'Institute',
    name: 'Custom Institute Syllabus',
    nameHi: 'कस्टम संस्थान पाठ्यक्रम',
    namePa: 'ਕਸਟਮ ਸੰਸਥਾ ਸਿਲੇਬਸ',
    country: 'India',
    region: 'Institute',
    officialDomains: [],
    seedPortalUrls: [],
    supportsStreams: true,
    enabled: true,
    isCustom: true,
  },
];

export const BOARD_BY_ID: Record<CurriculumBoardId, EducationBoardDef> =
  DEFAULT_EDUCATION_BOARDS.reduce(
    (acc, board) => {
      acc[board.id] = board;
      return acc;
    },
    {} as Record<CurriculumBoardId, EducationBoardDef>
  );

export function normalizeHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function classifyDomainTrust(
  hostname: string,
  boardId: CurriculumBoardId
): DomainTrustTier {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  if (!host) return 'external';

  const board = BOARD_BY_ID[boardId];
  if (
    board?.officialDomains.some(
      (d) => host === d || host.endsWith(`.${d}`)
    )
  ) {
    return host.endsWith('.gov.in') || host.endsWith('.nic.in')
      ? 'official_gov'
      : 'official_board';
  }

  // Check across all known official Indian education boards
  for (const b of DEFAULT_EDUCATION_BOARDS) {
    if (b.officialDomains.some((d) => host === d || host.endsWith(`.${d}`))) {
      return host.endsWith('.gov.in') || host.endsWith('.nic.in')
        ? 'official_gov'
        : 'official_board';
    }
  }

  if (host.endsWith('.gov.in') || host.endsWith('.nic.in')) {
    return 'official_gov';
  }
  if (host.endsWith('.ac.in') || host.endsWith('.edu.in') || host.endsWith('.org.in')) {
    return 'educational';
  }
  return 'external';
}

export function getOfficialDomainsForBoard(boardId: CurriculumBoardId): string[] {
  const board = BOARD_BY_ID[boardId];
  if (!board) return [];
  return board.officialDomains;
}
