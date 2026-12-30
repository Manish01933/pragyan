import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Flame,
  Play,
  RotateCcw,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import type { GovtSpeedGymBest } from '../data/govtExams';
import type { TeachingLanguage } from '../types/classroom';

type DrillMode = 'mixed' | 'squares' | 'fractions' | 'tables' | 'multiply';

interface DrillPrompt {
  question: string;
  answer: string;
  options: string[];
  hint: string;
}

interface GovtSpeedGymModalProps {
  open: boolean;
  language: TeachingLanguage;
  bestStats: GovtSpeedGymBest;
  onClose: () => void;
  onUpdateBest: (next: GovtSpeedGymBest) => void;
}

const FRACTION_PCT_BANK: Array<[string, string, string]> = [
  ['1/2', '50%', 'Half'],
  ['1/3', '33.33%', '100 ÷ 3'],
  ['2/3', '66.67%', '2 × 33.33%'],
  ['1/4', '25%', 'Quarter'],
  ['3/4', '75%', '3 × 25%'],
  ['1/5', '20%', '100 ÷ 5'],
  ['1/6', '16.67%', 'Half of 33.33%'],
  ['1/7', '14.28%', '7 × 14.28 ≈ 100'],
  ['1/8', '12.5%', 'Half of 25%'],
  ['3/8', '37.5%', '3 × 12.5%'],
  ['5/8', '62.5%', '5 × 12.5%'],
  ['7/8', '87.5%', '7 × 12.5%'],
  ['1/9', '11.11%', 'Repeating 11'],
  ['1/11', '9.09%', 'Repeating 09'],
  ['1/12', '8.33%', 'Half of 16.67%'],
  ['1/16', '6.25%', 'Half of 12.5%'],
  ['1/20', '5%', '100 ÷ 20'],
  ['1/25', '4%', '100 ÷ 25'],
];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildNumericOptions(correct: number, spread: number): string[] {
  const set = new Set<number>([correct]);
  let guard = 0;
  while (set.size < 4 && guard < 40) {
    guard++;
    const delta = randInt(1, spread) * (Math.random() < 0.5 ? 1 : -1);
    const candidate = correct + delta;
    if (candidate > 0) set.add(candidate);
  }
  return shuffle(Array.from(set).map(String));
}

function generateDrill(mode: DrillMode): DrillPrompt {
  const actualMode: Exclude<DrillMode, 'mixed'> =
    mode === 'mixed'
      ? (['squares', 'fractions', 'tables', 'multiply'][randInt(0, 3)] as Exclude<
          DrillMode,
          'mixed'
        >)
      : mode;

  if (actualMode === 'squares') {
    if (Math.random() < 0.72) {
      const n = randInt(11, 30);
      const ans = n * n;
      return {
        question: `${n}² = ?`,
        answer: String(ans),
        options: buildNumericOptions(ans, n < 20 ? 18 : 42),
        hint: `${n} × ${n}`,
      };
    }
    const n = randInt(4, 15);
    const ans = n * n * n;
    return {
      question: `${n}³ = ?`,
      answer: String(ans),
      options: buildNumericOptions(ans, Math.max(12, Math.round(ans * 0.08))),
      hint: `${n} × ${n * n}`,
    };
  }

  if (actualMode === 'fractions') {
    const [frac, pct, hint] = FRACTION_PCT_BANK[randInt(0, FRACTION_PCT_BANK.length - 1)];
    const askPct = Math.random() < 0.6;
    const pool = FRACTION_PCT_BANK.map((r) => (askPct ? r[1] : r[0])).filter(
      (v) => v !== (askPct ? pct : frac)
    );
    const distractors = shuffle(pool).slice(0, 3);
    const answer = askPct ? pct : frac;
    return {
      question: askPct ? `${frac} = ? %` : `${pct} = ?`,
      answer,
      options: shuffle([answer, ...distractors]),
      hint,
    };
  }

  if (actualMode === 'tables') {
    const a = randInt(12, 24);
    const b = randInt(3, 9);
    const ans = a * b;
    return {
      question: `${a} × ${b} = ?`,
      answer: String(ans),
      options: buildNumericOptions(ans, 14),
      hint: `(${a} × 10) or break ${a} = ${Math.floor(a / 10) * 10} + ${a % 10}`,
    };
  }

  // Fast Multiply / Percentage shortcut
  if (Math.random() < 0.5) {
    const a = randInt(11, 29);
    const b = randInt(11, 19);
    const ans = a * b;
    return {
      question: `${a} × ${b} = ?`,
      answer: String(ans),
      options: buildNumericOptions(ans, 24),
      hint: `${a} × 10 + ${a} × ${b - 10}`,
    };
  }
  const pctChoices = [10, 15, 20, 25, 30, 40, 50, 75];
  const p = pctChoices[randInt(0, pctChoices.length - 1)];
  const base = randInt(4, 24) * 20;
  const ans = (p * base) / 100;
  return {
    question: `${p}% of ${base} = ?`,
    answer: String(ans),
    options: buildNumericOptions(ans, 18),
    hint: `10% = ${base / 10}`,
  };
}

export function GovtSpeedGymModal({
  open,
  language,
  bestStats,
  onClose,
  onUpdateBest,
}: GovtSpeedGymModalProps) {
  const isHi = language === 'Hindi';

  const [mode, setMode] = useState<DrillMode>('mixed');
  const [durationSec, setDurationSec] = useState<number>(60);
  const [phase, setPhase] = useState<'setup' | 'playing' | 'done'>('setup');
  const [remainingSec, setRemainingSec] = useState<number>(60);
  const [current, setCurrent] = useState<DrillPrompt>(() => generateDrill('mixed'));
  const [solved, setSolved] = useState<number>(0);
  const [wrong, setWrong] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [bestRunStreak, setBestRunStreak] = useState<number>(0);
  const [flash, setFlash] = useState<'right' | 'wrong' | null>(null);

  const startSprint = useCallback(() => {
    setSolved(0);
    setWrong(0);
    setStreak(0);
    setBestRunStreak(0);
    setFlash(null);
    setRemainingSec(durationSec);
    setCurrent(generateDrill(mode));
    setPhase('playing');
  }, [durationSec, mode]);

  useEffect(() => {
    if (!open) {
      setPhase('setup');
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open || phase !== 'playing') return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setPhase('done');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, phase]);

  const qpm = useMemo(() => {
    if (durationSec <= 0) return 0;
    return Math.round((solved / durationSec) * 60);
  }, [durationSec, solved]);

  useEffect(() => {
    if (phase !== 'done') return;
    onUpdateBest({
      bestQpm: Math.max(bestStats.bestQpm, qpm),
      bestStreak: Math.max(bestStats.bestStreak, bestRunStreak),
      totalSolved: bestStats.totalSolved + solved,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const handlePick = (opt: string) => {
    if (phase !== 'playing') return;
    const isRight = opt === current.answer;
    if (isRight) {
      const nextStreak = streak + 1;
      setSolved((s) => s + 1);
      setStreak(nextStreak);
      setBestRunStreak((b) => Math.max(b, nextStreak));
      setFlash('right');
    } else {
      setWrong((w) => w + 1);
      setStreak(0);
      setFlash('wrong');
    }
    window.setTimeout(() => {
      setFlash(null);
      setCurrent(generateDrill(mode));
    }, 120);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Speed-Math Mental Calculation Gym"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-3 backdrop-blur-sm"
    >
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-slate-950 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-white">
                {isHi ? 'स्पीड मैथ्स जिम (Speed Gym)' : 'Speed-Math Gym'}
              </h2>
              <p className="text-[10px] text-slate-400">
                {isHi
                  ? `बेस्ट: ${bestStats.bestQpm} Q/min · स्ट्रीक ${bestStats.bestStreak}`
                  : `Best: ${bestStats.bestQpm} Q/min · Streak ${bestStats.bestStreak}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close speed gym"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4">
          {phase === 'setup' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-300">
                  {isHi ? 'प्रैक्टिस चुनें' : 'Choose Drill'}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'mixed', label: isHi ? 'मिक्स स्पीड' : 'Mixed Speed' },
                    { id: 'squares', label: isHi ? 'वर्ग व घन (1–30)' : 'Squares & Cubes' },
                    { id: 'fractions', label: isHi ? 'भिन्‍न ↔ % ट्रिक्स' : 'Fraction ↔ %' },
                    { id: 'tables', label: isHi ? 'पहाड़े (12–24)' : 'Tables (12–24)' },
                    { id: 'multiply', label: isHi ? 'गुणा व % शॉर्टकट' : 'Fast Multiply & %' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setMode(d.id as DrillMode)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        mode === d.id
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-300">
                  {isHi ? 'समय (Sprint Timer)' : 'Sprint Duration'}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[30, 60, 90].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setDurationSec(s)}
                      className={`rounded-lg border py-2 font-mono text-xs font-bold ${
                        durationSec === s
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-800 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {s}s
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={startSprint}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                <Play className="h-4 w-4" />
                <span>{isHi ? 'स्प्रिंट शुरू करें!' : 'Start Speed Sprint!'}</span>
              </button>
            </div>
          )}

          {phase === 'playing' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 font-mono font-bold text-amber-200">
                  <Timer className="h-3.5 w-3.5" />
                  <span>{remainingSec}s</span>
                </div>
                <div className="flex items-center gap-2 font-mono">
                  <span className="text-emerald-300">{solved}✓</span>
                  <span className="text-rose-300">{wrong}✗</span>
                  <span className="flex items-center gap-0.5 text-orange-300">
                    <Flame className="h-3.5 w-3.5" />
                    {streak}
                  </span>
                </div>
              </div>

              <div
                className={`rounded-2xl border p-6 text-center transition-colors ${
                  flash === 'right'
                    ? 'border-emerald-400 bg-emerald-950/50'
                    : flash === 'wrong'
                    ? 'border-rose-400 bg-rose-950/50'
                    : 'border-slate-800 bg-slate-900'
                }`}
              >
                <p className="font-mono text-3xl font-extrabold tracking-tight text-white">
                  {current.question}
                </p>
                <p className="mt-2 text-[11px] text-slate-400">
                  {isHi ? 'हिंट: ' : 'Hint: '}
                  {current.hint}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {current.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handlePick(opt)}
                    className="min-h-[52px] rounded-xl border border-slate-700 bg-slate-900 font-mono text-lg font-bold text-white transition-colors hover:border-amber-400 hover:bg-amber-500/15 active:scale-[0.98]"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {phase === 'done' && (
            <div className="space-y-4 text-center">
              <Award className="mx-auto h-10 w-10 text-amber-400" />
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  {isHi ? 'स्प्रिंट पूरा हुआ!' : 'Sprint Complete!'}
                </h3>
                <p className="text-xs text-slate-400">
                  {isHi ? `${durationSec} सेकंड में आपकी रफ़्तार` : `Your speed in ${durationSec} seconds`}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="rounded-xl bg-amber-500/15 p-3">
                  <div className="text-xl font-extrabold text-amber-300">{qpm}</div>
                  <div className="text-[10px] text-slate-300">Q / min</div>
                </div>
                <div className="rounded-xl bg-emerald-500/15 p-3">
                  <div className="text-xl font-extrabold text-emerald-300">{solved}</div>
                  <div className="text-[10px] text-slate-300">{isHi ? 'सही' : 'Correct'}</div>
                </div>
                <div className="rounded-xl bg-orange-500/15 p-3">
                  <div className="text-xl font-extrabold text-orange-300">{bestRunStreak}</div>
                  <div className="text-[10px] text-slate-300">{isHi ? 'बेस्ट स्ट्रीक' : 'Max Streak'}</div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={startSprint}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isHi ? 'फिर से खेलें' : 'Play Again'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('setup')}
                  className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs font-semibold text-slate-200 hover:text-white"
                >
                  {isHi ? 'मोड बदलें' : 'Change'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
