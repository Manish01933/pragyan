import { AlertTriangle, Award, BookOpen, CheckCircle2, TrendingUp, X } from 'lucide-react';
import type { StudentSyllabus, WeakTopicRecord } from '../types/classroom';

interface StudentProgressModalProps {
  open: boolean;
  onClose: () => void;
  studentName: string;
  gradeLevel: string;
  syllabi: StudentSyllabus[];
  weakTopics: WeakTopicRecord[];
  onReviseWeakTopic?: (record: WeakTopicRecord) => void;
}

export function StudentProgressModal({
  open,
  onClose,
  studentName,
  gradeLevel,
  syllabi,
  weakTopics,
  onReviseWeakTopic,
}: StudentProgressModalProps) {
  if (!open) return null;

  const allChapters = syllabi.flatMap((s) =>
    s.chapters.map((c) => ({ ...c, syllabusTitle: s.title }))
  );
  const completed = allChapters.filter((c) => c.status === 'mastered').length;
  const total = allChapters.length;
  const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;

  const scoredChapters = allChapters.filter((c) => typeof c.masteryScore === 'number');
  const avgScore =
    scoredChapters.length > 0
      ? Math.round(
          scoredChapters.reduce((sum, c) => sum + (c.masteryScore || 0), 0) / scoredChapters.length
        )
      : 0;

  const openWeak = weakTopics.filter((w) => !w.resolved);
  const resolvedWeak = weakTopics.filter((w) => w.resolved);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Student Progress Dashboard"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-amber-500/40 bg-[#061820] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-teal-900 bg-[#07262d] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white sm:text-base">
                {studentName || 'Student'} · Progress Dashboard
              </h2>
              <p className="text-[11px] text-teal-200/80">{gradeLevel} · Real chapter & assessment tracking</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-teal-700 bg-[#04141b] text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-teal-800 bg-[#04141b] p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-teal-300">
                <BookOpen className="h-3 w-3" /> Completion
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-amber-300">
                {completionPct}%
              </p>
            </div>
            <div className="rounded-xl border border-teal-800 bg-[#04141b] p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> Chapters Done
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-white">
                {completed}/{total}
              </p>
            </div>
            <div className="rounded-xl border border-teal-800 bg-[#04141b] p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-sky-300">
                <Award className="h-3 w-3" /> Avg Mastery
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-sky-200">{avgScore}%</p>
            </div>
            <div className="rounded-xl border border-rose-500/35 bg-[#04141b] p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-rose-300">
                <AlertTriangle className="h-3 w-3" /> Weak Topics
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-rose-300">
                {openWeak.length}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-teal-900 bg-[#04141b] p-3.5">
            <h3 className="text-xs font-bold text-amber-300">Syllabus Chapter Progress</h3>
            {allChapters.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">
                Add a syllabus from the Syllabus Hub to track chapter-by-chapter completion.
              </p>
            ) : (
              <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
                {allChapters.map((ch) => (
                  <div
                    key={`${ch.syllabusTitle}-${ch.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-teal-900/70 bg-[#071f26]/70 px-3 py-1.5 text-xs"
                  >
                    <span className="truncate text-white">
                      <span className="font-mono text-amber-300">Ch {ch.chapterNumber}.</span>{' '}
                      {ch.title}
                    </span>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                        ch.status === 'mastered'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-700/70 text-slate-300'
                      }`}
                    >
                      {ch.status === 'mastered' ? 'Mastered' : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-rose-500/30 bg-[#04141b] p-3.5">
            <h3 className="text-xs font-bold text-rose-300">
              Recommended Revision ({openWeak.length} pending · {resolvedWeak.length} resolved)
            </h3>
            {openWeak.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-400">
                Great job! No weak topics flagged right now.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {openWeak.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-950/25 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{w.topic}</p>
                      <p className="text-[10px] text-rose-200">
                        {w.subject} · Last score: {w.score}%
                      </p>
                    </div>
                    {onReviseWeakTopic && (
                      <button
                        type="button"
                        onClick={() => {
                          onReviseWeakTopic(w);
                          onClose();
                        }}
                        className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400"
                      >
                        Revise
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
