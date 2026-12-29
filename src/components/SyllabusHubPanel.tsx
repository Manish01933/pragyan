import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  Loader2,
  Mic,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  SYLLABUS_PRESETS,
  instantiatePresetSyllabus,
  type SyllabusBoardCategory,
} from '../data/syllabusPresets';
import type {
  GradeLevel,
  HomeworkAttachment,
  StudentSyllabus,
  SyllabusChapter,
  TeachingLanguage,
  WeakTopicRecord,
} from '../types/classroom';
import { readFileAsOptimizedAttachment } from '../lib/imageCompress';

interface SyllabusHubPanelProps {
  language: TeachingLanguage;
  gradeLevel: GradeLevel;
  userId: string;
  syllabi: StudentSyllabus[];
  activeSyllabusId: string | null;
  onSelectSyllabus: (syllabusId: string) => void;
  onAddSyllabus: (syllabus: StudentSyllabus) => void;
  onDeleteSyllabus: (syllabusId: string) => void;
  onSelectChapter: (syllabusId: string, chapterId: string) => void;
  onToggleChapterMastered: (syllabusId: string, chapterId: string) => void;
  onTeachChapter: (syllabus: StudentSyllabus, chapter: SyllabusChapter) => void;
  onStartChapterQuiz: (syllabus: StudentSyllabus, chapter: SyllabusChapter) => void;
  onStartChapterViva: (syllabus: StudentSyllabus, chapter: SyllabusChapter) => void;
  onGenerateStudySheet: (params: {
    topic: string;
    subject: string;
    subtopics?: string[];
    weakPoints?: string[];
  }) => void;
  weakTopics: WeakTopicRecord[];
  onReviseWeakTopic: (record: WeakTopicRecord) => void;
  onResolveWeakTopic: (weakTopicId: string) => void;
  busyAction: string | null;
  onOpenBoardSelector?: () => void;
  onOpenProgress?: () => void;
}

export function SyllabusHubPanel({
  language,
  gradeLevel,
  userId,
  syllabi,
  activeSyllabusId,
  onSelectSyllabus,
  onAddSyllabus,
  onDeleteSyllabus,
  onSelectChapter,
  onToggleChapterMastered,
  onTeachChapter,
  onStartChapterQuiz,
  onStartChapterViva,
  onGenerateStudySheet,
  weakTopics,
  onReviseWeakTopic,
  onResolveWeakTopic,
  busyAction,
  onOpenBoardSelector,
  onOpenProgress,
}: SyllabusHubPanelProps) {
  const isHi = language === 'Hindi';
  const [subTab, setSubTab] = useState<'roadmap' | 'import' | 'weak'>(
    syllabi.length > 0 ? 'roadmap' : 'import'
  );
  const [boardFilter, setBoardFilter] = useState<'ALL' | SyllabusBoardCategory>('ALL');
  const [customTitle, setCustomTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [attachment, setAttachment] = useState<HomeworkAttachment | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseElapsedSec, setParseElapsedSec] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!parsing) {
      setParseElapsedSec(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setParseElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [parsing]);

  const filteredPresets =
    boardFilter === 'ALL'
      ? SYLLABUS_PRESETS
      : SYLLABUS_PRESETS.filter((p) => p.boardCategory === boardFilter);

  const activeSyllabus =
    syllabi.find((s) => s.id === activeSyllabusId) || syllabi[0] || null;
  const unresolvedWeak = weakTopics.filter((w) => !w.resolved);

  const completedCount = activeSyllabus
    ? activeSyllabus.chapters.filter((c) => c.status === 'mastered').length
    : 0;
  const totalChapters = activeSyllabus ? activeSyllabus.chapters.length : 0;
  const completionPct =
    totalChapters > 0 ? Math.round((completedCount / totalChapters) * 100) : 0;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setParseError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setParseError(
        isHi
          ? 'फ़ाइल 10 MB से बड़ी है। कृपया छोटी फ़ोटो या PDF अपलोड करें।'
          : 'File exceeds 10 MB. Please upload a smaller syllabus photo or PDF.'
      );
      return;
    }
    const lowerName = (file.name || '').toLowerCase();
    const isValid =
      file.type.startsWith('image/') ||
      file.type === 'application/pdf' ||
      file.type === 'application/x-pdf' ||
      /\.(pdf|png|jpe?g|webp|heic|heif)$/i.test(lowerName);
    if (!isValid) {
      setParseError(
        isHi
          ? 'कृपया केवल सिलेबस फ़ोटो (JPG/PNG) या PDF फ़ाइल अपलोड करें।'
          : 'Please upload a syllabus image (JPG/PNG/WebP) or PDF file.'
      );
      return;
    }
    void readFileAsOptimizedAttachment(file, { maxDim: 1080, quality: 0.76 })
      .then(({ attachment: optAttachment }) => {
        setAttachment(optAttachment);
      })
      .catch(() => setParseError('Could not read uploaded file.'));
  };

  const handleParseSyllabus = async () => {
    if (!rawText.trim() && !attachment) return;
    setParsing(true);
    setParseError(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 35000);
    try {
      const res = await fetch('/api/tutor/parse-syllabus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          rawText: rawText.trim() || undefined,
          attachment: attachment || undefined,
          customTitle: customTitle.trim() || undefined,
          gradeLevel,
          language,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to parse syllabus.');
      }
      const parsed = (await res.json()) as {
        title: string;
        boardOrExam: string;
        subject: string;
        chapters: SyllabusChapter[];
      };
      const now = Date.now();
      const created: StudentSyllabus = {
        id: `syl_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        userId,
        title: parsed.title,
        boardOrExam: parsed.boardOrExam,
        subject: parsed.subject,
        gradeLevel,
        chapters: parsed.chapters,
        activeChapterId: parsed.chapters[0]?.id,
        createdAtMs: now,
        updatedAtMs: now,
      };
      onAddSyllabus(created);
      setCustomTitle('');
      setRawText('');
      setAttachment(null);
      setSubTab('roadmap');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setParseError(
          isHi
            ? 'सिलेबस पढ़ने में बहुत समय लग गया। कृपया छोटी/साफ़ फ़ोटो या PDF अपलोड करके फिर कोशिश करें।'
            : 'Reading this syllabus took too long. Please retry with a smaller or clearer photo/PDF.'
        );
      } else {
        setParseError(err instanceof Error ? err.message : 'Syllabus parsing failed.');
      }
    } finally {
      window.clearTimeout(timeoutId);
      setParsing(false);
    }
  };

  return (
    <div className="space-y-4">
      {(onOpenBoardSelector || onOpenProgress) && (
        <div className="grid grid-cols-2 gap-1.5">
          {onOpenBoardSelector && (
            <button
              type="button"
              onClick={onOpenBoardSelector}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>{isHi ? 'बोर्ड व सेशन चुनें' : 'Board & Session'}</span>
            </button>
          )}
          {onOpenProgress && (
            <button
              type="button"
              onClick={onOpenProgress}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-teal-700 bg-[#07262d] px-2.5 text-[11px] font-semibold text-teal-100 hover:border-amber-400"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-amber-300" />
              <span>{isHi ? 'मेरी प्रगति' : 'My Progress'}</span>
            </button>
          )}
        </div>
      )}

      {/* Sub-Navigation */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
        <button
          type="button"
          onClick={() => setSubTab('roadmap')}
          className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'roadmap'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          {isHi ? 'रोडमैप' : 'Roadmap'} ({syllabi.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('import')}
          className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'import'
              ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <Plus className="h-3 w-3" />
            {isHi ? 'सिलेबस जोड़ें' : 'Add Syllabus'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('weak')}
          className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'weak'
              ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          {isHi ? 'कमज़ोर विषय' : 'Weak Topics'} ({unresolvedWeak.length})
        </button>
      </div>

      {/* TAB 1: CHAPTER ROADMAP */}
      {subTab === 'roadmap' && (
        <div className="space-y-4">
          {!activeSyllabus ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 text-center">
              <GraduationCap className="mx-auto h-8 w-8 text-sky-400" />
              <h3 className="mt-2 font-display text-sm font-semibold text-white">
                {isHi ? 'अपना पूरा सिलेबस जोड़ें' : 'Add Your School or Exam Syllabus'}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                {isHi
                  ? 'CBSE, ICSE, PSEB, HBSE, IGCSE, IB, State Board या NDA/JEE/NEET प्रीसेट चुनें — या अपना सिलेबस फ़ोटो/PDF अपलोड करें।'
                  : 'Pick a 1-click CBSE, ICSE, PSEB, HBSE, IGCSE, IB, State Board, or Exam preset — or upload your own photo/PDF syllabus.'}
              </p>
              <button
                type="button"
                onClick={() => setSubTab('import')}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" />
                {isHi ? 'सिलेबस जोड़ें / Preset चुनें' : 'Import or Choose Syllabus'}
              </button>
            </div>
          ) : (
            <>
              {/* Saved Syllabus Selector */}
              {syllabi.length > 1 && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Select Active Syllabus"
                    value={activeSyllabus.id}
                    onChange={(e) => onSelectSyllabus(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-white focus:border-sky-400 focus:outline-none"
                  >
                    {syllabi.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.chapters.length} ch)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onDeleteSyllabus(activeSyllabus.id)}
                    aria-label="Delete syllabus"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:border-rose-500/60 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Active Syllabus Progress Summary */}
              <div className="rounded-xl border border-sky-800/50 bg-slate-900/95 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-sky-400">
                      {activeSyllabus.boardOrExam} · {activeSyllabus.gradeLevel}
                    </div>
                    <h3 className="mt-0.5 font-display text-sm font-semibold text-white">
                      {activeSyllabus.title}
                    </h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-bold tabular-nums text-emerald-400">
                      {completionPct}%
                    </div>
                    <div className="font-mono text-[10px] tabular-nums text-slate-400">
                      {completedCount}/{totalChapters} {isHi ? 'पूर्ण' : 'done'}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  {isHi
                    ? 'प्रोफेसर नोवा चुने गए सक्रिय अध्याय के अनुसार ही जवाब, क्विज़ और मौखिक परीक्षा तैयार करते हैं।'
                    : 'Professor Nova automatically aligns live talk, board lessons, quizzes, and Viva to your active chapter.'}
                </p>
              </div>

              {/* Chapter-by-Chapter Roadmap Cards */}
              <div className="space-y-2.5">
                {activeSyllabus.chapters.map((chapter) => {
                  const isActive = activeSyllabus.activeChapterId === chapter.id;
                  const statusTone =
                    chapter.status === 'mastered'
                      ? 'border-emerald-600/60 bg-emerald-950/25'
                      : chapter.status === 'needs_revision'
                      ? 'border-rose-500/60 bg-rose-950/20'
                      : isActive
                      ? 'border-sky-500/70 bg-sky-950/25'
                      : 'border-slate-800 bg-slate-900/90';

                  return (
                    <div
                      key={chapter.id}
                      onClick={() => onSelectChapter(activeSyllabus.id, chapter.id)}
                      className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${statusTone}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-mono font-semibold text-amber-300">
                              Ch {chapter.chapterNumber}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-400">{chapter.unit}</span>
                            {typeof chapter.masteryScore === 'number' && (
                              <span className="font-mono font-semibold tabular-nums text-emerald-300">
                                · {chapter.masteryScore}%
                              </span>
                            )}
                          </div>
                          <h4 className="mt-1 font-display text-sm font-semibold text-white">
                            {chapter.title}
                          </h4>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleChapterMastered(activeSyllabus.id, chapter.id);
                          }}
                          title={isHi ? 'पूर्ण चिह्नित करें' : 'Toggle chapter mastered'}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                            chapter.status === 'mastered'
                              ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                              : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-emerald-500 hover:text-emerald-300'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                      </div>

                      {chapter.subtopics.length > 0 && (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                          {chapter.subtopics.join(' · ')}
                        </p>
                      )}

                      {/* 4 Tutor Actions */}
                      <div
                        className="mt-3 grid grid-cols-2 gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => onTeachChapter(activeSyllabus, chapter)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>{isHi ? 'बोर्ड पर पढ़ाएँ' : 'Teach Chapter'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => onStartChapterQuiz(activeSyllabus, chapter)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/60 bg-amber-500/15 px-2.5 py-2 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          <span>{isHi ? 'ब्लैकबोर्ड क्विज़' : 'Board Quiz'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => onStartChapterViva(activeSyllabus, chapter)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-500/15 px-2.5 py-2 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          <Mic className="h-3.5 w-3.5" />
                          <span>{isHi ? 'मौखिक Viva' : 'Voice Viva'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() =>
                            onGenerateStudySheet({
                              topic: chapter.title,
                              subject: `${activeSyllabus.subject} (${chapter.unit})`,
                              subtopics: chapter.subtopics,
                            })
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-[11px] font-semibold text-slate-200 hover:border-sky-400 hover:text-white disabled:opacity-50"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5 text-sky-400" />
                          <span>{isHi ? 'प्रिंट नोट्स' : 'Study Notes'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: IMPORT SYLLABUS (Presets + Paste Text + Photo/PDF Scan) */}
      {subTab === 'import' && (
        <div className="space-y-5">
          {/* 1-Click Indian & International Board / Exam Presets */}
          <section className="space-y-3 border-b border-slate-800 pb-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-amber-300">
                {isHi ? '1-क्लिक बोर्ड व परीक्षा प्रीसेट' : '1-Click Board & Exam Presets'}
              </h3>
              <BookMarked className="h-4 w-4 text-amber-400" />
            </div>

            {/* Interactive Board Filter Buttons */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'ALL', label: isHi ? 'सभी' : 'All' },
                  { id: 'CBSE', label: 'CBSE' },
                  { id: 'ICSE', label: 'ICSE' },
                  { id: 'PSEB', label: 'PSEB' },
                  { id: 'HBSE', label: 'HBSE' },
                  { id: 'IGCSE', label: 'IGCSE' },
                  { id: 'IB', label: 'IB' },
                  { id: 'State', label: 'State' },
                  { id: 'Exams', label: 'JEE/NEET/UPSC' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBoardFilter(tab.id)}
                  className={`min-h-[30px] rounded-md px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    boardFilter === tab.id
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filteredPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    const created = instantiatePresetSyllabus(preset, userId);
                    onAddSyllabus(created);
                    setSubTab('roadmap');
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-left transition-colors hover:border-sky-500/70 hover:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      {isHi ? preset.titleHi : preset.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {preset.boardOrExam} · {preset.gradeLevel} · {preset.chapters.length}{' '}
                      {isHi ? 'अध्याय' : 'chapters'}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-sky-300">
                    {preset.badge}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Custom Text / Photo / PDF Syllabus Import */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              {isHi
                ? 'अपना खुद का सिलेबस पेस्ट करें या फ़ोटो/PDF अपलोड करें'
                : 'Paste Syllabus Text or Upload Photo / PDF'}
            </h3>

            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              maxLength={90}
              placeholder={
                isHi
                  ? 'सिलेबस का नाम (उदा. कक्षा 10 विज्ञान 2026)'
                  : 'Syllabus title (e.g., Class 10 Science Term 1)'
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />

            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                isHi
                  ? 'अपने सभी अध्यायों के नाम यहाँ पेस्ट करें...\n1. प्रकाश का परावर्तन व अपवर्तन\n2. विद्युत धारा और ओम का नियम\n3. भारतीय अंतरिक्ष कार्यक्रम (ISRO)...'
                  : 'Paste your syllabus chapters or topics here...\nUnit 1: Force, Pressure & Friction\nUnit 2: Chemical Reactions & Balancing\nUnit 3: Indian Satellites & BrahMos...'
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-400 hover:text-white"
              >
                <Upload className="h-3.5 w-3.5 text-sky-400" />
                <span>
                  {attachment
                    ? isHi
                      ? 'फ़ोटो/PDF बदलें'
                      : 'Change Photo/PDF'
                    : isHi
                    ? 'सिलेबस फ़ोटो / PDF अपलोड'
                    : 'Upload Syllabus Photo/PDF'}
                </span>
              </button>
              {attachment && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-950/40 px-2.5 py-1.5 text-[11px] text-sky-200">
                  <span className="max-w-[140px] truncate">{attachment.fileName}</span>
                  <span className="shrink-0 text-emerald-300">
                    {Math.max(1, Math.round((attachment.base64Data.length * 0.75) / 1024))} KB
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    ×
                  </button>
                </span>
              )}
            </div>

            {parseError && <p className="text-xs text-rose-300">{parseError}</p>}

            <button
              type="button"
              disabled={parsing || (!rawText.trim() && !attachment)}
              onClick={() => void handleParseSyllabus()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-45"
            >
              {parsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {isHi
                      ? `फ़ोटो तैयार — AI अध्याय पढ़ रहा है...${parseElapsedSec > 0 ? ` (${parseElapsedSec}s)` : ''}`
                      : `Photo ready — AI reading chapters...${parseElapsedSec > 0 ? ` (${parseElapsedSec}s)` : ''}`}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {isHi ? 'AI से अध्याय रोडमैप बनाएँ' : 'Extract & Build Chapter Roadmap'}
                  </span>
                </>
              )}
            </button>
          </section>
        </div>
      )}

      {/* TAB 3: SMART WEAK-TOPIC DETECTOR & REVISION QUEUE */}
      {subTab === 'weak' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              <span>
                {isHi
                  ? 'स्मार्ट कमज़ोर-विषय डिटेक्टर (Smart Weak-Topic Detector)'
                  : 'Smart Weak-Topic Detector & Booster Queue'}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              {isHi
                ? 'क्विज़ या मौखिक परीक्षा (Viva) में 70% से कम अंक आने वाले विषय यहाँ अपने आप जुड़ जाते हैं ताकि प्रोफेसर नोवा उन्हें दोबारा आसान तरीके से सिखा सकें।'
                : 'Concepts where you score under 70% in quizzes or Viva automatically appear here for targeted 1-click remedial teaching and custom revision sheets.'}
            </p>
          </div>

          {weakTopics.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 text-center text-xs text-slate-400">
              {isHi
                ? 'अभी कोई कमज़ोर विषय दर्ज नहीं है! ब्लैकबोर्ड क्विज़ या मौखिक Viva दें ताकि प्रोफेसर नोवा आपकी ताकत और कमज़ोरी ट्रैक कर सकें।'
                : 'No weak topics detected yet! Take a Blackboard Quiz or Voice Viva so Professor Nova can pinpoint concepts to strengthen.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {weakTopics.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    item.resolved
                      ? 'border-emerald-700/50 bg-emerald-950/20 opacity-80'
                      : 'border-rose-600/40 bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-semibold text-slate-300">{item.subject}</span>
                        <span className="text-slate-600">·</span>
                        <span className="font-mono uppercase text-slate-400">{item.source}</span>
                        <span className="font-mono font-semibold tabular-nums text-rose-300">
                          {item.score}%
                        </span>
                      </div>
                      <h4 className="mt-1 font-display text-sm font-semibold text-white">
                        {item.topic}
                      </h4>
                    </div>
                    {item.resolved && (
                      <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        {isHi ? 'सुधार पूर्ण' : 'Mastered'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{item.reason}</p>

                  {!item.resolved && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => onReviseWeakTopic(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{isHi ? 'नोवा से दोबारा समझें' : 'Fix with Nova'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                          onGenerateStudySheet({
                            topic: item.topic,
                            subject: item.subject,
                            weakPoints: [item.reason],
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-sky-400"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-sky-400" />
                        <span>{isHi ? 'रिवीजन शीट' : 'Revision Notes'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveWeakTopic(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/50 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isHi ? 'समझ आ गया' : 'Mark Fixed'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
