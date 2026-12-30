import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  Loader2,
  RotateCcw,
  Sparkles,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import { downloadMockScorecardHtml } from '../lib/govtReportExport';
import type {
  GovtMistakeItem,
  GovtMockHistoryItem,
  GovtMockQuestion,
} from '../data/govtExams';
import type { StartGovtMockPayload } from './GovtExamPrepPanel';
import type { GradeLevel, TeachingLanguage } from '../types/classroom';

interface GovtMockTestModalProps {
  open: boolean;
  config: StartGovtMockPayload | null;
  language: TeachingLanguage;
  gradeLevel: GradeLevel;
  onClose: () => void;
  onComplete: (
    result: GovtMockHistoryItem,
    wrongTopics: string[],
    wrongQuestions: GovtMistakeItem[]
  ) => void;
  onSaveMistake?: (item: GovtMistakeItem) => void;
  onAskTeacherOnBoard: (prompt: string) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function GovtMockTestModal({
  open,
  config,
  language,
  gradeLevel,
  onClose,
  onComplete,
  onSaveMistake,
  onAskTeacherOnBoard,
}: GovtMockTestModalProps) {
  const isHi = language === 'Hindi';

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [questions, setQuestions] = useState<GovtMockQuestion[]>([]);
  const [testTitle, setTestTitle] = useState('');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [bookmarked, setBookmarked] = useState<Record<string, boolean>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [hasReportedComplete, setHasReportedComplete] = useState(false);

  const loadMockTest = useCallback(async () => {
    if (!config) return;
    setLoading(true);
    setErrorMsg(null);
    setQuestions([]);
    setAnswers({});
    setFlagged({});
    setBookmarked({});
    setCurrentIdx(0);
    setSubmitted(false);
    setHasReportedComplete(false);
    setRemainingSec(config.durationSec);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 35000);
    try {
      const res = await fetch('/api/tutor/govt-mock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          examName: config.examName,
          subjectLabel: config.subjectLabel,
          topic: config.topic,
          count: config.questionCount,
          difficulty: config.difficulty,
          gradeLevel,
          language,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        title?: string;
        questions?: GovtMockQuestion[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || 'Could not generate mock test questions.');
      }
      setTestTitle(data.title || `${config.examName} Mock Test`);
      setQuestions(data.questions);
      setRemainingSec(config.durationSec);
    } catch (err) {
      setErrorMsg(
        err instanceof DOMException && err.name === 'AbortError'
          ? isHi
            ? 'मॉक टेस्ट बनने में समय ज़्यादा लग गया। कृपया दोबारा कोशिश करें।'
            : 'Mock test generation timed out. Please retry.'
          : err instanceof Error
          ? err.message
          : 'Could not load mock test.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }, [config, gradeLevel, isHi, language]);

  useEffect(() => {
    if (open && config) {
      void loadMockTest();
    }
  }, [open, config, loadMockTest]);

  // Countdown timer
  useEffect(() => {
    if (!open || loading || submitted || questions.length === 0) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setSubmitted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, loading, submitted, questions.length]);

  const summary = useMemo(() => {
    if (!config || questions.length === 0) {
      return { correct: 0, wrong: 0, skipped: 0, netScore: 0, maxScore: 0, accuracyPct: 0 };
    }
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    for (const q of questions) {
      const picked = answers[q.id];
      if (picked === undefined) {
        skipped++;
      } else if (picked === q.correctIndex) {
        correct++;
      } else {
        wrong++;
      }
    }
    const maxScore = Number((questions.length * config.marksPerCorrect).toFixed(2));
    const rawScore = correct * config.marksPerCorrect - wrong * config.negativeMark;
    const netScore = Number(rawScore.toFixed(2));
    const attempted = correct + wrong;
    const accuracyPct = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    return { correct, wrong, skipped, netScore, maxScore, accuracyPct };
  }, [answers, config, questions]);

  // Save result, send weak topics & auto-capture wrong questions into Mistake Book once when submitted
  useEffect(() => {
    if (!submitted || hasReportedComplete || !config || questions.length === 0) return;
    setHasReportedComplete(true);
    const wrongList = questions.filter(
      (q) => answers[q.id] !== undefined && answers[q.id] !== q.correctIndex
    );
    const wrongTags = Array.from(
      new Set(wrongList.map((q) => q.subjectTag || config.subjectLabel))
    ).slice(0, 10);
    const now = Date.now();
    const wrongQuestions: GovtMistakeItem[] = wrongList.slice(0, 15).map((q, idx) => ({
      id: `mk_${now}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      examName: config.examName,
      subjectTag: q.subjectTag || config.subjectLabel,
      question: q.question,
      choices: q.choices,
      correctIndex: q.correctIndex,
      userPickedIndex: answers[q.id],
      explanation: q.explanation,
      shortcutTrick: q.shortcutTrick,
      savedAtMs: now,
      mastered: false,
    }));
    if (wrongList.length > 0) {
      const nextBm: Record<string, boolean> = {};
      for (const q of wrongList) nextBm[q.id] = true;
      setBookmarked((prev) => ({ ...prev, ...nextBm }));
    }
    onComplete(
      {
        id: `mock_${now}_${Math.random().toString(36).slice(2, 6)}`,
        examName: config.examName,
        subjectLabel: config.subjectLabel,
        totalQuestions: questions.length,
        correct: summary.correct,
        wrong: summary.wrong,
        skipped: summary.skipped,
        netScore: summary.netScore,
        maxScore: summary.maxScore,
        accuracyPct: summary.accuracyPct,
        wrongTags,
        completedAtMs: now,
      },
      wrongTags,
      wrongQuestions
    );
  }, [answers, config, hasReportedComplete, onComplete, questions, submitted, summary]);

  if (!open || !config) return null;

  const currentQ = questions[currentIdx];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Government Exam Timed Mock Test"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-2 backdrop-blur-sm sm:p-5"
    >
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-white">
              {testTitle || `${config.examName} Mock Test`}
            </h2>
            <p className="truncate text-[11px] text-slate-400">
              {config.subjectLabel} · +{config.marksPerCorrect} / -{config.negativeMark}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!submitted && questions.length > 0 && (
              <div
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${
                  remainingSec <= 60
                    ? 'border-rose-500/70 bg-rose-500/20 text-rose-200'
                    : 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                <span>{formatClock(remainingSec)}</span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close mock test"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
              <p className="text-sm font-semibold text-white">
                {isHi
                  ? `${config.examName} के पैटर्न पर मॉक टेस्ट तैयार हो रहा है...`
                  : `Preparing ${config.examName} pattern mock test...`}
              </p>
              <p className="text-xs text-slate-400">
                {config.questionCount} questions · {config.difficulty} level
              </p>
            </div>
          ) : errorMsg ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-center">
              <AlertCircle className="h-8 w-8 text-rose-400" />
              <p className="text-sm text-rose-200">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void loadMockTest()}
                className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isHi ? 'दोबारा कोशिश करें' : 'Retry'}</span>
              </button>
            </div>
          ) : submitted ? (
            /* Scorecard & Solution Review */
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-500/40 bg-gradient-to-br from-amber-950/35 via-slate-900 to-slate-950 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="h-6 w-6 text-amber-400" />
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        {isHi ? 'मॉक टेस्ट परिणाम (Scorecard)' : 'Mock Test Scorecard'}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        +{config.marksPerCorrect} / -{config.negativeMark} marking
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-2xl font-extrabold text-amber-300">
                      {summary.netScore}
                      <span className="text-sm font-normal text-slate-400"> / {summary.maxScore}</span>
                    </div>
                    <div className="text-xs font-semibold text-emerald-300">
                      {summary.accuracyPct}% {isHi ? 'सटीकता' : 'Accuracy'}
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-emerald-500/15 py-2 text-emerald-200">
                    <div className="font-mono text-base font-bold">{summary.correct}</div>
                    <div>{isHi ? 'सही' : 'Correct'}</div>
                  </div>
                  <div className="rounded-lg bg-rose-500/15 py-2 text-rose-200">
                    <div className="font-mono text-base font-bold">{summary.wrong}</div>
                    <div>{isHi ? 'गलत' : 'Wrong'}</div>
                  </div>
                  <div className="rounded-lg bg-slate-800 py-2 text-slate-300">
                    <div className="font-mono text-base font-bold">{summary.skipped}</div>
                    <div>{isHi ? 'छोड़े गए' : 'Skipped'}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {questions.map((q, idx) => {
                  const picked = answers[q.id];
                  const isCorrect = picked === q.correctIndex;
                  const isSkipped = picked === undefined;
                  return (
                    <div
                      key={q.id}
                      className={`rounded-xl border p-3 ${
                        isSkipped
                          ? 'border-slate-800 bg-slate-900/60'
                          : isCorrect
                          ? 'border-emerald-500/40 bg-emerald-950/15'
                          : 'border-rose-500/40 bg-rose-950/15'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-white">
                          Q{idx + 1}. {q.question}
                        </p>
                        {isSkipped ? (
                          <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                            {isHi ? 'छोड़ा' : 'Skipped'}
                          </span>
                        ) : isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                        )}
                      </div>
                      <div className="mt-2 space-y-1 text-[11px]">
                        <p className="text-emerald-300">
                          {isHi ? 'सही उत्तर: ' : 'Correct: '}
                          <strong>{q.choices[q.correctIndex]}</strong>
                        </p>
                        {!isCorrect && !isSkipped && (
                          <p className="text-rose-300">
                            {isHi ? 'आपका उत्तर: ' : 'Your Answer: '}
                            {q.choices[picked]}
                          </p>
                        )}
                        <p className="text-slate-300">{q.explanation}</p>
                        {q.shortcutTrick && (
                          <p className="rounded bg-amber-500/10 px-2 py-1 text-amber-200">
                            <Sparkles className="mr-1 inline h-3 w-3" />
                            <strong>{isHi ? 'Short Trick: ' : 'Trick: '}</strong>
                            {q.shortcutTrick}
                          </p>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {!isCorrect && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onAskTeacherOnBoard(
                                isHi
                                  ? `${config.examName} के इस प्रश्न को ब्लैकबोर्ड पर शॉर्ट ट्रिक के साथ विस्तार से समझाइए: "${q.question}" (सही उत्तर: ${q.choices[q.correctIndex]})`
                                  : `Explain this ${config.examName} question step-by-step on the blackboard with the fastest shortcut trick: "${q.question}" (Correct answer: ${q.choices[q.correctIndex]})`
                              );
                            }}
                            className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                          >
                            {isHi ? 'बोर्ड पर टीचर से समझें' : 'Ask Professor Nova on Board'}
                          </button>
                        )}
                        {onSaveMistake && (
                          <button
                            type="button"
                            disabled={Boolean(bookmarked[q.id])}
                            onClick={() => {
                              setBookmarked((prev) => ({ ...prev, [q.id]: true }));
                              onSaveMistake({
                                id: `mk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                examName: config.examName,
                                subjectTag: q.subjectTag || config.subjectLabel,
                                question: q.question,
                                choices: q.choices,
                                correctIndex: q.correctIndex,
                                userPickedIndex: picked,
                                explanation: q.explanation,
                                shortcutTrick: q.shortcutTrick,
                                savedAtMs: Date.now(),
                                mastered: false,
                              });
                            }}
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                              bookmarked[q.id]
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                                : 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                            }`}
                          >
                            {bookmarked[q.id] ? (
                              <>
                                <BookmarkCheck className="h-3 w-3" />
                                <span>{isHi ? 'Mistake Book में सेव' : 'Saved'}</span>
                              </>
                            ) : (
                              <>
                                <Bookmark className="h-3 w-3" />
                                <span>{isHi ? 'रिवीज़न के लिए सेव' : 'Save for Revision'}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : currentQ ? (
            /* Active Exam Screen */
            <div className="space-y-4">
              {/* Question Palette */}
              <div className="flex flex-wrap gap-1.5">
                {questions.map((q, idx) => {
                  const isAns = answers[q.id] !== undefined;
                  const isFlag = Boolean(flagged[q.id]);
                  const isCur = idx === currentIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-7 min-w-[28px] rounded-md border font-mono text-[11px] font-bold transition-colors ${
                        isCur
                          ? 'border-white bg-amber-500 text-slate-950'
                          : isFlag
                          ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                          : isAns
                          ? 'border-emerald-500/60 bg-emerald-500/25 text-emerald-200'
                          : 'border-slate-800 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
                <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    Q{currentIdx + 1} / {questions.length} · {currentQ.subjectTag}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFlagged((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))
                    }
                    className={`flex items-center gap-1 rounded px-2 py-0.5 font-medium ${
                      flagged[currentQ.id]
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Flag className="h-3 w-3" />
                    <span>{isHi ? 'मार्क करें' : 'Review'}</span>
                  </button>
                </div>

                <p className="text-sm font-semibold leading-relaxed text-white">
                  {currentQ.question}
                </p>

                <div className="mt-4 space-y-2">
                  {currentQ.choices.map((choice, cIdx) => {
                    const selected = answers[currentQ.id] === cIdx;
                    const letter = String.fromCharCode(65 + cIdx);
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [currentQ.id]: cIdx }))
                        }
                        className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors sm:text-sm ${
                          selected
                            ? 'border-amber-400 bg-amber-500/20 font-semibold text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-200 hover:border-slate-600'
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                            selected ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {letter}
                        </span>
                        <span>{choice}</span>
                      </button>
                    );
                  })}
                </div>

                {answers[currentQ.id] !== undefined && (
                  <button
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => {
                        const next = { ...prev };
                        delete next[currentQ.id];
                        return next;
                      })
                    }
                    className="mt-3 text-[11px] font-medium text-slate-400 underline hover:text-white"
                  >
                    {isHi ? 'चयन हटाएँ (Clear Response)' : 'Clear Response'}
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        {!loading && !errorMsg && questions.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/90 px-4 py-3">
            {submitted ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void loadMockTest()}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-500/60 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{isHi ? 'नया मॉक टेस्ट' : 'New Mock'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadMockScorecardHtml({
                        title: testTitle || `${config.examName} Mock Test`,
                        examName: config.examName,
                        subjectLabel: config.subjectLabel,
                        marksPerCorrect: config.marksPerCorrect,
                        negativeMark: config.negativeMark,
                        summary,
                        questions,
                        answers,
                      })
                    }
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 px-3 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isHi ? 'Scorecard PDF' : 'Scorecard'}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  {isHi ? 'बंद करें' : 'Done'}
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                    className="flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-slate-200 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span className="hidden sm:inline">{isHi ? 'पिछला' : 'Prev'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={currentIdx >= questions.length - 1}
                    onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                    className="flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-slate-200 disabled:opacity-40"
                  >
                    <span className="hidden sm:inline">{isHi ? 'अगला' : 'Next'}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSubmitted(true)}
                  className="min-h-[40px] rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  {isHi ? 'टेस्ट सबमिट करें' : 'Submit Test'}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
