import {
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
} from 'lucide-react';
import type { HomeworkHistoryRecord, TeachingLanguage } from '../types/classroom';

interface SequentialHomeworkRibbonProps {
  record: HomeworkHistoryRecord;
  currentIndex: number;
  paused: boolean;
  countdownSec: number | null;
  isTeachingItem: boolean;
  isReplay: boolean;
  waitingForUnderstanding?: boolean;
  language: TeachingLanguage;
  onTogglePause: () => void;
  onRepeatCurrent: () => void;
  onNextItem: () => void;
  onConfirmUnderstood?: () => void;
  onStopSession: () => void;
}

export function SequentialHomeworkRibbon({
  record,
  currentIndex,
  paused,
  countdownSec,
  isTeachingItem,
  isReplay,
  waitingForUnderstanding = false,
  language,
  onTogglePause,
  onRepeatCurrent,
  onNextItem,
  onConfirmUnderstood,
  onStopSession,
}: SequentialHomeworkRibbonProps) {
  const isHindi = language === 'Hindi';
  const isPunjabi = language === 'Punjabi';
  const total = Math.max(1, record.items.length);
  const currentNum = Math.min(total, currentIndex + 1);
  const currentItem = record.items[currentIndex];
  const isLast = currentIndex >= total - 1;
  const pct = Math.round((currentNum / total) * 100);

  const statusText = isTeachingItem
    ? isHindi
      ? 'बोर्ड पर धीरे-धीरे समझा रही हैं...'
      : isPunjabi
      ? 'ਬੋਰਡ ਉੱਤੇ ਆਰਾਮ ਨਾਲ ਸਮਝਾ ਰਹੀਆਂ ਹਨ...'
      : 'Explaining step by step on blackboard...'
    : waitingForUnderstanding
    ? isHindi
      ? 'समझ आ गया तो आगे बढ़ें, वरना फिर समझाएँगी'
      : isPunjabi
      ? 'ਸਮਝ ਆ ਗਿਆ ਤਾਂ ਅੱਗੇ ਵਧੀਏ, ਨਹੀਂ ਤਾਂ ਦੁਬਾਰਾ ਦੱਸੋ'
      : 'Got it? Tap Next — or ask to explain again'
    : paused
    ? isHindi
      ? 'रुका हुआ है (Paused)'
      : 'Paused — ask any doubt'
    : countdownSec !== null && !isLast
    ? isHindi
      ? `${countdownSec}s में अगला प्रश्न...`
      : `Next in ${countdownSec}s...`
    : isLast && !isTeachingItem
    ? isHindi
      ? 'सभी प्रश्न पूर्ण — हिस्ट्री में सेव'
      : 'All items finished · Saved to History'
    : isHindi
    ? 'तैयार'
    : 'Ready';

  return (
    <div className="mb-2 overflow-hidden rounded-xl border border-amber-400/45 bg-slate-950/95 shadow-xl backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        {/* Progress & Current Question Info */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="font-semibold text-emerald-300 tabular-nums whitespace-nowrap">
              {record.uploadKind === 'syllabus' ? 'Topic' : 'Q'}
              {currentNum} / {total}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="truncate font-medium text-white max-w-[240px] sm:max-w-[360px]">
              {currentItem?.questionOrTopic || record.title}
            </span>
            <span aria-hidden="true" className="text-slate-600 hidden sm:inline">
              ·
            </span>
            <span
              className={`text-[11px] tabular-nums whitespace-nowrap ${
                waitingForUnderstanding ? 'font-medium text-amber-300' : 'text-slate-300'
              }`}
            >
              {isReplay ? (isHindi ? 'रीप्ले · ' : 'Replay · ') : ''}
              {statusText}
            </span>
          </div>
        </div>

        {/* Single-line Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {waitingForUnderstanding ? (
            <>
              <button
                type="button"
                onClick={onRepeatCurrent}
                className="flex h-9 items-center gap-1 rounded-lg border border-amber-400/75 bg-amber-500/20 px-2.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/35 hover:text-white whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 text-amber-300" />
                <span>
                  {isHindi
                    ? 'समझ नहीं आया'
                    : isPunjabi
                    ? 'ਸਮਝ ਨਹੀਂ ਆਇਆ'
                    : 'Not clear'}
                </span>
              </button>
              <button
                type="button"
                onClick={onConfirmUnderstood || onNextItem}
                className="flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
              >
                <span>
                  {isLast
                    ? isHindi
                      ? 'समझ आ गया · समाप्त'
                      : isPunjabi
                      ? 'ਸਮਝ ਆ ਗਿਆ · ਸਮਾਪਤ'
                      : 'Got it · Finish'
                    : isHindi
                    ? 'समझ आ गया · आगे बढ़ें'
                    : isPunjabi
                    ? 'ਸਮਝ ਆ ਗਿਆ · ਅੱਗੇ ਵਧੋ'
                    : 'Got it · Next'}
                </span>
                {isLast ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <SkipForward className="h-3.5 w-3.5" />
                )}
              </button>
            </>
          ) : (
            <>
              {!isLast || isTeachingItem ? (
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="flex h-9 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-200 hover:border-amber-400 hover:text-white whitespace-nowrap"
                >
                  {paused ? (
                    <Play className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Pause className="h-3.5 w-3.5 text-amber-300" />
                  )}
                  <span>{paused ? (isHindi ? 'चलाएँ' : 'Resume') : isHindi ? 'रोकें' : 'Pause'}</span>
                </button>
              ) : (
                <span className="flex items-center gap-1 text-xs font-medium text-emerald-400 whitespace-nowrap px-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{isHindi ? 'सेव हुआ' : 'Saved'}</span>
                </span>
              )}

              <button
                type="button"
                onClick={onRepeatCurrent}
                title="Repeat this question"
                className="flex h-9 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-200 hover:border-sky-400 hover:text-white whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isHindi ? 'फिर समझाएँ' : 'Repeat'}</span>
              </button>

              {!isLast && (
                <button
                  type="button"
                  onClick={onNextItem}
                  className="flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
                >
                  <span>{isHindi ? 'अगला' : 'Next'}</span>
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onStopSession}
            title="Save and close sequential runner"
            className="flex h-9 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-300 hover:border-rose-500 hover:text-rose-200 whitespace-nowrap"
          >
            <Square className="h-3 w-3" />
            <span className="hidden sm:inline">{isHindi ? 'बंद करें' : 'Done'}</span>
          </button>
        </div>
      </div>

      {/* Slim Sequence Progress Bar */}
      <div className="h-1 w-full bg-slate-900">
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
