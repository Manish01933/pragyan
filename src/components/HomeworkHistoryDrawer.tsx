import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { HomeworkHistoryRecord, TeachingLanguage } from '../types/classroom';

type HistoryFilter = 'all' | 'student_completed' | 'tutor_guided';

interface HomeworkHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  language: TeachingLanguage;
  records: HomeworkHistoryRecord[];
  onReplayRecord: (record: HomeworkHistoryRecord, startIndex?: number) => void;
  onResumeRecord: (record: HomeworkHistoryRecord) => void;
  onDeleteRecord: (recordId: string) => void;
  onOpenUploadHomework: () => void;
}

function formatDateLabel(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Saved';
  }
}

export function HomeworkHistoryDrawer({
  open,
  onClose,
  language,
  records,
  onReplayRecord,
  onResumeRecord,
  onDeleteRecord,
  onOpenUploadHomework,
}: HomeworkHistoryDrawerProps) {
  const isHindi = language === 'Hindi';
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!open) return null;

  const filtered = records.filter((rec) => {
    if (filter === 'all') return true;
    return rec.completionSource === filter;
  });

  const studentCount = records.filter((r) => r.completionSource === 'student_completed').length;
  const tutorCount = records.filter((r) => r.completionSource === 'tutor_guided').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Homework History"
      className="fixed inset-0 z-50 flex justify-start bg-slate-950/75 backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-r border-slate-800 bg-slate-950 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              {isHindi ? 'होमवर्क हिस्ट्री (Homework History)' : 'Homework History'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              {records.length} {isHindi ? 'सेव किए गए' : 'saved'} · {studentCount}{' '}
              {isHindi ? 'छात्र द्वारा पूर्ण' : 'Student Completed'} · {tutorCount}{' '}
              {isHindi ? 'टीचर द्वारा कराया' : 'Tutor Guided'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUploadHomework();
              }}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isHindi ? 'अपलोड करें' : 'Upload'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close homework history"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Interactive Segmented Filter Tabs */}
        <div className="border-b border-slate-800 px-5 py-3">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isHindi ? 'सभी' : 'All'} ({records.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('student_completed')}
              className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === 'student_completed'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isHindi ? 'मेरा किया हुआ' : 'Student Done'} ({studentCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('tutor_guided')}
              className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === 'tutor_guided'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isHindi ? 'टीचर द्वारा कराया' : 'Tutor Guided'} ({tutorCount})
            </button>
          </div>
        </div>

        {/* List Body */}
        <div className="flex-1 divide-y divide-slate-800/80 overflow-y-auto px-5 py-2">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <BookOpen className="h-9 w-9 text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-200">
                {isHindi ? 'अभी कोई होमवर्क सेव नहीं है' : 'No saved homework yet'}
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-400">
                {isHindi
                  ? 'जब भी आप होमवर्क या सिलेबस अपलोड करेंगे या प्रोफेसर नोवा से हल करवाएँगे, वह अपने आप यहाँ सेव हो जाएगा।'
                  : 'Whenever you upload completed homework, unsolved homework, or a syllabus, Professor Nova automatically saves all steps and board notes here.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUploadHomework();
                }}
                className="mt-4 flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Upload className="h-4 w-4" />
                <span>{isHindi ? 'अपना होमवर्क अपलोड करें' : 'Upload Your Homework'}</span>
              </button>
            </div>
          ) : (
            filtered.map((rec) => {
              const isExpanded = expandedId === rec.id;
              const isComplete = rec.status === 'completed' || rec.completedItems >= rec.totalItems;
              return (
                <article key={rec.id} className="py-4">
                  {/* Title + Clean Unboxed Metadata */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-white leading-snug">
                        {rec.title}
                      </h3>
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-400 tabular-nums">
                        <span>{rec.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {rec.completionSource === 'student_completed'
                            ? isHindi
                              ? 'छात्र द्वारा पूर्ण'
                              : 'Student Completed'
                            : rec.uploadKind === 'syllabus'
                            ? isHindi
                              ? 'सिलेबस अध्ययन'
                              : 'Syllabus Guided'
                            : isHindi
                            ? 'टीचर द्वारा कराया'
                            : 'Tutor Guided'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {rec.completedItems}/{rec.totalItems}{' '}
                          {isHindi ? 'पूर्ण' : 'done'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateLabel(rec.updatedAtMs)}</span>
                      </p>
                      <p
                        className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium ${
                          isComplete ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {isComplete ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          {isComplete
                            ? isHindi
                              ? 'पूर्ण हो चुका (Completed)'
                              : 'Completed'
                            : isHindi
                            ? 'जारी है (In Progress)'
                            : 'In Progress'}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec.id)}
                      aria-label={`Delete ${rec.title}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-900 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Teacher Summary */}
                  {rec.teacherSummary && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      {rec.teacherSummary}
                    </p>
                  )}

                  {/* Action Row */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onReplayRecord(rec, 0);
                      }}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{isHindi ? 'पाठ फिर देखें (Replay)' : 'Replay Lesson'}</span>
                    </button>

                    {!isComplete && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onResumeRecord(rec);
                        }}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-500/60 bg-sky-950/40 px-3 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-900/50 whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isHindi ? 'आगे जारी रखें' : 'Resume'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                      className="flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-3 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white whitespace-nowrap"
                    >
                      <span>
                        {isExpanded
                          ? isHindi
                            ? 'नोट्स छिपाएँ'
                            : 'Hide Steps'
                          : isHindi
                          ? 'सभी स्टेप्स व बोर्ड नोट्स'
                          : 'Steps & Board Notes'}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Expanded Sequential Steps & Board Notes */}
                  {isExpanded && (
                    <div className="mt-3 space-y-3 border-t border-slate-800/80 pt-3">
                      {rec.items.map((item, idx) => (
                        <div key={`${rec.id}-item-${idx}`} className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-white">
                              {rec.uploadKind === 'syllabus' ? `Topic ${item.index}` : `Q${item.index}`}.{' '}
                              {item.questionOrTopic}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onReplayRecord(rec, idx);
                              }}
                              className="shrink-0 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-500 hover:text-white whitespace-nowrap"
                            >
                              {isHindi ? 'बोर्ड पर देखें' : `Play #${item.index}`}
                            </button>
                          </div>

                          {/* Honest Check Verdict Line */}
                          {item.checkVerdict !== 'guided' && (
                            <p
                              className={`flex items-center gap-1.5 text-[11px] font-medium ${
                                item.checkVerdict === 'correct'
                                  ? 'text-emerald-400'
                                  : 'text-amber-300'
                              }`}
                            >
                              {item.checkVerdict === 'correct' ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span>
                                {item.checkVerdict === 'correct'
                                  ? isHindi
                                    ? 'छात्र का उत्तर सही पाया गया'
                                    : 'Student answer verified correct'
                                  : isHindi
                                  ? 'सुधार की आवश्यकता — सही हल बोर्ड पर समझाया गया'
                                  : 'Corrected on blackboard'}
                              </span>
                            </p>
                          )}

                          {item.studentAttemptSummary && (
                            <p className="text-[11px] text-slate-400">
                              {isHindi ? 'छात्र का प्रयास: ' : 'Student attempt: '}
                              {item.studentAttemptSummary}
                            </p>
                          )}

                          <p className="text-xs leading-relaxed text-slate-300">
                            {item.spokenExplanation}
                          </p>

                          {item.boardNotes.length > 0 && (
                            <ul className="space-y-0.5 pl-3 text-[11px] font-mono text-sky-300/90">
                              {item.boardNotes.map((note, nIdx) => (
                                <li key={nIdx} className="list-disc">
                                  {note}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Click-outside scrim */}
      <button
        type="button"
        aria-label="Close overlay"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
    </div>
  );
}
