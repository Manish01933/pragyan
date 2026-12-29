import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  FileSpreadsheet,
  Flame,
  Lightbulb,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  InteractiveQuizSession,
  TeachingLanguage,
  VivaSessionState,
} from '../types/classroom';

interface BlackboardAssessmentHudProps {
  language: TeachingLanguage;
  quizSession: InteractiveQuizSession | null;
  vivaSession: VivaSessionState | null;
  isRecording: boolean;
  isTranscribing: boolean;
  micLevel: number;
  onStartVoiceAnswer: () => void;
  onStopVoiceAnswer: () => void;
  onSelectQuizChoice: (choiceIndex: number) => void;
  onNextQuizQuestion: () => void;
  onCloseQuiz: () => void;
  onSubmitVivaAnswer: (answerText: string) => void;
  onNextVivaQuestion: () => void;
  onCloseViva: () => void;
  onGenerateStudySheet: (params: { topic: string; subject: string; weakPoints?: string[] }) => void;
  onReplayCelebration?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function BlackboardAssessmentHud({
  language,
  quizSession,
  vivaSession,
  isRecording,
  isTranscribing,
  micLevel,
  onStartVoiceAnswer,
  onStopVoiceAnswer,
  onSelectQuizChoice,
  onNextQuizQuestion,
  onCloseQuiz,
  onSubmitVivaAnswer,
  onNextVivaQuestion,
  onCloseViva,
  onGenerateStudySheet,
  onReplayCelebration,
}: BlackboardAssessmentHudProps) {
  const isHi = language === 'Hindi';
  const [vivaTextInput, setVivaTextInput] = useState('');
  const [showHint, setShowHint] = useState(false);

  // 1. INTERACTIVE BLACKBOARD QUIZ & LIVE SCOREBOARD HUD
  if (quizSession) {
    const total = quizSession.questions.length;
    const currentQ = quizSession.questions[quizSession.currentIndex];
    const pct = total > 0 ? Math.round((quizSession.score / total) * 100) : 0;
    const isHighStreak = quizSession.streak >= 3;

    if (quizSession.finished) {
      const missedTags = Array.from(
        new Set(
          quizSession.answers
            .filter((a) => !a.correct)
            .map((a) => a.topicTag)
        )
      );
      return (
        <div className="mb-2 rounded-xl border border-amber-500/60 bg-slate-950/95 p-3.5 text-slate-100 shadow-2xl sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-400" />
              <div>
                <div className="font-display text-sm font-bold text-white">
                  {isHi ? 'ब्लैकबोर्ड क्विज़ परिणाम' : 'Blackboard Quiz Completed'} · {quizSession.title}
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-emerald-300">
                  <span>
                    {isHi ? 'स्कोर' : 'Score'}: {quizSession.score}/{total} ({pct}%) ·{' '}
                    {isHi ? 'बेस्ट स्ट्रीक' : 'Best Streak'}: {quizSession.bestStreak}x
                  </span>
                  {quizSession.bestStreak >= 3 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      <Flame className="h-3 w-3" />
                      {isHi ? 'हाई स्ट्रीक चैंपियन!' : 'High-Streak Champion!'}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseQuiz}
              aria-label="Close quiz summary"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {missedTags.length > 0 && (
            <p className="mt-2 text-xs text-rose-300">
              {isHi
                ? `कमज़ोर विषय डिटेक्टर में जोड़ा गया: ${missedTags.join(', ')}`
                : `Added to Weak-Topic Revision Queue: ${missedTags.join(', ')}`}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                onGenerateStudySheet({
                  topic: quizSession.title,
                  subject: quizSession.subject,
                  weakPoints: missedTags.length > 0 ? missedTags : undefined,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{isHi ? 'प्रिंट रिवीजन नोट्स बनाएँ' : 'Generate Study & Revision Notes'}</span>
            </button>
            {onReplayCelebration && (quizSession.bestStreak >= 3 || pct >= 80) && (
              <button
                type="button"
                onClick={onReplayCelebration}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                <span>{isHi ? 'जश्न और साउंड फिर चलाएँ' : 'Replay Confetti & Fanfare'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCloseQuiz}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {isHi ? 'क्लासरूम पर लौटें' : 'Back to Classroom'}
            </button>
          </div>
        </div>
      );
    }

    if (!currentQ) return null;

    return (
      <div
        className={`mb-2 rounded-xl border bg-slate-950/95 p-3 text-slate-100 shadow-2xl transition-colors sm:p-4 ${
          isHighStreak
            ? 'border-amber-400/80 shadow-[0_0_32px_rgba(245,158,11,0.22)]'
            : 'border-sky-500/60'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-bold tabular-nums text-amber-300">
              Q{quizSession.currentIndex + 1}/{total}
            </span>
            <span className="truncate font-semibold text-sky-300">{quizSession.title}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 font-mono text-xs tabular-nums">
            <span className="text-emerald-300">
              {isHi ? 'स्कोर' : 'Score'}: {quizSession.score}/{total}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold transition-all ${
                isHighStreak
                  ? 'border border-amber-400/60 bg-gradient-to-r from-amber-500/30 to-orange-500/30 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.35)]'
                  : quizSession.streak === 2
                  ? 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'text-amber-300'
              }`}
            >
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span>
                {quizSession.streak}x
                {isHighStreak
                  ? isHi
                    ? ' हाई स्ट्रीक!'
                    : ' HIGH STREAK!'
                  : ''}
              </span>
              {isHighStreak && <Sparkles className="h-3 w-3 text-cyan-300" />}
            </span>
            {isHighStreak && onReplayCelebration && (
              <button
                type="button"
                onClick={onReplayCelebration}
                title={isHi ? 'उत्सव साउंड और कन्फेटी फिर चलाएँ' : 'Replay Streak Confetti & Sound'}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200 hover:border-cyan-300 hover:bg-cyan-900/80"
              >
                <Volume2 className="h-3 w-3 text-cyan-300" />
                <span className="hidden sm:inline">{isHi ? 'साउंड' : 'Fanfare'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCloseQuiz}
              aria-label="Exit quiz"
              className="rounded-md p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="mt-2 text-xs font-medium leading-snug text-white sm:text-sm">
          {currentQ.question}
        </p>

        <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2">
          {currentQ.choices.map((choice, idx) => {
            const isSelected = quizSession.selectedIndex === idx;
            const isCorrect = idx === currentQ.correctIndex;
            let btnClass =
              'border-slate-700 bg-slate-900 text-slate-100 hover:border-sky-400 hover:bg-slate-800';
            if (quizSession.revealed) {
              if (isCorrect) {
                btnClass = 'border-emerald-500 bg-emerald-500/20 text-emerald-100';
              } else if (isSelected && !isCorrect) {
                btnClass = 'border-rose-500 bg-rose-500/20 text-rose-100';
              } else {
                btnClass = 'border-slate-800 bg-slate-900/60 text-slate-400';
              }
            }

            return (
              <button
                key={`${currentQ.id}_${idx}`}
                type="button"
                disabled={quizSession.revealed}
                onClick={() => onSelectQuizChoice(idx)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${btnClass}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-950 font-mono text-[11px] font-bold text-amber-300">
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="truncate">{choice}</span>
                </span>
                {quizSession.revealed && isCorrect && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                )}
                {quizSession.revealed && isSelected && !isCorrect && (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                )}
              </button>
            );
          })}
        </div>

        {quizSession.revealed && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-xs">
            <div className="min-w-0 flex-1 space-y-1">
              {isHighStreak && quizSession.selectedIndex === currentQ.correctIndex && (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>
                    {isHi
                      ? `शानदार! लगातार ${quizSession.streak} सही उत्तर — हाई स्ट्रीक बोनस!`
                      : `Unstoppable! ${quizSession.streak} correct answers in a row!`}
                  </span>
                </div>
              )}
              <p className="text-slate-200">{currentQ.explanation}</p>
            </div>
            <button
              type="button"
              onClick={onNextQuizQuestion}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <span>
                {quizSession.currentIndex + 1 >= total
                  ? isHi
                    ? 'परिणाम देखें'
                    : 'View Results'
                  : isHi
                  ? 'अगला प्रश्न'
                  : 'Next Question'}
              </span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  // 2. VOICE ORAL EXAM / VIVA MODE HUD
  if (vivaSession) {
    const avgScore =
      vivaSession.results.length > 0
        ? Math.round(
            vivaSession.results.reduce((sum, r) => sum + r.score, 0) / vivaSession.results.length
          )
        : 0;

    if (vivaSession.finished) {
      const allMissed = Array.from(
        new Set(vivaSession.results.flatMap((r) => r.missingKeywords))
      ).slice(0, 6);

      return (
        <div className="mb-2 rounded-xl border border-emerald-500/60 bg-slate-950/95 p-3.5 text-slate-100 shadow-2xl sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-display text-sm font-bold text-white">
                {isHi ? 'मौखिक परीक्षा (Viva) पूर्ण!' : 'Oral Exam (Viva) Completed!'} ·{' '}
                {vivaSession.topic}
              </div>
              <div className="mt-0.5 font-mono text-xs tabular-nums text-emerald-300">
                {isHi ? 'औसत अंक' : 'Average Score'}: {avgScore}% ({vivaSession.results.length}/
                {vivaSession.totalQuestions})
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseViva}
              aria-label="Close Viva summary"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {allMissed.length > 0 && (
            <p className="mt-2 text-xs text-amber-200">
              {isHi ? 'याद रखने योग्य मुख्य शब्द: ' : 'Key terms to review: '}
              {allMissed.join(', ')}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                onGenerateStudySheet({
                  topic: vivaSession.topic,
                  subject: vivaSession.subject,
                  weakPoints: allMissed.length > 0 ? allMissed : undefined,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{isHi ? 'रिवीजन नोट्स प्रिंट करें' : 'Generate Viva Revision Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={onCloseViva}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {isHi ? 'बंद करें' : 'Done'}
            </button>
          </div>
        </div>
      );
    }

    const evalRes = vivaSession.latestEvaluation;

    return (
      <div className="mb-2 rounded-xl border border-emerald-500/60 bg-slate-950/95 p-3 text-slate-100 shadow-2xl sm:p-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
              VIVA {vivaSession.currentQuestionNumber}/{vivaSession.totalQuestions}
            </span>
            <span className="truncate font-semibold text-white">{vivaSession.topic}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {vivaSession.currentHint && !evalRes && (
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                <span>{isHi ? 'संकेत' : 'Hint'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCloseViva}
              aria-label="Exit Viva mode"
              className="rounded-md p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {vivaSession.loadingQuestion ? (
          <div className="flex items-center gap-2 py-3 text-xs text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
            <span>
              {isHi
                ? 'प्रोफेसर नोवा आपका मौखिक प्रश्न तैयार कर रहे हैं...'
                : 'Professor Nova is preparing your oral exam question...'}
            </span>
          </div>
        ) : (
          <>
            <p className="mt-2 text-xs font-medium leading-relaxed text-white sm:text-sm">
              {vivaSession.currentQuestion}
            </p>

            {showHint && vivaSession.currentHint && !evalRes && (
              <p className="mt-1.5 rounded-lg border border-amber-500/30 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200">
                {isHi ? 'संकेत: ' : 'Hint: '}
                {vivaSession.currentHint}
              </p>
            )}

            {evalRes ? (
              <div className="mt-2.5 space-y-2 border-t border-slate-800 pt-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      evalRes.score >= 85
                        ? 'text-emerald-400'
                        : evalRes.score >= 65
                        ? 'text-amber-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {isHi ? 'मूल्यांकन' : 'Grade'}: {evalRes.score}% · {evalRes.grade}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowHint(false);
                      onNextVivaQuestion();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <span>
                      {vivaSession.currentQuestionNumber >= vivaSession.totalQuestions
                        ? isHi
                          ? 'Viva पूरा करें'
                          : 'Finish Viva'
                        : isHi
                        ? 'अगला मौखिक प्रश्न'
                        : 'Next Viva Question'}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-slate-200">{evalRes.spokenFeedback}</p>
                {evalRes.modelAnswer && (
                  <div className="rounded-lg border border-sky-800/60 bg-sky-950/30 px-2.5 py-1.5 text-[11px] text-sky-100">
                    <span className="font-semibold text-sky-300">
                      {isHi ? 'आदर्श उत्तर: ' : 'Model Answer: '}
                    </span>
                    {evalRes.modelAnswer}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={vivaSession.evaluatingAnswer || isTranscribing}
                  onClick={isRecording ? onStopVoiceAnswer : onStartVoiceAnswer}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                    isRecording
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50'
                  }`}
                >
                  {vivaSession.evaluatingAnswer || isTranscribing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isRecording ? (
                    <Square className="h-3 w-3 fill-current" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {vivaSession.evaluatingAnswer
                      ? isHi
                        ? 'जाँच रहे हैं...'
                        : 'Grading...'
                      : isRecording
                      ? isHi
                        ? 'रुकें व जाँचें'
                        : 'Stop & Grade'
                      : isHi
                      ? 'बोलकर उत्तर दें'
                      : 'Speak Answer'}
                  </span>
                  {isRecording && (
                    <span
                      aria-hidden="true"
                      className="ml-0.5 inline-block h-3 w-1 rounded-sm bg-white transition-transform"
                      style={{ transform: `scaleY(${Math.max(0.3, micLevel)})` }}
                    />
                  )}
                </button>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!vivaTextInput.trim() || vivaSession.evaluatingAnswer) return;
                    onSubmitVivaAnswer(vivaTextInput.trim());
                    setVivaTextInput('');
                  }}
                  className="flex min-w-0 flex-1 items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={vivaTextInput}
                    onChange={(e) => setVivaTextInput(e.target.value)}
                    disabled={vivaSession.evaluatingAnswer}
                    placeholder={
                      isHi
                        ? 'या अपना उत्तर यहाँ लिखकर जाँचवाएँ...'
                        : 'Or type your oral exam answer here...'
                    }
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={vivaSession.evaluatingAnswer || !vivaTextInput.trim()}
                    className="flex h-9 items-center justify-center rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return null;
}
