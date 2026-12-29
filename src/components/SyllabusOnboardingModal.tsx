import { useEffect, useState } from 'react';
import { BookOpenCheck, CheckCircle2, GraduationCap, Loader2, ShieldCheck, X } from 'lucide-react';
import {
  DEFAULT_ACADEMIC_SESSION,
  DEFAULT_EDUCATION_BOARDS,
  STREAM_OPTIONS,
} from '../data/educationBoards';
import {
  GRADE_LEVELS,
  TEACHING_LANGUAGES,
  type ActiveSyllabusContext,
  type GradeLevel,
  type TeachingLanguage,
} from '../types/classroom';
import type {
  CurriculumBoardId,
  CurriculumDocumentRecord,
  StreamType,
} from '../types/curriculumEngine';

interface SyllabusOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  onChangeGradeLevel: (next: GradeLevel) => void;
  onChangeLanguage: (next: TeachingLanguage) => void;
  onApplySyllabusContext: (ctx: ActiveSyllabusContext) => void;
}

export function SyllabusOnboardingModal({
  open,
  onClose,
  gradeLevel,
  language,
  onChangeGradeLevel,
  onChangeLanguage,
  onApplySyllabusContext,
}: SyllabusOnboardingModalProps) {
  const [boardId, setBoardId] = useState<CurriculumBoardId>('cbse');
  const [academicYear, setAcademicYear] = useState(DEFAULT_ACADEMIC_SESSION);
  const [selectedGrade, setSelectedGrade] = useState<GradeLevel>(gradeLevel);
  const [stream, setStream] = useState<StreamType>('General');
  const [subject, setSubject] = useState('Mathematics');
  const [selectedLang, setSelectedLang] = useState<TeachingLanguage>(language);
  const [sessions, setSessions] = useState<string[]>([DEFAULT_ACADEMIC_SESSION, '2025-26']);
  const [approvedDocs, setApprovedDocs] = useState<CurriculumDocumentRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelectedGrade(gradeLevel);
    setSelectedLang(language);
    fetch('/api/curriculum/sessions')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.sessions) && d.sessions.length > 0) setSessions(d.sessions);
      })
      .catch(() => {});
  }, [open, gradeLevel, language]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    const params = new URLSearchParams({
      boardId,
      academicYear,
      className: selectedGrade,
    });
    if (subject.trim()) params.set('subject', subject.trim());
    fetch(`/api/curriculum/approved?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setApprovedDocs(Array.isArray(d.documents) ? d.documents : []);
      })
      .catch(() => setApprovedDocs([]))
      .finally(() => setLoading(false));
  }, [open, boardId, academicYear, selectedGrade, subject]);

  if (!open) return null;

  const boardObj =
    DEFAULT_EDUCATION_BOARDS.find((b) => b.id === boardId) || DEFAULT_EDUCATION_BOARDS[0];

  const handleApply = (doc?: CurriculumDocumentRecord) => {
    onChangeGradeLevel(selectedGrade);
    onChangeLanguage(selectedLang);
    const firstChapter = doc?.extracted?.chapters[0];
    onApplySyllabusContext({
      syllabusTitle:
        doc?.title || `${boardObj.shortName} ${selectedGrade} ${subject} (${academicYear})`,
      boardOrExam: `${boardObj.shortName} · ${academicYear}`,
      boardId,
      academicYear,
      stream,
      subject: doc?.subject || subject,
      chapterTitle: firstChapter?.title || 'Full Syllabus Overview',
      subtopics: firstChapter?.topics.slice(0, 6).map((t) => t.title) || [],
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Board Syllabus Selector"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-amber-500/40 bg-[#061820] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-teal-900 bg-[#07262d] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white sm:text-base">
                Select Board, Session & Verified Syllabus
              </h2>
              <p className="text-[11px] text-teal-200/80">
                Professor Nova aligns lessons strictly to your chosen board & academic session
              </p>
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-amber-300">Education Board</span>
              <select
                value={boardId}
                onChange={(e) => setBoardId(e.target.value as CurriculumBoardId)}
                className="h-9 w-full rounded-lg border border-teal-700 bg-[#04141b] px-2.5 text-white"
              >
                {DEFAULT_EDUCATION_BOARDS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.shortName} — {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-amber-300">Academic Session</span>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="h-9 w-full rounded-lg border border-teal-700 bg-[#04141b] px-2.5 text-white"
              >
                {sessions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-amber-300">Class / Level / Exam</span>
              <select
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(e.target.value as GradeLevel)}
                className="h-9 w-full rounded-lg border border-teal-700 bg-[#04141b] px-2.5 text-white"
              >
                {GRADE_LEVELS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-amber-300">Stream</span>
              <select
                value={stream}
                onChange={(e) => setStream(e.target.value as StreamType)}
                className="h-9 w-full rounded-lg border border-teal-700 bg-[#04141b] px-2.5 text-white"
              >
                {STREAM_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-amber-300">Subject</span>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Mathematics, Science, Physics..."
                className="h-9 w-full rounded-lg border border-teal-700 bg-[#04141b] px-2.5 text-white"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-amber-300">Teaching Language</span>
              <select
                value={selectedLang}
                onChange={(e) => setSelectedLang(e.target.value as TeachingLanguage)}
                className="h-9 w-full rounded-lg border border-teal-700 bg-[#04141b] px-2.5 text-white"
              >
                {TEACHING_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="rounded-xl border border-teal-800 bg-[#04141b] p-3.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Admin-Approved Official Syllabi ({approvedDocs.length})
              </h3>
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />}
            </div>

            {approvedDocs.length === 0 ? (
              <p className="mt-2 text-[11px] text-slate-300">
                No verified official PDF has been approved yet for {boardObj.shortName} ·{' '}
                {academicYear} · {selectedGrade}. You can still lock this board & session profile —
                Professor Nova will transparently guide you and automatically link verified chapters
                once an admin approves them.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {approvedDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-emerald-600/40 bg-emerald-950/20 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{doc.title}</p>
                      <p className="text-[10px] text-emerald-200">
                        Verified v{doc.version} · {doc.extracted?.chapters.length ?? 0} chapters ·{' '}
                        {doc.domain}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApply(doc)}
                      className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Load
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-teal-700 bg-[#04141b] px-4 text-xs font-semibold text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleApply(approvedDocs[0])}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              <BookOpenCheck className="h-4 w-4" /> Apply Board & Start Learning
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
