import type { GovtMockQuestion } from '../data/govtExams';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadMockScorecardHtml(params: {
  title: string;
  examName: string;
  subjectLabel: string;
  marksPerCorrect: number;
  negativeMark: number;
  summary: {
    correct: number;
    wrong: number;
    skipped: number;
    netScore: number;
    maxScore: number;
    accuracyPct: number;
  };
  questions: GovtMockQuestion[];
  answers: Record<string, number>;
}): void {
  const dateLabel = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const rows = params.questions
    .map((q, idx) => {
      const picked = params.answers[q.id];
      const status =
        picked === undefined ? 'Skipped' : picked === q.correctIndex ? 'Correct' : 'Wrong';
      const badgeColor =
        status === 'Correct' ? '#047857' : status === 'Wrong' ? '#be123c' : '#475569';
      return `<div class="q-card">
        <div class="q-head">
          <span><strong>Q${idx + 1}.</strong> ${escapeHtml(q.question)}</span>
          <span class="badge" style="color:${badgeColor};border-color:${badgeColor}">${status}</span>
        </div>
        <div class="q-meta">
          <div><strong>Correct Answer:</strong> ${escapeHtml(q.choices[q.correctIndex] || '')}</div>
          ${
            status === 'Wrong'
              ? `<div style="color:#be123c"><strong>Your Answer:</strong> ${escapeHtml(q.choices[picked] || '')}</div>`
              : ''
          }
          <div class="exp">${escapeHtml(q.explanation)}</div>
          ${
            q.shortcutTrick
              ? `<div class="trick"><strong>Shortcut Trick:</strong> ${escapeHtml(q.shortcutTrick)}</div>`
              : ''
          }
        </div>
      </div>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(params.title)} — Scorecard</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 820px; margin: 24px auto; padding: 0 20px; line-height: 1.5; }
  header { border-bottom: 3px solid #059669; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
  .brand { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; color: #059669; text-transform: uppercase; }
  h1 { margin: 4px 0 2px; font-size: 22px; }
  .sub { font-size: 12px; color: #475569; }
  .score-box { text-align: right; }
  .score-big { font-size: 28px; font-weight: 800; color: #b45309; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
  .stat { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; text-align: center; background: #f8fafc; }
  .stat-val { font-size: 20px; font-weight: 800; }
  .stat-lbl { font-size: 11px; color: #64748b; }
  .q-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 10px; page-break-inside: avoid; }
  .q-head { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; }
  .badge { border: 1px solid; border-radius: 999px; padding: 2px 8px; font-size: 11px; font-weight: 700; height: fit-content; white-space: nowrap; }
  .q-meta { margin-top: 8px; font-size: 13px; color: #334155; }
  .exp { margin-top: 4px; }
  .trick { margin-top: 6px; background: #fffbeb; border-left: 3px solid #f59e0b; padding: 6px 10px; border-radius: 4px; color: #78350f; }
</style>
</head>
<body>
  <header>
    <div>
      <div class="brand">GURUGYAN AI · Smart Bano, Seekhte Raho!</div>
      <h1>${escapeHtml(params.title)}</h1>
      <div class="sub">${escapeHtml(params.examName)} · ${escapeHtml(params.subjectLabel)} · +${params.marksPerCorrect} / -${params.negativeMark} · ${dateLabel}</div>
    </div>
    <div class="score-box">
      <div class="score-big">${params.summary.netScore} / ${params.summary.maxScore}</div>
      <div class="sub">${params.summary.accuracyPct}% Accuracy</div>
    </div>
  </header>
  <div class="grid">
    <div class="stat"><div class="stat-val" style="color:#047857">${params.summary.correct}</div><div class="stat-lbl">Correct</div></div>
    <div class="stat"><div class="stat-val" style="color:#be123c">${params.summary.wrong}</div><div class="stat-lbl">Wrong</div></div>
    <div class="stat"><div class="stat-val" style="color:#475569">${params.summary.skipped}</div><div class="stat-lbl">Skipped</div></div>
    <div class="stat"><div class="stat-val" style="color:#b45309">${params.summary.accuracyPct}%</div><div class="stat-lbl">Accuracy</div></div>
  </div>
  ${rows}
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = params.examName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'mock';
  a.href = url;
  a.download = `gurugyan-${slug}-scorecard.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadReadinessCardPng(params: {
  studentName: string;
  examName: string;
  mocksDone: number;
  avgAccuracy: number;
  streakCount: number;
  speedBestQpm: number;
}): void {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient (emerald chalkboard + deep slate)
  const bg = ctx.createLinearGradient(0, 0, 960, 540);
  bg.addColorStop(0, '#0c231c');
  bg.addColorStop(0.6, '#0f172a');
  bg.addColorStop(1, '#1e293b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 960, 540);

  // Decorative amber frame border
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 912, 492);

  ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, 888, 468);

  // Header
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('GURUGYAN AI · GOVT EXAM READINESS CARD', 68, 92);

  const dateStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(dateStr, 892, 92);
  ctx.textAlign = 'left';

  // Student Name & Target Exam
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText((params.studentName || 'Aspirant').slice(0, 26), 68, 178);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`Target: ${params.examName.slice(0, 42)}`, 68, 224);

  // Readiness badge
  const tier =
    params.avgAccuracy >= 80
      ? 'EXAM READY 🏆'
      : params.avgAccuracy >= 60
      ? 'RISING CONTENDER 🔥'
      : 'BUILDING FOUNDATION 💪';
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.fillRect(68, 250, 320, 44);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(68, 250, 320, 44);
  ctx.fillStyle = '#fcd34d';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(tier, 86, 279);

  // 4 Stat Cards
  const stats = [
    { label: 'MOCKS DONE', value: String(params.mocksDone), color: '#6ee7b7' },
    { label: 'AVG ACCURACY', value: `${params.avgAccuracy}%`, color: '#fcd34d' },
    { label: 'STUDY STREAK', value: `${params.streakCount}d`, color: '#fb923c' },
    { label: 'SPEED BEST', value: `${params.speedBestQpm}/m`, color: '#7dd3fc' },
  ];
  stats.forEach((st, i) => {
    const x = 68 + i * 212;
    const y = 330;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(x, y, 192, 118);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, 192, 118);

    ctx.fillStyle = st.color;
    ctx.font = 'bold 42px ui-monospace, monospace';
    ctx.fillText(st.value, x + 20, y + 66);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(st.label, x + 20, y + 98);
  });

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Smart Bano, Seekhte Raho! · Verified Local & Cloud Practice Report', 68, 488);

  const link = document.createElement('a');
  link.download = `gurugyan-readiness-${params.examName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
