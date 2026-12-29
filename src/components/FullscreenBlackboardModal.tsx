import { useEffect, useState } from 'react';
import { Minus, Plus, Volume2, X } from 'lucide-react';
import {
  BOARD_COLOR_THEMES,
  type BoardColorTheme,
  type BoardLivePayload,
} from '../three/whiteboardCanvas';
import type { TeachingLanguage } from '../types/classroom';

interface FullscreenBlackboardModalProps {
  open: boolean;
  boardData: BoardLivePayload | null;
  language: TeachingLanguage;
  boardColorTheme?: BoardColorTheme;
  onClose: () => void;
  onReplayVoice?: () => void;
}

type FontScaleLevel = 'normal' | 'large' | 'xlarge';

const FONT_SCALE_ORDER: FontScaleLevel[] = ['normal', 'large', 'xlarge'];

export function FullscreenBlackboardModal({
  open,
  boardData,
  language,
  boardColorTheme = 'black',
  onClose,
  onReplayVoice,
}: FullscreenBlackboardModalProps) {
  const [fontScale, setFontScale] = useState<FontScaleLevel>('large');
  const isHi = language === 'Hindi';
  const palette = BOARD_COLOR_THEMES[boardColorTheme] || BOARD_COLOR_THEMES.black;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !boardData) return null;

  const { snapshot, diagramDataUrl } = boardData;
  const hasDiagram = Boolean(diagramDataUrl && (snapshot.diagram || snapshot.overlays.length > 0));

  const scaleIdx = FONT_SCALE_ORDER.indexOf(fontScale);
  const canShrink = scaleIdx > 0;
  const canGrow = scaleIdx < FONT_SCALE_ORDER.length - 1;

  const headingClass =
    fontScale === 'xlarge'
      ? 'text-2xl sm:text-4xl'
      : fontScale === 'large'
      ? 'text-xl sm:text-3xl'
      : 'text-lg sm:text-2xl';

  const formulaClass =
    fontScale === 'xlarge'
      ? 'text-lg sm:text-2xl'
      : fontScale === 'large'
      ? 'text-base sm:text-xl'
      : 'text-sm sm:text-lg';

  const bodyClass =
    fontScale === 'xlarge'
      ? 'text-lg sm:text-2xl leading-relaxed'
      : fontScale === 'large'
      ? 'text-base sm:text-xl leading-relaxed'
      : 'text-sm sm:text-base leading-relaxed';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isHi ? 'HD ब्लैकबोर्ड व्यू' : 'HD Fullscreen Blackboard'}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/96 p-2.5 sm:p-5"
    >
      {/* Top Action Bar */}
      <div className="mx-auto mb-2.5 flex w-full max-w-6xl items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-display text-sm font-bold text-amber-200 sm:text-base">
            {isHi ? `HD ब्लैकबोर्ड (${palette.labelHi})` : `HD Clear Blackboard · ${palette.label}`}
          </div>
          <div className="text-[11px] text-slate-400">
            {isHi
              ? 'प्रोफेसर नोवा के साथ लाइव सिंक · हिंदी और फ़ॉर्मूला क्लियर व्यू'
              : 'Live synced with Professor Nova · Crisp native Hindi & formula view'}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
          {/* Native Text Size Controls */}
          <div
            role="group"
            aria-label="Blackboard text size"
            className="flex items-center rounded-lg border border-slate-700 bg-slate-900 p-0.5"
          >
            <button
              type="button"
              disabled={!canShrink}
              onClick={() => {
                if (canShrink) setFontScale(FONT_SCALE_ORDER[scaleIdx - 1]);
              }}
              aria-label="Decrease text size"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-35"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] font-semibold text-slate-300">
              {fontScale === 'xlarge' ? 'A++' : fontScale === 'large' ? 'A+' : 'A'}
            </span>
            <button
              type="button"
              disabled={!canGrow}
              onClick={() => {
                if (canGrow) setFontScale(FONT_SCALE_ORDER[scaleIdx + 1]);
              }}
              aria-label="Increase text size"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {onReplayVoice && (
            <button
              type="button"
              onClick={onReplayVoice}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-700/70 bg-emerald-950/80 px-3 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/90 whitespace-nowrap"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isHi ? 'फिर सुनें' : 'Replay Voice'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={isHi ? 'बंद करें' : 'Close HD Blackboard'}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
          >
            <X className="h-4 w-4" />
            <span>{isHi ? 'बंद करें' : 'Close'}</span>
          </button>
        </div>
      </div>

      {/* Crafted Warm Wood Frame + Matte Mineral Green-Slate Chalkboard Surface */}
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col rounded-2xl border-[6px] border-[#8f5b31] bg-[#362012] p-1 shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:border-[10px] sm:p-1.5">
        <div
          className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-lg border border-white/10 px-4 py-5 sm:px-8 sm:py-7"
          style={{
            background: `radial-gradient(ellipse at 50% 18%, ${palette.gradCenter} 0%, ${palette.gradMid} 52%, ${palette.gradEdge} 100%)`,
          }}
        >
          {/* Chalk Topic Heading */}
          <div className="border-b-2 border-amber-200/75 pb-3">
            <h2 className={`font-display font-bold tracking-tight text-white ${headingClass}`}>
              {snapshot.heading}
            </h2>
          </div>

          {/* Content Grid: Native Crisp Hindi/Formulas + Optional Live Chalk Diagram */}
          <div
            className={`mt-5 grid flex-1 gap-6 ${
              hasDiagram ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
            }`}
          >
            <div className={`space-y-4 ${hasDiagram ? 'lg:col-span-7' : 'mx-auto w-full max-w-4xl'}`}>
              {snapshot.lines.length === 0 ? (
                <p className="py-8 text-center text-base font-medium text-emerald-100/75">
                  {isHi
                    ? 'प्रोफेसर नोवा से कोई भी सवाल पूछें — नोट्स और फ़ॉर्मूले यहाँ साफ़-साफ़ दिखेंगे।'
                    : 'Ask Professor Nova any question — notes and formulas will appear clearly here.'}
                </p>
              ) : (
                snapshot.lines.map((line) => {
                  const isFormula = line.emphasis === 'formula';
                  const isHighlighted =
                    Boolean(snapshot.highlightTarget) &&
                    line.text
                      .toLowerCase()
                      .includes((snapshot.highlightTarget || '').toLowerCase());

                  if (isFormula) {
                    return (
                      <div
                        key={line.id}
                        className="rounded-xl border-2 border-sky-200/75 bg-sky-200/12 px-4 py-3 font-mono font-bold tracking-wide text-sky-100 shadow-sm sm:px-5 sm:py-4"
                      >
                        <div className={formulaClass}>{line.text}</div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={line.id}
                      className={`rounded-xl px-1 py-0.5 font-bold transition-colors ${
                        isHighlighted
                          ? 'border border-amber-200/80 bg-amber-200/15 px-4 py-3 text-amber-100'
                          : ''
                      } ${bodyClass}`}
                      style={!isHighlighted ? { color: line.color || '#ffffff' } : undefined}
                    >
                      {line.text}
                    </div>
                  );
                })
              )}

              {/* Active Interactive Check Question */}
              {snapshot.activeQuestion && (
                <div className="mt-5 rounded-xl border-2 border-amber-200/80 bg-[#082017]/90 p-4 sm:p-5">
                  <div className="font-display text-xs font-bold tracking-wider text-amber-200">
                    {isHi ? 'प्रैक्टिस प्रश्न · PRACTICE CHECK' : 'INTERACTIVE CHECK QUESTION'}
                  </div>
                  <p className={`mt-1.5 font-semibold text-white ${bodyClass}`}>
                    {snapshot.activeQuestion}
                  </p>
                  {snapshot.activeChoices.length > 0 && (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {snapshot.activeChoices.map((choice, idx) => (
                        <div
                          key={`${choice}_${idx}`}
                          className="rounded-lg border border-emerald-200/25 bg-emerald-950/60 px-3 py-2 font-mono text-sm font-semibold text-sky-100"
                        >
                          <span className="mr-2 text-amber-200">
                            {['A', 'B', 'C', 'D'][idx]})
                          </span>
                          <span>{choice}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Live High-DPI Chalk Diagram Mirror */}
            {hasDiagram && diagramDataUrl && (
              <div className="flex flex-col justify-start lg:col-span-5">
                <div className="overflow-hidden rounded-xl border border-emerald-100/25 bg-[#092118]/75 p-2 shadow-inner">
                  <img
                    src={diagramDataUrl}
                    alt={snapshot.diagram?.title || 'Chalkboard Visual Diagram'}
                    className="h-auto w-full rounded-lg object-contain"
                  />
                </div>
                {snapshot.diagram?.note && (
                  <p className="mt-2 text-xs font-medium text-emerald-100/80">
                    {snapshot.diagram.note}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Wooden Chalk Ledge Accent at Bottom of Modal Frame */}
        <div className="mt-1 flex items-center justify-end gap-3 px-4 py-1">
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="h-1.5 w-8 rounded-full bg-white/90" />
            <span className="h-1.5 w-7 rounded-full bg-amber-200/90" />
            <span className="h-1.5 w-6 rounded-full bg-sky-200/90" />
          </div>
          <div
            aria-hidden="true"
            className="h-2.5 w-14 rounded-sm border-b-2 border-slate-900 bg-[#a86e3e]"
          />
        </div>
      </div>
    </div>
  );
}
