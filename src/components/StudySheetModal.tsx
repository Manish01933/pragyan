import { Download, FileSpreadsheet, Printer, X } from 'lucide-react';
import type { StudySheetDocument, TeachingLanguage } from '../types/classroom';

interface StudySheetModalProps {
  sheet: StudySheetDocument | null;
  language: TeachingLanguage;
  onClose: () => void;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPrintableHtml(sheet: StudySheetDocument): string {
  const keyPointsHtml = sheet.keyPoints.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('');
  const formulasHtml = sheet.formulas
    .map(
      (f) => `
      <div class="formula-card">
        <div class="formula-label">${escapeHtml(f.label)}</div>
        <div class="formula-math">${escapeHtml(f.formula)}</div>
        <div class="formula-note">${escapeHtml(f.note)}</div>
      </div>`
    )
    .join('');
  const qaHtml = sheet.practiceQuestions
    .map(
      (qa, idx) => `
      <div class="qa-item">
        <div class="qa-q">Q${idx + 1}. ${escapeHtml(qa.question)}</div>
        <div class="qa-a"><strong>Ans:</strong> ${escapeHtml(qa.answer)}</div>
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(sheet.title)} — GURUGYAN AI Study Sheet</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 820px; margin: 28px auto; padding: 0 24px; line-height: 1.55; }
  header { border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px; }
  .brand { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: #0284c7; text-transform: uppercase; }
  h1 { margin: 6px 0 4px; font-size: 24px; }
  .meta { font-size: 13px; color: #475569; }
  h2 { font-size: 16px; color: #0f172a; margin-top: 22px; border-left: 4px solid #0284c7; padding-left: 10px; }
  ul { padding-left: 20px; }
  li { margin-bottom: 6px; }
  .formulas { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 10px; }
  .formula-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
  .formula-label { font-size: 12px; font-weight: 700; color: #0369a1; }
  .formula-math { font-family: ui-monospace, monospace; font-size: 15px; font-weight: 700; margin: 4px 0; color: #0f172a; }
  .formula-note { font-size: 12px; color: #475569; }
  .diagram-box { border: 1px dashed #64748b; border-radius: 8px; padding: 12px; background: #f1f5f9; font-size: 13px; }
  .qa-item { margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0; }
  .qa-q { font-weight: 600; margin-bottom: 4px; }
  .qa-a { font-size: 14px; color: #334155; }
</style>
</head>
<body>
  <header>
    <div class="brand">GURUGYAN AI · Smart Bano, Seekhte Raho! · Professor Nova Study Notes</div>
    <h1>${escapeHtml(sheet.title)}</h1>
    <div class="meta">${escapeHtml(sheet.subject)} · ${escapeHtml(sheet.gradeLevel)} · ${escapeHtml(sheet.language)} · ${escapeHtml(sheet.generatedAt)}</div>
  </header>
  <p>${escapeHtml(sheet.overview)}</p>
  <h2>Key Revision Points</h2>
  <ul>${keyPointsHtml}</ul>
  ${sheet.formulas.length ? `<h2>Essential Formulas, Facts &amp; Rules</h2><div class="formulas">${formulasHtml}</div>` : ''}
  ${sheet.diagramNotes ? `<h2>Visual Diagram Guide</h2><div class="diagram-box">${escapeHtml(sheet.diagramNotes)}</div>` : ''}
  ${sheet.practiceQuestions.length ? `<h2>Exam Practice Questions &amp; Model Answers</h2>${qaHtml}` : ''}
</body>
</html>`;
}

export function StudySheetModal({ sheet, language, onClose }: StudySheetModalProps) {
  if (!sheet) return null;
  const isHi = language === 'Hindi';

  const handleDownloadHtml = () => {
    const html = buildPrintableHtml(sheet);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeSlug = sheet.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'study-sheet';
    a.href = url;
    a.download = `gurugyan-ai-${safeSlug}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable Study Notes and Formula Sheet"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6 print:static print:bg-white print:p-0"
    >
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-slate-100 shadow-2xl print:max-h-none print:border-0 print:bg-white print:text-slate-950 print:shadow-none">
        {/* Top Action Bar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-3 sm:px-6 print:hidden">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-sky-400" />
            <span className="font-display text-sm font-semibold text-white">
              {isHi ? 'प्रिंटेबल स्टडी नोट्स व फॉर्मूला शीट' : 'Printable Study Notes & Formula Sheet'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:border-sky-400 hover:text-white"
            >
              <Download className="h-3.5 w-3.5 text-sky-400" />
              <span>{isHi ? 'सेव करें' : 'Save Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{isHi ? 'प्रिंट / PDF' : 'Print / PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close study sheet"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7 print:overflow-visible">
          <div className="border-b border-slate-800 pb-4 print:border-slate-300">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-400 print:text-sky-700">
              GURUGYAN AI · Smart Bano, Seekhte Raho! · Revision Guide
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-white print:text-slate-950">
              {sheet.title}
            </h2>
            <div className="mt-1 text-xs text-slate-400 print:text-slate-600">
              {sheet.subject} · {sheet.gradeLevel} · {sheet.language} · {sheet.generatedAt}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-200 sm:text-sm print:text-slate-800">
              {sheet.overview}
            </p>
          </div>

          {/* Key Revision Points */}
          {sheet.keyPoints.length > 0 && (
            <section>
              <h3 className="font-display text-sm font-semibold text-amber-300 print:text-slate-900">
                {isHi ? 'मुख्य बिंदु (Key Revision Points)' : 'Key Revision Points'}
              </h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-200 sm:text-sm print:text-slate-800">
                {sheet.keyPoints.map((pt, i) => (
                  <li key={`${i}_${pt.slice(0, 16)}`}>{pt}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Formulas & Core Facts Grid */}
          {sheet.formulas.length > 0 && (
            <section>
              <h3 className="font-display text-sm font-semibold text-sky-300 print:text-slate-900">
                {isHi ? 'महत्वपूर्ण सूत्र व तथ्य (Formulas & Facts)' : 'Essential Formulas, Rules & Facts'}
              </h3>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {sheet.formulas.map((f, i) => (
                  <div
                    key={`${i}_${f.label}`}
                    className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 print:border-slate-300 print:bg-slate-50"
                  >
                    <div className="text-[11px] font-semibold text-sky-400 print:text-sky-800">
                      {f.label}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-amber-200 print:text-slate-950">
                      {f.formula}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400 print:text-slate-600">
                      {f.note}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Diagram Visual Guide */}
          {sheet.diagramNotes && (
            <section className="rounded-xl border border-dashed border-slate-700 bg-slate-900/60 p-3.5 print:border-slate-400 print:bg-slate-50">
              <div className="text-xs font-semibold text-emerald-300 print:text-emerald-800">
                {isHi ? 'चित्र / डायग्राम गाइड (Diagram Guide)' : 'Visual Diagram Guide'}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-200 print:text-slate-800">
                {sheet.diagramNotes}
              </p>
            </section>
          )}

          {/* Practice Q&A */}
          {sheet.practiceQuestions.length > 0 && (
            <section>
              <h3 className="font-display text-sm font-semibold text-emerald-300 print:text-slate-900">
                {isHi ? 'परीक्षा अभ्यास प्रश्न व आदर्श उत्तर' : 'Exam Practice Questions & Model Answers'}
              </h3>
              <div className="mt-2.5 space-y-2.5">
                {sheet.practiceQuestions.map((qa, idx) => (
                  <div
                    key={`${idx}_${qa.question.slice(0, 14)}`}
                    className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs print:border-slate-300 print:bg-white"
                  >
                    <div className="font-semibold text-white print:text-slate-950">
                      Q{idx + 1}. {qa.question}
                    </div>
                    <div className="mt-1 leading-relaxed text-slate-300 print:text-slate-700">
                      <span className="font-semibold text-emerald-400 print:text-emerald-800">
                        {isHi ? 'उत्तर: ' : 'Ans: '}
                      </span>
                      {qa.answer}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
