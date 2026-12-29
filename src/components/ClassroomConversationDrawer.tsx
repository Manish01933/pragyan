import { BookOpen, Bot, MessageSquare, RotateCcw, User, X } from 'lucide-react';
import type { GradeLevel, TeachingLanguage } from '../types/classroom';

export interface ConversationTurn {
  id: string;
  role: 'teacher' | 'student';
  text: string;
  subject?: string;
  topic?: string;
  timestamp: number;
}

export interface ClassroomConversationDrawerProps {
  open: boolean;
  language: TeachingLanguage;
  gradeLevel: GradeLevel;
  activeSubject: string;
  activeTopic: string;
  turns: ConversationTurn[];
  suggestedTopics: string[];
  isThinking: boolean;
  onClose: () => void;
  onChangeSubject: () => void;
  onRepeatLast: () => void;
  onAskPrompt: (prompt: string) => void;
}

export function ClassroomConversationDrawer({
  open,
  language,
  gradeLevel,
  activeSubject,
  activeTopic,
  turns,
  suggestedTopics,
  isThinking,
  onClose,
  onChangeSubject,
  onRepeatLast,
  onAskPrompt,
}: ClassroomConversationDrawerProps) {
  if (!open) return null;
  const isHindi = language === 'Hindi';

  return (
    <div className="fixed inset-y-0 right-0 z-30 flex w-full max-w-md flex-col border-l border-slate-700/90 bg-slate-950/97 shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="h-4 w-4 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-white truncate">
              {isHindi ? 'प्रोफेसर नोवा संवाद' : 'Classroom Dialogue'}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {activeSubject || (isHindi ? 'कोई विषय नहीं चुना गया' : 'Welcome · Choose a Subject')} · {gradeLevel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close conversation panel"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Active Topic & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/70 px-4 py-2">
        <span className="text-xs font-medium text-amber-300 truncate">
          {activeTopic
            ? activeTopic
            : isHindi
            ? 'ब्लैकबोर्ड साफ़ और तैयार है'
            : 'Clean board · Ready for your topic'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRepeatLast}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-400 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{isHindi ? 'फिर समझाएँ' : 'Repeat'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onChangeSubject();
            }}
            className="inline-flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            <BookOpen className="h-3 w-3" />
            <span>{isHindi ? 'विषय बदलें' : 'Change Subject'}</span>
          </button>
        </div>
      </div>

      {/* Conversation History Stream */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {turns.map((turn) => {
          const isTeacher = turn.role === 'teacher';
          return (
            <div
              key={turn.id}
              className={`flex gap-2.5 ${isTeacher ? 'items-start' : 'items-start justify-end'}`}
            >
              {isTeacher && (
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-950 text-sky-300">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={`max-w-[84%] rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                  isTeacher
                    ? 'border-slate-700/80 bg-slate-900 text-slate-100'
                    : 'border-sky-500/40 bg-sky-600/20 text-sky-50'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  <span>{isTeacher ? 'Professor Nova' : isHindi ? 'आप' : 'You'}</span>
                  {turn.subject && <span className="text-amber-300">{turn.subject}</span>}
                </div>
                <p className="whitespace-pre-wrap">{turn.text}</p>
              </div>
              {!isTeacher && (
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          );
        })}

        {isThinking && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-sky-300">
            {isHindi ? 'प्रोफेसर नोवा आपका पाठ तैयार कर रहे हैं...' : 'Professor Nova is preparing your explanation...'}
          </div>
        )}
      </div>

      {/* Quick Follow-Up / Suggested Topics Footer */}
      {suggestedTopics.length > 0 && (
        <div className="border-t border-slate-800 bg-slate-900/80 p-3">
          <p className="mb-1.5 text-[11px] font-semibold text-slate-400">
            {isHindi ? 'आगे चुनें:' : 'Continue with:'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {suggestedTopics.slice(0, 4).map((t) => (
              <button
                key={t}
                type="button"
                disabled={isThinking}
                onClick={() => {
                  onClose();
                  onAskPrompt(t);
                }}
                className="rounded-lg border border-sky-500/40 bg-sky-950/60 px-2.5 py-1 text-xs font-medium text-sky-200 hover:border-amber-400 hover:text-white disabled:opacity-50"
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default ClassroomConversationDrawer;
