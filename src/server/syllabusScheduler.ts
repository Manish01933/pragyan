import type {
  DiscoveryJobLog,
  SchedulerTarget,
} from '../types/curriculumEngine.ts';
import { curriculumStore } from './curriculumStore.ts';
import { discoverOfficialSyllabi } from './syllabusDiscovery.ts';
import { extractSyllabusFromDocument } from './syllabusExtractor.ts';
import { downloadAndStoreVerifiedPdf } from './syllabusPdfService.ts';

let schedulerTimer: NodeJS.Timeout | null = null;
let pipelineRunning = false;

export function isDiscoveryPipelineRunning(): boolean {
  return pipelineRunning;
}

export async function runPipelineForTarget(
  target: SchedulerTarget,
  triggeredBy: 'manual' | 'scheduled',
  maxPdfs = 2
): Promise<DiscoveryJobLog> {
  const jobId = `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const log: DiscoveryJobLog = {
    id: jobId,
    triggeredBy,
    boardId: target.boardId,
    academicYear: target.academicYear,
    className: target.className,
    subject: target.subject,
    curriculumType: target.curriculumType,
    status: 'running',
    sourcesChecked: 0,
    foundCount: 0,
    downloadedCount: 0,
    duplicateCount: 0,
    extractedCount: 0,
    errors: [],
    startedAt: new Date().toISOString(),
  };
  curriculumStore.recordJobLog(log);

  try {
    const discovery = await discoverOfficialSyllabi({
      boardId: target.boardId,
      academicYear: target.academicYear,
      className: target.className,
      subject: target.subject,
      curriculumType: target.curriculumType,
    });

    log.sourcesChecked = discovery.sourcesChecked;
    log.foundCount = discovery.candidates.length;

    // Prioritize direct official PDF links
    const pdfCandidates = discovery.candidates
      .filter((c) => c.isPdfCandidate && c.trustTier !== 'external')
      .slice(0, maxPdfs);

    for (const candidate of pdfCandidates) {
      try {
        const dl = await downloadAndStoreVerifiedPdf(candidate.url, target.boardId);
        if (dl.duplicate && dl.existingDocumentId) {
          log.duplicateCount += 1;
          curriculumStore.linkCandidateToDocument(candidate.url, dl.existingDocumentId);
          continue;
        }

        const version = curriculumStore.getNextVersionForSlot({
          boardId: target.boardId,
          academicYear: target.academicYear,
          className: target.className,
          subject: target.subject,
          curriculumType: target.curriculumType,
        });

        const nowIso = new Date().toISOString();
        const docId = `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        curriculumStore.upsertDocument({
          id: docId,
          boardId: target.boardId,
          boardName: candidate.boardName,
          academicYear: target.academicYear,
          className: target.className,
          stream: candidate.stream,
          subject: target.subject,
          curriculumType: target.curriculumType,
          version,
          title: candidate.title || dl.fileName,
          sourceUrl: dl.finalUrl,
          sourcePageUrl: candidate.sourcePageUrl,
          domain: dl.domain,
          trustTier: dl.trustTier,
          fileName: dl.fileName,
          storageFile: dl.storageFile,
          fileSizeBytes: dl.fileSizeBytes,
          sha256Hash: dl.sha256Hash,
          contentType: dl.contentType,
          downloadedAt: nowIso,
          downloadAttempts: 1,
          approvalStatus: 'downloaded',
          missingAlerts: [],
          isPublicOfficial: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        curriculumStore.linkCandidateToDocument(candidate.url, docId);
        log.downloadedCount += 1;

        await extractSyllabusFromDocument(docId);
        log.extractedCount += 1;
      } catch (dlErr) {
        const msg = dlErr instanceof Error ? dlErr.message : String(dlErr);
        log.errors.push(`${candidate.domain}: ${msg}`);
        curriculumStore.incrementCounter('failedDownloads', 1);
      }
    }

    log.status = 'completed';
    log.finishedAt = new Date().toISOString();
    curriculumStore.recordJobLog(log);
    return log;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.status = 'failed';
    log.errors.push(msg);
    log.finishedAt = new Date().toISOString();
    curriculumStore.recordJobLog(log);
    curriculumStore.addNotification({
      kind: 'download_failed',
      title: `Discovery Job Failed: ${target.boardId.toUpperCase()} ${target.subject}`,
      message: msg,
      boardId: target.boardId,
      academicYear: target.academicYear,
    });
    return log;
  }
}

export async function runDiscoveryPipeline(options: {
  triggeredBy: 'manual' | 'scheduled';
  targets?: SchedulerTarget[];
}): Promise<{ logs: DiscoveryJobLog[]; skipped?: boolean }> {
  if (pipelineRunning) {
    return { logs: [], skipped: true };
  }
  pipelineRunning = true;
  const logs: DiscoveryJobLog[] = [];
  try {
    const config = curriculumStore.getSchedulerConfig();
    const list = options.targets && options.targets.length > 0 ? options.targets : config.targets;
    for (const target of list.slice(0, 6)) {
      const log = await runPipelineForTarget(target, options.triggeredBy, 2);
      logs.push(log);
    }
    const now = new Date();
    const next = new Date(now.getTime() + config.intervalHours * 60 * 60 * 1000);
    curriculumStore.updateSchedulerConfig({
      lastRunAt: now.toISOString(),
      nextScheduledRunAt: config.enabled ? next.toISOString() : undefined,
    });
  } finally {
    pipelineRunning = false;
  }
  return { logs };
}

export function refreshSchedulerTimer() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  const config = curriculumStore.getSchedulerConfig();
  if (!config.enabled) {
    if (config.nextScheduledRunAt) {
      curriculumStore.updateSchedulerConfig({ nextScheduledRunAt: undefined });
    }
    return;
  }

  const intervalMs = Math.max(1, config.intervalHours) * 60 * 60 * 1000;
  const nextRun = new Date(Date.now() + intervalMs).toISOString();
  curriculumStore.updateSchedulerConfig({ nextScheduledRunAt: nextRun });

  schedulerTimer = setInterval(() => {
    runDiscoveryPipeline({ triggeredBy: 'scheduled' }).catch((err) => {
      console.error('[syllabusScheduler] scheduled run failed:', err);
    });
  }, intervalMs);

  // Never keep Node process alive strictly for background timer
  schedulerTimer.unref?.();
}

export function startCurriculumScheduler() {
  refreshSchedulerTimer();
}
