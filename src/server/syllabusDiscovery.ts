import { GoogleGenAI } from '@google/genai';
import {
  BOARD_BY_ID,
  classifyDomainTrust,
  getOfficialDomainsForBoard,
  normalizeHostname,
} from '../data/educationBoards.ts';
import type {
  CurriculumBoardId,
  CurriculumType,
  DiscoveredSourceCandidate,
  StreamType,
} from '../types/curriculumEngine.ts';
import { curriculumStore } from './curriculumStore.ts';

let cachedDiscoveryAi: GoogleGenAI | null = null;
function getDiscoveryAi(): GoogleGenAI {
  if (!cachedDiscoveryAi) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    cachedDiscoveryAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedDiscoveryAi;
}

export interface DiscoveryQueryParams {
  boardId: CurriculumBoardId;
  academicYear: string;
  className: string;
  subject: string;
  stream?: StreamType;
  curriculumType?: CurriculumType;
}

export interface DiscoveryResult {
  candidates: DiscoveredSourceCandidate[];
  newCount: number;
  sourcesChecked: number;
  groundingSummary: string;
}

function safeParseHttpUrl(raw: string): string | null {
  try {
    const cleaned = raw.trim().replace(/[),.;\]]+$/, '');
    const u = new URL(cleaned);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s"'<>()\]}]+/gi) || [];
  const unique = new Set<string>();
  for (const m of matches) {
    const valid = safeParseHttpUrl(m);
    if (valid) unique.add(valid);
  }
  return Array.from(unique);
}

const TRUST_RANK: Record<string, number> = {
  official_gov: 0,
  official_board: 1,
  educational: 2,
  external: 3,
};

/**
 * Discovers official educational syllabus pages & direct PDF URLs using Gemini
 * Interactions API with Google Search grounding (`google_search` + `url_citation`).
 */
export async function discoverOfficialSyllabi(
  params: DiscoveryQueryParams
): Promise<DiscoveryResult> {
  const ai = getDiscoveryAi();
  const board = BOARD_BY_ID[params.boardId] || BOARD_BY_ID.cbse;
  const stream = params.stream || 'General';
  const curriculumType = params.curriculumType || 'official_syllabus';
  const officialDomains = getOfficialDomainsForBoard(params.boardId);

  const siteHint =
    officialDomains.length > 0
      ? officialDomains.map((d) => `site:${d}`).join(' OR ')
      : 'site:.gov.in OR site:.nic.in OR site:.ac.in';

  const typeLabel =
    curriculumType === 'rationalized'
      ? 'rationalized syllabus'
      : curriculumType === 'revised'
      ? 'revised syllabus update'
      : curriculumType === 'textbook_index'
      ? 'official textbook / chapters PDF'
      : curriculumType === 'sample_paper'
      ? 'official sample paper blueprint PDF'
      : 'official syllabus PDF';

  const prompt = [
    `Find OFFICIAL government or education board ${typeLabel} PDF download URLs and source pages for:`,
    `- Board: ${board.name} (${board.shortName})`,
    `- Academic Session: ${params.academicYear}`,
    `- Class / Level: ${params.className}`,
    stream !== 'General' ? `- Stream: ${stream}` : '',
    `- Subject: ${params.subject}`,
    `- Prioritize official domains (${siteHint}).`,
    `List every real, verified official page URL and direct .pdf download link found via Google Search, along with its exact title and a short description. Do NOT invent or guess URLs.`,
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are an educational curriculum research engine for GURUGYAN AI. ONLY return real URLs grounded in Google Search results. Prioritize official Indian government (.gov.in, .nic.in) and official board domains (cbseacademic.nic.in, cbse.gov.in, ncert.nic.in, pseb.ac.in, cisce.org, nios.ac.in, bseh.org.in, rajeduboard.rajasthan.gov.in, upmsp.edu.in, mahahsscboard.in). Never fabricate links or bypass logins.',
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const summaryText = (interaction.output_text ?? '').trim();
  const discoveredMap = new Map<
    string,
    {
      url: string;
      title: string;
      snippet: string;
      citationVerified: boolean;
    }
  >();

  // 1. Extract grounded `url_citation` annotations from model_output steps
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              const valid = safeParseHttpUrl(ann.url);
              if (!valid) continue;
              const key = valid.toLowerCase().replace(/\/+$/, '');
              if (!discoveredMap.has(key)) {
                discoveredMap.set(key, {
                  url: valid,
                  title: (ann.title || `${board.shortName} ${params.className} ${params.subject}`).trim(),
                  snippet: 'Verified via Google Search grounding citation.',
                  citationVerified: true,
                });
              }
            }
          }
        }
      }
    }
  }

  // 2. Also pick up explicit .pdf URLs mentioned directly in the grounded output text
  for (const url of extractUrlsFromText(summaryText)) {
    const key = url.toLowerCase().replace(/\/+$/, '');
    if (!discoveredMap.has(key)) {
      const isPdf = /\.pdf(\?|$)/i.test(url);
      if (isPdf || classifyDomainTrust(normalizeHostname(url), params.boardId) !== 'external') {
        discoveredMap.set(key, {
          url,
          title: `${board.shortName} ${params.className} ${params.subject} (${params.academicYear})`,
          snippet: isPdf
            ? 'Direct PDF link surfaced in grounded search output.'
            : 'Official board page surfaced in grounded search output.',
          citationVerified: false,
        });
      }
    }
  }

  const nowIso = new Date().toISOString();
  const candidates: DiscoveredSourceCandidate[] = Array.from(discoveredMap.values())
    .map((entry) => {
      const domain = normalizeHostname(entry.url);
      const trustTier = classifyDomainTrust(domain, params.boardId);
      const isPdfCandidate = /\.pdf(\?|$)/i.test(entry.url) || /\/pdf\//i.test(entry.url);
      return {
        id: `cand_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        boardId: params.boardId,
        boardName: board.shortName,
        academicYear: params.academicYear,
        className: params.className,
        stream,
        subject: params.subject,
        curriculumType,
        title: entry.title.slice(0, 140),
        url: entry.url,
        sourcePageUrl: entry.url,
        domain,
        trustTier,
        isPdfCandidate,
        snippet: entry.snippet.slice(0, 260),
        citationVerified: entry.citationVerified,
        discoveredAt: nowIso,
      };
    })
    .sort((a, b) => {
      const pdfBias = Number(b.isPdfCandidate) - Number(a.isPdfCandidate);
      if (pdfBias !== 0) return pdfBias;
      const tierDiff = (TRUST_RANK[a.trustTier] ?? 9) - (TRUST_RANK[b.trustTier] ?? 9);
      if (tierDiff !== 0) return tierDiff;
      return Number(b.citationVerified) - Number(a.citationVerified);
    });

  const sourcesChecked = Math.max(1, candidates.length);
  curriculumStore.incrementCounter('sourcesChecked', sourcesChecked);
  const newlyAdded = curriculumStore.addCandidates(candidates);

  // Trigger Admin alert if a new session or revised syllabus is discovered
  if (newlyAdded.length > 0) {
    const existingApprovedSessions = new Set(
      curriculumStore
        .getApprovedDocuments()
        .filter((d) => d.boardId === params.boardId)
        .map((d) => d.academicYear)
    );
    const isNewSession =
      existingApprovedSessions.size > 0 && !existingApprovedSessions.has(params.academicYear);

    if (isNewSession || curriculumType === 'revised') {
      curriculumStore.addNotification({
        kind: isNewSession ? 'new_session' : 'revised_syllabus',
        title: isNewSession
          ? `New Academic Session Discovered: ${board.shortName} ${params.academicYear}`
          : `Revised Syllabus Found: ${board.shortName} ${params.className} ${params.subject}`,
        message: `Found ${newlyAdded.length} official source(s) for ${board.shortName} ${params.className} ${params.subject} (${params.academicYear}). Review & download from Admin Discovery Hub.`,
        boardId: params.boardId,
        academicYear: params.academicYear,
      });
    }
  }

  return {
    candidates,
    newCount: newlyAdded.length,
    sourcesChecked,
    groundingSummary: summaryText.slice(0, 1400),
  };
}
