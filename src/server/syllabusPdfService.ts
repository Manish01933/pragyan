import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import {
  classifyDomainTrust,
  normalizeHostname,
} from '../data/educationBoards.ts';
import type {
  CurriculumBoardId,
  DomainTrustTier,
} from '../types/curriculumEngine.ts';
import { curriculumStore, PDF_STORAGE_DIR } from './curriculumStore.ts';

const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB hard ceiling
const REQUEST_TIMEOUT_MS = 25_000;
const MAX_REDIRECTS = 4;
const BOT_USER_AGENT = 'GuruGyanAI-SyllabusBot/1.0 (+https://gurugyan.ai; educational-discovery)';

interface RobotsCacheEntry {
  disallowPaths: string[];
  fetchedAt: number;
}
const robotsCache = new Map<string, RobotsCacheEntry>();

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // unspecified, private, loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // private 172.16/12
    if (a === 192 && b === 168) return true; // private 192.168/16
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA private
    if (lower.startsWith('fe80:')) return true; // link-local
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

/**
 * Validates URL syntax, scheme, credentials, and resolved IP addresses (anti-SSRF).
 */
export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid source URL format.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP and HTTPS document URLs are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentialed URLs are not permitted.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or internal hostnames are blocked.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      throw new Error('Private or reserved IP addresses are blocked.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length) {
    throw new Error('Could not resolve document host DNS.');
  }
  for (const rec of records) {
    if (isPrivateOrBlockedIp(rec.address)) {
      throw new Error('Target domain resolved to a blocked private/internal IP address.');
    }
  }
  return parsed;
}

async function isAllowedByRobotsTxt(targetUrl: URL): Promise<{ allowed: boolean; reason?: string }> {
  const origin = targetUrl.origin;
  let cached = robotsCache.get(origin);
  if (!cached || Date.now() - cached.fetchedAt > 30 * 60 * 1000) {
    const disallowPaths: string[] = [];
    try {
      const robotsUrl = new URL('/robots.txt', origin);
      await assertSafePublicUrl(robotsUrl.toString());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(robotsUrl.toString(), {
          method: 'GET',
          headers: { 'User-Agent': BOT_USER_AGENT },
          redirect: 'manual',
          signal: controller.signal,
        });
        if (res.ok) {
          const text = (await res.text()).slice(0, 64_000);
          const lines = text.split(/\r?\n/);
          let applies = false;
          for (const rawLine of lines) {
            const line = rawLine.split('#')[0].trim();
            if (!line) continue;
            const colon = line.indexOf(':');
            if (colon < 0) continue;
            const key = line.slice(0, colon).trim().toLowerCase();
            const val = line.slice(colon + 1).trim();
            if (key === 'user-agent') {
              const ua = val.toLowerCase();
              applies = ua === '*' || ua.includes('gurugyan');
            } else if (applies && key === 'disallow' && val) {
              disallowPaths.push(val);
            } else if (applies && key === 'allow' && val === '/') {
              // explicit allow root overrides nothing earlier conservatively unless disallow missing
            }
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // If robots.txt does not exist or times out, allow public non-restricted fetch
    }
    cached = { disallowPaths, fetchedAt: Date.now() };
    robotsCache.set(origin, cached);
  }

  const reqPath = `${targetUrl.pathname}${targetUrl.search}`;
  for (const rule of cached.disallowPaths) {
    if (rule === '/') {
      return {
        allowed: false,
        reason: `Source website robots.txt disallows automated access (${origin}).`,
      };
    }
    if (rule.startsWith('/') && reqPath.startsWith(rule)) {
      return {
        allowed: false,
        reason: `Path ${targetUrl.pathname} is disallowed by ${origin}/robots.txt.`,
      };
    }
  }
  return { allowed: true };
}

function sanitizePdfFileName(raw: string): string {
  const base = path.basename(raw.split('?')[0] || 'syllabus.pdf');
  const clean = base.replace(/[^a-zA-Z0-9._\-]/g, '_').slice(0, 90);
  if (!clean) return 'syllabus.pdf';
  return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
}

function looksLikeHtmlOrScript(buf: Buffer): boolean {
  const sample = buf
    .subarray(0, Math.min(1024, buf.length))
    .toString('utf-8')
    .trimStart()
    .toLowerCase();
  return (
    sample.startsWith('<!doctype html') ||
    sample.startsWith('<html') ||
    sample.startsWith('<?xml') ||
    sample.includes('<script') ||
    sample.includes('<head>')
  );
}

export interface VerifiedPdfDownloadResult {
  fileName: string;
  storageFile: string;
  fileSizeBytes: number;
  sha256Hash: string;
  contentType: string;
  finalUrl: string;
  domain: string;
  trustTier: DomainTrustTier;
  duplicate: boolean;
  existingDocumentId?: string;
}

async function fetchWithSafeRedirects(startUrl: URL): Promise<{
  res: Response;
  finalUrl: URL;
}> {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafePublicUrl(currentUrl.toString());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': BOT_USER_AGENT,
          Accept: 'application/pdf,application/octet-stream;q=0.9,*/*;q=0.1',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) {
        throw new Error(`Redirect (${res.status}) missing Location header.`);
      }
      currentUrl = new URL(loc, currentUrl);
      continue;
    }

    return { res, finalUrl: currentUrl };
  }
  throw new Error('Too many redirects while fetching PDF.');
}

async function readStreamWithLimit(res: Response, limitBytes: number): Promise<Buffer> {
  const body = res.body;
  if (!body) {
    throw new Error('Empty response body from document server.');
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        received += value.byteLength;
        if (received > limitBytes) {
          throw new Error(
            `PDF exceeds maximum allowed size (${Math.round(limitBytes / (1024 * 1024))} MB).`
          );
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

/**
 * Securely fetches, validates, hashes, deduplicates, and persistently stores a publicly accessible PDF.
 * Never bypasses login, CAPTCHA, paywalls, or robots.txt.
 */
export async function downloadAndStoreVerifiedPdf(
  sourceUrl: string,
  boardId: CurriculumBoardId
): Promise<VerifiedPdfDownloadResult> {
  const initialUrl = await assertSafePublicUrl(sourceUrl);

  // Respect robots.txt
  const robots = await isAllowedByRobotsTxt(initialUrl);
  if (!robots.allowed) {
    throw new Error(robots.reason || 'Blocked by robots.txt policy.');
  }

  let lastError: unknown;
  let downloadedBuffer: Buffer | null = null;
  let finalUrl: URL = initialUrl;
  let contentType = 'application/pdf';

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { res, finalUrl: resolvedUrl } = await fetchWithSafeRedirects(initialUrl);
      finalUrl = resolvedUrl;

      // Never bypass login walls, paywalls, or access restrictions
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          `Access restricted by source site (HTTP ${res.status}). Login/paywall/CAPTCHA bypass is disabled.`
        );
      }
      if (res.status === 404 || res.status === 410) {
        throw new Error(`Official PDF not found at URL (HTTP ${res.status}).`);
      }
      if (!res.ok) {
        if (res.status >= 500 || res.status === 429) {
          throw new Error(`TRANSIENT_HTTP_${res.status}`);
        }
        throw new Error(`Download failed with HTTP ${res.status}.`);
      }

      const rawCt = (res.headers.get('content-type') || '').toLowerCase();
      contentType = rawCt.split(';')[0].trim() || 'application/octet-stream';
      if (
        rawCt.includes('text/html') ||
        rawCt.includes('application/xhtml') ||
        rawCt.includes('text/plain') ||
        rawCt.includes('application/javascript')
      ) {
        throw new Error(
          `Rejected non-PDF response (${contentType}). Source may be an HTML error page, redirect page, or CAPTCHA.`
        );
      }

      const lenHeader = Number(res.headers.get('content-length') || '0');
      if (lenHeader > MAX_PDF_BYTES) {
        throw new Error(
          `Declared PDF size (${Math.round(lenHeader / (1024 * 1024))} MB) exceeds 25 MB limit.`
        );
      }

      downloadedBuffer = await readStreamWithLimit(res, MAX_PDF_BYTES);
      break;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.startsWith('TRANSIENT_HTTP_') ||
        /fetch failed|abort|timeout|ECONNRESET|ETIMEDOUT/i.test(msg);
      if (!isRetryable || attempt >= 2) {
        throw err instanceof Error ? err : new Error(msg);
      }
      await new Promise((r) => setTimeout(r, 900 * attempt));
    }
  }

  if (!downloadedBuffer || downloadedBuffer.length < 100) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Downloaded file is empty or too small to be a valid syllabus PDF.');
  }

  // Reject HTML / malicious script payloads masquerading as PDF
  if (looksLikeHtmlOrScript(downloadedBuffer)) {
    throw new Error('Rejected payload: file starts with HTML/XML/script content instead of PDF.');
  }

  // Strict PDF magic byte check (%PDF-)
  const magic = downloadedBuffer.subarray(0, 5).toString('ascii');
  if (magic !== '%PDF-') {
    throw new Error('Rejected payload: missing valid %PDF- file signature.');
  }

  const sha256Hash = crypto.createHash('sha256').update(downloadedBuffer).digest('hex');
  const storageFile = `${sha256Hash}.pdf`;
  const domain = normalizeHostname(finalUrl.toString());
  const trustTier = classifyDomainTrust(domain, boardId);
  const fileName = sanitizePdfFileName(finalUrl.pathname);

  // Deduplication check against existing catalog
  const duplicateDoc = curriculumStore.findDocumentByHash(sha256Hash);
  if (duplicateDoc) {
    curriculumStore.incrementCounter('duplicateSkipped', 1);
    return {
      fileName: duplicateDoc.fileName,
      storageFile: duplicateDoc.storageFile,
      fileSizeBytes: duplicateDoc.fileSizeBytes,
      sha256Hash,
      contentType: duplicateDoc.contentType,
      finalUrl: finalUrl.toString(),
      domain,
      trustTier,
      duplicate: true,
      existingDocumentId: duplicateDoc.id,
    };
  }

  fs.mkdirSync(PDF_STORAGE_DIR, { recursive: true });
  const targetPath = curriculumStore.getSafePdfPath(storageFile);
  if (!targetPath) {
    throw new Error('Failed to compute safe storage path.');
  }
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, downloadedBuffer);
  fs.renameSync(tmpPath, targetPath);

  return {
    fileName,
    storageFile,
    fileSizeBytes: downloadedBuffer.length,
    sha256Hash,
    contentType: 'application/pdf',
    finalUrl: finalUrl.toString(),
    domain,
    trustTier,
    duplicate: false,
  };
}
