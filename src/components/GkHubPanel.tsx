import { useState } from 'react';
import {
  Award,
  FileSpreadsheet,
  Flame,
  Globe2,
  HelpCircle,
  Loader2,
  Mic,
  Play,
  Rocket,
  Sparkles,
  Zap,
} from 'lucide-react';
import { GK_TOPIC_CARDS, GK_TRACKS } from '../data/syllabusPresets';
import type { GkTopicCard, GkTrackId, TeachingLanguage } from '../types/classroom';

interface GkHubPanelProps {
  language: TeachingLanguage;
  gkStats: { quizzesCompleted: number; bestStreak: number; totalCorrect: number; totalAnswered: number };
  busyAction: string | null;
  onTeachGkTopic: (card: GkTopicCard) => void;
  onStartGkQuiz: (params: { topic: string; subject: string; count?: number }) => void;
  onStartGkViva: (params: { topic: string; subject: string }) => void;
  onGenerateStudySheet: (params: { topic: string; subject: string }) => void;
  onTeachCustomGk: (topic: string) => void;
}

export function GkHubPanel({
  language,
  gkStats,
  busyAction,
  onTeachGkTopic,
  onStartGkQuiz,
  onStartGkViva,
  onGenerateStudySheet,
  onTeachCustomGk,
}: GkHubPanelProps) {
  const isHi = language === 'Hindi';
  const [selectedTrack, setSelectedTrack] = useState<GkTrackId>('space_defense');
  const [customGkInput, setCustomGkInput] = useState('');

  const accuracyPct =
    gkStats.totalAnswered > 0
      ? Math.round((gkStats.totalCorrect / gkStats.totalAnswered) * 100)
      : 0;

  const filteredCards = GK_TOPIC_CARDS.filter((c) => c.trackId === selectedTrack);

  return (
    <div className="space-y-4">
      {/* GK Scoreboard Summary Strip */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-900/95 p-3">
        <div className="text-center">
          <div className="flex items-center justify-center gap-1 font-mono text-base font-bold tabular-nums text-sky-400">
            <Award className="h-4 w-4" />
            {gkStats.quizzesCompleted}
          </div>
          <div className="text-[10px] text-slate-400">
            {isHi ? 'क्विज़ पूर्ण' : 'Quizzes'}
          </div>
        </div>
        <div className="border-x border-slate-800 text-center">
          <div className="flex items-center justify-center gap-1 font-mono text-base font-bold tabular-nums text-amber-400">
            <Flame className="h-4 w-4" />
            {gkStats.bestStreak}
          </div>
          <div className="text-[10px] text-slate-400">
            {isHi ? 'बेस्ट स्ट्रीक' : 'Best Streak'}
          </div>
        </div>
        <div className="text-center">
          <div className="font-mono text-base font-bold tabular-nums text-emerald-400">
            {accuracyPct}%
          </div>
          <div className="text-[10px] text-slate-400">
            {isHi ? 'सटीकता' : 'Accuracy'}
          </div>
        </div>
      </div>

      {/* 4 GK Track Switcher */}
      <div className="grid grid-cols-2 gap-1.5">
        {GK_TRACKS.map((track) => {
          const active = selectedTrack === track.id;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => setSelectedTrack(track.id)}
              className={`rounded-xl border p-2.5 text-left transition-colors ${
                active
                  ? track.accent === 'sky'
                    ? 'border-sky-400 bg-sky-500/20 text-white'
                    : track.accent === 'amber'
                    ? 'border-amber-400 bg-amber-500/20 text-white'
                    : track.accent === 'emerald'
                    ? 'border-emerald-400 bg-emerald-500/20 text-white'
                    : 'border-rose-400 bg-rose-500/20 text-white'
                  : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {track.id === 'space_defense' && <Rocket className="h-3.5 w-3.5 text-sky-400" />}
                {track.id === 'india_gk' && <Sparkles className="h-3.5 w-3.5 text-amber-400" />}
                {track.id === 'world_science' && <Globe2 className="h-3.5 w-3.5 text-emerald-400" />}
                {track.id === 'daily_rapid_fire' && <Zap className="h-3.5 w-3.5 text-rose-400" />}
                <span className="truncate">{isHi ? track.titleHi : track.title}</span>
              </div>
              <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">{track.subtitle}</p>
            </button>
          );
        })}
      </div>

      {/* Daily Rapid-Fire Challenge Panel */}
      {selectedTrack === 'daily_rapid_fire' ? (
        <div className="space-y-3 rounded-xl border border-rose-500/40 bg-gradient-to-br from-rose-950/40 via-slate-900 to-slate-950 p-4">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-white">
              {isHi
                ? 'दैनिक परीक्षा रैपिड-फायर ब्लैकबोर्ड चैलेंज'
                : 'Daily Rapid-Fire Blackboard GK Challenge'}
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {isHi
              ? 'प्रोफेसर नोवा ब्लैकबोर्ड पर भारत, ISRO, ब्रह्मोस, संविधान और विज्ञान के 5 तेज़ परीक्षा प्रश्न लिखेंगे। सही जवाब देकर अपनी स्ट्रीक बढ़ाएँ!'
              : 'Professor Nova writes 5 high-yield UPSC/SSC/NDA/School GK questions on the 3D blackboard covering India, ISRO, BrahMos, Polity, and Science. Build your streak!'}
          </p>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() =>
                onStartGkQuiz({
                  topic: 'India, ISRO Space, BrahMos Defence & Everyday Science Rapid-Fire GK',
                  subject: 'Competitive Exam GK',
                  count: 5,
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {busyAction === 'quiz' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Zap className="h-4 w-4" />
              )}
              <span>
                {isHi ? '5-प्रश्न रैपिड-फायर ब्लैकबोर्ड क्विज़ शुरू करें' : 'Start 5-Question Rapid-Fire Quiz'}
              </span>
            </button>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() =>
                onStartGkViva({
                  topic: 'Indian Space (ISRO), BrahMos Defence & India General Knowledge',
                  subject: 'Oral GK Viva',
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/60 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Mic className="h-4 w-4" />
              <span>
                {isHi ? 'मौखिक GK Viva परीक्षा शुरू करें' : 'Start Spoken GK Oral Exam (Viva)'}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCards.map((card) => (
            <div
              key={card.id}
              className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5"
            >
              <div className="text-[11px] font-medium text-sky-400">{card.subject}</div>
              <h4 className="mt-0.5 font-display text-sm font-semibold text-white">
                {isHi ? card.titleHi : card.title}
              </h4>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{card.subtitle}</p>

              <div className="mt-3 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => onTeachGkTopic(card)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{isHi ? 'बोर्ड पर सीखें' : 'Teach on Board'}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    onStartGkQuiz({
                      topic: isHi ? card.titleHi : card.title,
                      subject: card.subject,
                      count: 5,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/60 bg-amber-500/15 px-2.5 py-2 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>{isHi ? 'क्विज़ खेलें' : 'Board Quiz'}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    onStartGkViva({
                      topic: isHi ? card.titleHi : card.title,
                      subject: card.subject,
                    })
                  }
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
                      topic: isHi ? card.titleHi : card.title,
                      subject: card.subject,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-[11px] font-semibold text-slate-200 hover:border-sky-400 hover:text-white disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-sky-400" />
                  <span>{isHi ? 'GK नोट्स' : 'Study Sheet'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Custom Any-Topic GK Prep Launcher */}
      <div className="space-y-2 border-t border-slate-800 pt-4">
        <label htmlFor="custom-gk-topic" className="block text-xs font-semibold text-slate-200">
          {isHi ? 'किसी भी GK विषय की तैयारी करें' : 'Prepare Any Custom GK Topic'}
        </label>
        <input
          id="custom-gk-topic"
          type="text"
          value={customGkInput}
          onChange={(e) => setCustomGkInput(e.target.value)}
          placeholder={
            isHi
              ? 'उदा. Agni-V मिसाइल, भारत के राज्य व राजधानियाँ, नोबेल पुरस्कार...'
              : 'e.g., Agni-V Missile, Indian States & Capitals, Nobel Prizes...'
          }
          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
        />
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={!customGkInput.trim() || Boolean(busyAction)}
            onClick={() => {
              onTeachCustomGk(customGkInput.trim());
              setCustomGkInput('');
            }}
            className="rounded-lg bg-sky-600 px-2 py-2 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-45"
          >
            {isHi ? 'पढ़ें' : 'Teach'}
          </button>
          <button
            type="button"
            disabled={!customGkInput.trim() || Boolean(busyAction)}
            onClick={() => {
              onStartGkQuiz({
                topic: customGkInput.trim(),
                subject: 'General Knowledge',
                count: 5,
              });
              setCustomGkInput('');
            }}
            className="rounded-lg bg-amber-500 px-2 py-2 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-45"
          >
            {isHi ? 'क्विज़' : 'Quiz'}
          </button>
          <button
            type="button"
            disabled={!customGkInput.trim() || Boolean(busyAction)}
            onClick={() => {
              onStartGkViva({
                topic: customGkInput.trim(),
                subject: 'General Knowledge',
              });
              setCustomGkInput('');
            }}
            className="rounded-lg border border-emerald-500/60 bg-emerald-500/20 px-2 py-2 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-45"
          >
            {isHi ? 'Viva' : 'Viva'}
          </button>
        </div>
      </div>
    </div>
  );
}
