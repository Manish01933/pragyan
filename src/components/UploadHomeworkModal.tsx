import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type {
  GradeLevel,
  HomeworkAttachment,
  HomeworkCompletionSource,
  HomeworkSequenceResponse,
  HomeworkUploadKind,
  TeachingLanguage,
} from '../types/classroom';
import { readFileAsOptimizedAttachment } from '../lib/imageCompress';

interface UploadHomeworkModalProps {
  open: boolean;
  onClose: () => void;
  language: TeachingLanguage;
  gradeLevel: GradeLevel;
  studentName: string;
  initialKind?: HomeworkUploadKind;
  onSequenceReady: (plan: HomeworkSequenceResponse) => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function UploadHomeworkModal({
  open,
  onClose,
  language,
  gradeLevel,
  studentName,
  initialKind = 'homework',
  onSequenceReady,
}: UploadHomeworkModalProps) {
  const isHindi = language === 'Hindi';
  const [uploadKind, setUploadKind] = useState<HomeworkUploadKind>(initialKind);
  const [completionSource, setCompletionSource] =
    useState<HomeworkCompletionSource>('tutor_guided');
  const [attachment, setAttachment] = useState<HomeworkAttachment | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [notesText, setNotesText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitElapsedSec, setSubmitElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Camera Capture State
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraBusy, setCameraBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setUploadKind(initialKind);
      setErrorMsg(null);
    }
  }, [open, initialKind]);

  useEffect(() => {
    if (!submitting) {
      setSubmitElapsedSec(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setSubmitElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [submitting]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraBusy(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCameraStream();
    }
    return () => stopCameraStream();
  }, [open, stopCameraStream]);

  const attachStreamToVideo = useCallback((stream: MediaStream) => {
    streamRef.current = stream;
    setCameraActive(true);
    window.requestAnimationFrame(() => {
      const el = videoRef.current;
      if (!el) return;
      el.srcObject = stream;
      el.muted = true;
      el.playsInline = true;
      void el.play().catch(() => {});
    });
  }, []);

  const startCamera = useCallback(
    async (facing: 'environment' | 'user' = cameraFacing) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(
          isHindi
            ? 'इस ब्राउज़र में लाइव कैमरा उपलब्ध नहीं है। कृपया गैलरी या PDF से अपलोड करें।'
            : 'Live camera is unavailable in this browser. Please upload from Gallery or PDF.'
        );
        return;
      }
      stopCameraStream();
      setCameraBusy(true);
      setErrorMsg(null);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
            audio: false,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: facing === 'environment' ? 'user' : 'environment' },
              audio: false,
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          }
        }
        setCameraFacing(facing);
        attachStreamToVideo(stream);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setErrorMsg(
          /NotAllowed|Permission/i.test(msg)
            ? isHindi
              ? 'कैमरा अनुमति नहीं मिली। कृपया ब्राउज़र में कैमरा Allow करें या गैलरी से फ़ोटो चुनें।'
              : 'Camera permission was blocked. Allow camera access or choose a photo from Gallery.'
            : isHindi
            ? 'कैमरा शुरू नहीं हो सका। आप गैलरी या PDF से अपलोड कर सकते हैं।'
            : 'Could not open camera. You can still upload from Gallery or PDF.'
        );
      } finally {
        setCameraBusy(false);
      }
    },
    [attachStreamToVideo, cameraFacing, isHindi, stopCameraStream]
  );

  const captureCameraSnapshot = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.max(320, Math.round(video.videoWidth * scale));
    const h = Math.max(240, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const base64Data = dataUrl.split(',')[1] || '';
    if (!base64Data) return;

    setAttachment({
      fileName: `${uploadKind}-photo-${Date.now()}.jpg`,
      mimeType: 'image/jpeg',
      base64Data,
    });
    setPreviewUrl(dataUrl);
    stopCameraStream();
  }, [stopCameraStream, uploadKind]);

  const handleFilePicked = useCallback(
    (file: File | null) => {
      if (!file) return;
      setErrorMsg(null);
      if (file.size > MAX_FILE_BYTES) {
        setErrorMsg(
          isHindi
            ? 'फ़ाइल 10 MB से बड़ी है। कृपया छोटी फ़ोटो या PDF चुनें।'
            : 'File exceeds 10 MB limit. Please pick a smaller image or PDF.'
        );
        return;
      }

      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isImage = file.type.startsWith('image/');
      if (!isPdf && !isImage) {
        setErrorMsg(
          isHindi
            ? 'कृपया केवल Image (JPG/PNG) या PDF फ़ाइल अपलोड करें।'
            : 'Please upload an Image (JPG/PNG/WebP) or PDF file.'
        );
        return;
      }

      void readFileAsOptimizedAttachment(file, { maxDim: 1080, quality: 0.76 })
        .then(({ attachment: optAttachment, previewUrl: optPreview }) => {
          setAttachment(optAttachment);
          setPreviewUrl(optPreview);
          stopCameraStream();
        })
        .catch(() => {
          setErrorMsg('Failed to read the selected file. Please try again.');
        });
    },
    [isHindi, stopCameraStream]
  );

  const handleClearFile = () => {
    setAttachment(null);
    setPreviewUrl(null);
    setErrorMsg(null);
  };

  const handleSubmit = async () => {
    if (!attachment && !notesText.trim()) {
      setErrorMsg(
        isHindi
          ? 'कृपया कैमरा, गैलरी या PDF से फ़ाइल अपलोड करें (या नीचे प्रश्न लिखें)।'
          : 'Please capture a photo, pick an image/PDF, or paste questions first.'
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 35000);
    try {
      const response = await fetch('/api/homework/sequence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          uploadKind,
          completionSourceHint: uploadKind === 'syllabus' ? 'tutor_guided' : completionSource,
          attachment: attachment || undefined,
          notesText: notesText.trim() || undefined,
          studentName,
          gradeLevel,
          language,
        }),
      });
      const data = (await response.json()) as HomeworkSequenceResponse & { error?: string };
      if (!response.ok || data.error || !Array.isArray(data.items) || data.items.length === 0) {
        throw new Error(
          data.error ||
            (isHindi
              ? 'फ़ाइल पढ़ने में दिक्कत आई। कृपया साफ फ़ोटो या PDF अपलोड करें।'
              : 'Professor Nova could not extract questions from this file. Please try a clearer upload.')
        );
      }
      setAttachment(null);
      setPreviewUrl(null);
      setNotesText('');
      stopCameraStream();
      onSequenceReady(data);
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg(
          isHindi
            ? 'फ़ाइल पढ़ने में बहुत समय लग गया। कृपया छोटी/साफ़ फ़ोटो या PDF अपलोड करके फिर कोशिश करें।'
            : 'Reading this file took too long. Please retry with a smaller or clearer photo/PDF.'
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not analyze upload right now. Please try again.'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Upload Your Homework or Syllabus"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              {isHindi ? 'अपना होमवर्क या सिलेबस अपलोड करें' : 'Upload Your Homework or Syllabus'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isHindi
                ? 'प्रोफेसर नोवा इसे पढ़कर बिना रुके क्रम से (Sequence-wise) बोर्ड पर समझाएँगी'
                : 'Professor Nova studies your upload and teaches every item in sequence on the board'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            aria-label="Close upload modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* 1. Segmented Upload Mode: Homework vs Syllabus */}
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setUploadKind('homework')}
              className={`flex min-h-[42px] items-center justify-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                uploadKind === 'homework'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>{isHindi ? 'होमवर्क (Homework)' : 'Homework'}</span>
            </button>
            <button
              type="button"
              onClick={() => setUploadKind('syllabus')}
              className={`flex min-h-[42px] items-center justify-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                uploadKind === 'syllabus'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              <span>{isHindi ? 'सिलेबस (Syllabus)' : 'Syllabus'}</span>
            </button>
          </div>

          {/* 2. Homework Completion Source Switch (only in Homework mode) */}
          {uploadKind === 'homework' && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-300">
                {isHindi ? 'यह होमवर्क किस प्रकार का है?' : 'How should Professor Nova help?'}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCompletionSource('tutor_guided')}
                  className={`flex min-h-[46px] flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors ${
                    completionSource === 'tutor_guided'
                      ? 'border-emerald-500 bg-emerald-950/40 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span className="text-xs font-semibold">
                    {isHindi ? 'क्रम से हल करवाएँ (Tutor Guided)' : 'Teach & Solve in Sequence'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {isHindi
                      ? 'एक-एक प्रश्न बोर्ड पर समझाएँ'
                      : 'Step-by-step on blackboard'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCompletionSource('student_completed')}
                  className={`flex min-h-[46px] flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors ${
                    completionSource === 'student_completed'
                      ? 'border-sky-500 bg-sky-950/40 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span className="text-xs font-semibold">
                    {isHindi ? 'मेरा किया होमवर्क चेक करें' : 'Check My Completed Work'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {isHindi
                      ? 'सही/गलत जांचें और हिस्ट्री में सेव करें'
                      : 'Verify answers & save to History'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* 3. Three Primary Upload Sources: Camera, Gallery, PDF */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void startCamera('environment')}
              disabled={submitting || cameraBusy}
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-emerald-500/70 hover:text-white disabled:opacity-50"
            >
              {cameraBusy ? (
                <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
              ) : (
                <Camera className="h-5 w-5 text-emerald-400" />
              )}
              <span className="whitespace-nowrap">
                {isHindi ? 'कैमरा फ़ोटो' : 'Camera'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              disabled={submitting}
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-500/70 hover:text-white disabled:opacity-50"
            >
              <ImageIcon className="h-5 w-5 text-sky-400" />
              <span className="whitespace-nowrap">
                {isHindi ? 'गैलरी फ़ोटो' : 'Gallery Pic'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              disabled={submitting}
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-500/70 hover:text-white disabled:opacity-50"
            >
              <FileText className="h-5 w-5 text-amber-400" />
              <span className="whitespace-nowrap">
                {isHindi ? 'PDF अपलोड' : 'Upload PDF'}
              </span>
            </button>

            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleFilePicked(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                handleFilePicked(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />
          </div>

          {/* 4. Live Camera Viewfinder (when Camera active) */}
          {cameraActive && (
            <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900 p-3">
              <div className="relative overflow-hidden rounded-lg bg-black aspect-[4/3]">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void startCamera(cameraFacing === 'environment' ? 'user' : 'environment')
                  }
                  className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:border-slate-500"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isHindi ? 'कैमरा बदलें' : 'Switch Camera'}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="min-h-[40px] rounded-lg border border-slate-700 px-3 text-xs font-medium text-slate-300 hover:text-white"
                  >
                    {isHindi ? 'बंद करें' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={captureCameraSnapshot}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Camera className="h-4 w-4" />
                    <span>{isHindi ? 'फ़ोटो खींचें' : 'Capture Page'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5. Uploaded File Preview */}
          {attachment && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-950/25 p-3">
              <div className="flex min-w-0 items-center gap-3">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Uploaded homework preview"
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 shrink-0 rounded-md border border-slate-700 object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-amber-400">
                    <FileText className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">
                    {attachment.fileName}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {attachment.mimeType === 'application/pdf'
                        ? 'PDF ready for sequential study'
                        : 'Photo ready for sequential study'}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClearFile}
                aria-label="Remove uploaded file"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* 6. Optional Typed / Pasted Questions or Syllabus Notes */}
          <div className="space-y-1.5">
            <label
              htmlFor="hw-upload-notes"
              className="block text-xs font-medium text-slate-300"
            >
              {uploadKind === 'syllabus'
                ? isHindi
                  ? 'वैकल्पिक: सिलेबस टेक्स्ट पेस्ट करें या नोट जोड़ें'
                  : 'Optional: Paste syllabus text or add notes'
                : isHindi
                ? 'वैकल्पिक: होमवर्क प्रश्न लिखें या निर्देश जोड़ें'
                : 'Optional: Paste homework questions or add instructions'}
            </label>
            <textarea
              id="hw-upload-notes"
              rows={3}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              disabled={submitting}
              placeholder={
                uploadKind === 'syllabus'
                  ? 'Example: Chapter 1 Force & Pressure, Chapter 2 Friction, Chapter 3 Sound...'
                  : 'Example: Q1. Solve 2x + 5 = 17  Q2. Find area of triangle with base 8 cm and height 6 cm...'
              }
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Inline Error Banner */}
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2.5 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-800 bg-slate-950 px-5 py-3.5">
          <p className="text-xs text-slate-400">
            {gradeLevel} · {language}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                onClose();
              }}
              disabled={submitting}
              className="min-h-[42px] rounded-lg border border-slate-800 px-4 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white disabled:opacity-50"
            >
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting || (!attachment && !notesText.trim())}
              className="flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {isHindi
                      ? `फ़ोटो तैयार — AI सवाल पढ़ रहा है...${submitElapsedSec > 0 ? ` (${submitElapsedSec}s)` : ''}`
                      : `File ready — AI reading questions...${submitElapsedSec > 0 ? ` (${submitElapsedSec}s)` : ''}`}
                  </span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>
                    {isHindi
                      ? 'क्रम से पढ़ाई शुरू करें'
                      : 'Start Sequential Teaching'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
