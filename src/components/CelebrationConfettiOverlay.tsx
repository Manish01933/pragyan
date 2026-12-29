import React, { useEffect, useRef, useState } from 'react';
import { Flame, Sparkles, Trophy, Volume2 } from 'lucide-react';

export interface CelebrationBurstEvent {
  id: number;
  streak: number;
  title: string;
  subtitle: string;
  soundLabel: string;
  variant?: 'streak' | 'victory';
}

interface CelebrationConfettiOverlayProps {
  event: CelebrationBurstEvent | null;
  onReplaySound?: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tiltAngle: number;
  tiltSpeed: number;
  shape: 'ribbon' | 'circle' | 'star';
  opacity: number;
  gravity: number;
  drag: number;
}

const CONFETTI_PALETTE = [
  '#FBBF24', // Warm Gold
  '#38BDF8', // Electric Cyan
  '#34D399', // Emerald Mint
  '#F472B6', // Vibrant Coral Pink
  '#A78BFA', // Royal Violet
  '#FB923C', // Sunset Amber
  '#FDE047', // Bright Lemon
];

export const CelebrationConfettiOverlay: React.FC<CelebrationConfettiOverlayProps> = ({
  event,
  onReplaySound,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visibleBanner, setVisibleBanner] = useState<CelebrationBurstEvent | null>(null);
  const [waveTick, setWaveTick] = useState(0);

  useEffect(() => {
    if (!event) return;

    setVisibleBanner(event);
    const hideTimer = window.setTimeout(() => {
      setVisibleBanner((curr) => (curr?.id === event.id ? null : curr));
    }, 3400);

    // Animated sound wave equalizer ticks for the first 1.6s
    let tickCount = 0;
    const waveInterval = window.setInterval(() => {
      tickCount += 1;
      setWaveTick(tickCount);
      if (tickCount > 18) {
        window.clearInterval(waveInterval);
      }
    }, 85);

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => {
        window.clearTimeout(hideTimer);
        window.clearInterval(waveInterval);
      };
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return () => {
        window.clearTimeout(hideTimer);
        window.clearInterval(waveInterval);
      };
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const particles: ConfettiParticle[] = [];
    const totalCount = Math.min(180, 110 + event.streak * 14);

    // Spawn dual side cannons + central fountain burst
    for (let i = 0; i < totalCount; i++) {
      const cannon = i % 3; // 0 = left cannon, 1 = right cannon, 2 = top-center burst
      let startX = width * 0.5;
      let startY = height * 0.26;
      let speed = 7 + Math.random() * 11;
      let angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;

      if (cannon === 0) {
        startX = width * 0.12 + Math.random() * 40;
        startY = height * 0.65;
        angle = -Math.PI * 0.36 + (Math.random() - 0.5) * 0.45;
        speed = 11 + Math.random() * 12;
      } else if (cannon === 1) {
        startX = width * 0.88 - Math.random() * 40;
        startY = height * 0.65;
        angle = -Math.PI * 0.64 + (Math.random() - 0.5) * 0.45;
        speed = 11 + Math.random() * 12;
      }

      const shapes: Array<'ribbon' | 'circle' | 'star'> = ['ribbon', 'ribbon', 'circle', 'star'];
      particles.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 6 + Math.random() * 7,
        color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.22,
        tiltAngle: Math.random() * Math.PI * 2,
        tiltSpeed: 0.08 + Math.random() * 0.14,
        shape: shapes[i % shapes.length],
        opacity: 1,
        gravity: 0.24 + Math.random() * 0.12,
        drag: 0.985,
      });
    }

    let rafId = 0;
    const startTime = performance.now();

    const drawStar = (cx: number, cy: number, spikes: number, outerR: number, innerR: number) => {
      let rot = (Math.PI / 2) * 3;
      const step = Math.PI / spikes;
      ctx.beginPath();
      ctx.moveTo(cx, cy - outerR);
      for (let i = 0; i < spikes; i++) {
        ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
        rot += step;
      }
      ctx.closePath();
      ctx.fill();
    };

    const animate = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      let aliveCount = 0;
      for (const p of particles) {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx + Math.sin(p.tiltAngle) * 0.7;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.tiltAngle += p.tiltSpeed;

        if (elapsed > 2100) {
          p.opacity = Math.max(0, p.opacity - 0.022);
        }

        if (p.opacity > 0.02 && p.y < height + 40) {
          aliveCount++;
          ctx.save();
          ctx.globalAlpha = p.opacity;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);

          const scaleY = Math.cos(p.tiltAngle);
          ctx.scale(1, Math.max(0.25, Math.abs(scaleY)));
          ctx.fillStyle = p.color;

          if (p.shape === 'ribbon') {
            ctx.fillRect(-p.size * 0.65, -p.size * 0.32, p.size * 1.3, p.size * 0.64);
          } else if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.48, 0, Math.PI * 2);
            ctx.fill();
          } else {
            drawStar(0, 0, 5, p.size * 0.62, p.size * 0.28);
          }

          ctx.restore();
        }
      }

      if (aliveCount > 0 && elapsed < 3600) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(hideTimer);
      window.clearInterval(waveInterval);
    };
  }, [event]);

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      <canvas ref={canvasRef} className="h-full w-full" />

      {visibleBanner && (
        <div className="pointer-events-auto fixed left-1/2 top-16 z-50 -translate-x-1/2 px-4">
          <div className="flex items-center gap-3.5 rounded-2xl border border-amber-400/50 bg-slate-950/90 px-4 py-2.5 shadow-[0_16px_48px_rgba(245,158,11,0.35)] backdrop-blur-xl transition-all duration-300">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-gradient-to-br from-amber-500/30 to-orange-600/30 text-amber-300 shadow-inner">
              {visibleBanner.variant === 'victory' ? (
                <Trophy className="h-5 w-5 text-amber-300" />
              ) : (
                <Flame className="h-5 w-5 text-amber-300" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300 sm:text-sm">
                  {visibleBanner.title}
                </span>
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              </div>
              <p className="text-[11px] font-medium text-slate-200/90">
                {visibleBanner.subtitle}
              </p>
            </div>

            {/* Animated Sound Effect Visualizer Pill */}
            <button
              type="button"
              onClick={onReplaySound}
              title="Replay Fanfare Sound Effect"
              className="ml-1 flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-950/60 px-2.5 py-1.5 text-[10px] font-bold text-cyan-200 transition hover:border-cyan-300 hover:bg-cyan-900/70"
            >
              <Volume2 className="h-3.5 w-3.5 text-cyan-300" />
              <span className="hidden sm:inline">{visibleBanner.soundLabel}</span>
              <span className="flex h-3 items-end gap-0.5">
                {[0, 1, 2, 3].map((bar) => {
                  const activeScale = 0.35 + (((waveTick + bar * 2) % 4) * 0.22);
                  return (
                    <span
                      key={bar}
                      className="w-0.5 rounded-full bg-cyan-300 transition-transform duration-75"
                      style={{
                        height: '11px',
                        transform: `scaleY(${activeScale.toFixed(2)})`,
                      }}
                    />
                  );
                })}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
