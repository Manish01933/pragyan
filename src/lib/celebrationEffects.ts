// Procedural Web Audio API synthesizer for quiz celebration & streak sound effects.
// Zero external audio file dependencies (no .mp3/.wav 404s).

export type QuizSoundEffectKind = 'correct' | 'high_streak' | 'perfect_finish' | 'wrong';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // Ignore autoplay errors if triggered outside user gesture
    });
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'triangle',
  detuneCents = 0
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  if (detuneCents !== 0) {
    osc.detune.setValueAtTime(detuneCents, startTime);
  }

  // Smooth ADSR envelope to avoid clicks
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.025, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

function playSparkleBurst(ctx: AudioContext, startTime: number, count = 6, baseFreq = 1760) {
  for (let i = 0; i < count; i++) {
    const t = startTime + i * 0.045;
    const freq = baseFreq + (i % 3) * 330 + i * 110;
    playTone(ctx, freq, t, 0.14, 0.055, 'sine');
  }
}

export function playQuizSoundEffect(kind: QuizSoundEffectKind, streakCount = 1): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.01;

  if (kind === 'wrong') {
    // Gentle, encouraging two-note descending marimba chime (E4 -> C4)
    playTone(ctx, 329.63, now, 0.18, 0.11, 'triangle');
    playTone(ctx, 261.63, now + 0.14, 0.28, 0.11, 'triangle');
    return;
  }

  if (kind === 'correct') {
    // Warm rising major triad chime; 2x streak adds an extra octave bell note
    const notes = streakCount >= 2
      ? [523.25, 659.25, 783.99, 1046.5] // C5, E5, G5, C6
      : [523.25, 659.25, 783.99];       // C5, E5, G5
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      playTone(ctx, freq, start, 0.28, 0.14, 'triangle');
      playTone(ctx, freq * 2, start, 0.18, 0.045, 'sine');
    });
    return;
  }

  if (kind === 'high_streak') {
    // Pitch-lift slightly as streak grows beyond 3x (up to +4 semitones)
    const extraSemitones = Math.min(4, Math.max(0, streakCount - 3));
    const pitchFactor = Math.pow(2, extraSemitones / 12);

    // Heroic celebratory fanfare arpeggio: C5 -> E5 -> G5 -> C6 -> E6 -> G6
    const fanfare = [
      { freq: 523.25, delay: 0.0, dur: 0.22, gain: 0.16 },
      { freq: 659.25, delay: 0.07, dur: 0.22, gain: 0.16 },
      { freq: 783.99, delay: 0.14, dur: 0.22, gain: 0.17 },
      { freq: 1046.5, delay: 0.22, dur: 0.34, gain: 0.19 },
      { freq: 1318.51, delay: 0.31, dur: 0.42, gain: 0.18 },
      { freq: 1567.98, delay: 0.41, dur: 0.65, gain: 0.20 },
    ];

    fanfare.forEach((note) => {
      const f = note.freq * pitchFactor;
      const t = now + note.delay;
      playTone(ctx, f, t, note.dur, note.gain, 'triangle');
      // Rich chorus shimmer overtone
      playTone(ctx, f, t, note.dur * 0.9, note.gain * 0.5, 'sine', 8);
      playTone(ctx, f * 0.5, t, note.dur * 0.85, note.gain * 0.38, 'sine');
    });

    // Sustained triumphant major chord pad at the peak
    const chordStart = now + 0.41;
    [523.25, 659.25, 783.99, 1046.5].forEach((base) => {
      playTone(ctx, base * pitchFactor, chordStart, 0.72, 0.08, 'sine');
    });

    // High-frequency celebratory sparkles
    playSparkleBurst(ctx, now + 0.45, 7, 1760 * pitchFactor);
    return;
  }

  if (kind === 'perfect_finish') {
    // Grand championship fanfare: C5 -> G4 -> C5 -> E5 -> G5 -> C6 chord finale
    const sequence = [
      { freq: 523.25, delay: 0.0, dur: 0.16, gain: 0.16 },
      { freq: 392.0, delay: 0.13, dur: 0.16, gain: 0.15 },
      { freq: 523.25, delay: 0.26, dur: 0.18, gain: 0.17 },
      { freq: 659.25, delay: 0.39, dur: 0.22, gain: 0.18 },
      { freq: 783.99, delay: 0.52, dur: 0.28, gain: 0.19 },
      { freq: 1046.5, delay: 0.66, dur: 0.85, gain: 0.22 },
    ];

    sequence.forEach((n) => {
      const t = now + n.delay;
      playTone(ctx, n.freq, t, n.dur, n.gain, 'triangle');
      playTone(ctx, n.freq * 1.5, t, n.dur * 0.7, n.gain * 0.3, 'sine');
    });

    // Final grand chord
    const finalTime = now + 0.66;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq) => {
      playTone(ctx, freq, finalTime, 0.9, 0.09, 'sine');
    });
    playSparkleBurst(ctx, finalTime + 0.08, 9, 1975.53);
  }
}
