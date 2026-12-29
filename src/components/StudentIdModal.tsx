import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  IdCard,
  Loader2,
  LogIn,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  GRADE_LEVELS,
  STUDENT_ID_VALIDATION,
  type GradeLevel,
  type StudentRegistration,
  type StudentRegistrationFormInput,
  type TeachingLanguage,
} from '../types/classroom';
import { downloadPdfBlob, generateStudentIdPdf } from '../lib/studentIdPdf';

interface StudentIdModalProps {
  open: boolean;
  onClose: () => void;
  language: TeachingLanguage;
  user: User | null;
  defaultGrade: GradeLevel;
  existingRegistration: StudentRegistration | null;
  onSaveRegistration: (input: StudentRegistrationFormInput) => Promise<StudentRegistration>;
  onSignIn: () => Promise<void>;
}

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Other',
];

export function StudentIdModal({
  open,
  onClose,
  language,
  user,
  defaultGrade,
  existingRegistration,
  onSaveRegistration,
  onSignIn,
}: StudentIdModalProps) {
  const isHindi = language === 'Hindi';
  const [viewMode, setViewMode] = useState<'form' | 'card'>(
    existingRegistration ? 'card' : 'form'
  );
  const [studentName, setStudentName] = useState(existingRegistration?.studentName || '');
  const [className, setClassName] = useState<GradeLevel>(
    existingRegistration?.className || defaultGrade
  );
  const [age, setAge] = useState<string>(
    existingRegistration ? String(existingRegistration.age) : ''
  );
  const [schoolName, setSchoolName] = useState(existingRegistration?.schoolName || '');
  const [fatherName, setFatherName] = useState(existingRegistration?.fatherName || '');
  const [motherName, setMotherName] = useState(existingRegistration?.motherName || '');
  const [mobileNo, setMobileNo] = useState(existingRegistration?.mobileNo || '');
  const [city, setCity] = useState(existingRegistration?.city || '');
  const [state, setState] = useState(existingRegistration?.state || 'Punjab');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setSavedNotice(null);
    if (existingRegistration) {
      setStudentName(existingRegistration.studentName);
      setClassName(existingRegistration.className);
      setAge(String(existingRegistration.age));
      setSchoolName(existingRegistration.schoolName);
      setFatherName(existingRegistration.fatherName);
      setMotherName(existingRegistration.motherName);
      setMobileNo(existingRegistration.mobileNo);
      setCity(existingRegistration.city);
      setState(existingRegistration.state);
      setViewMode('card');
    } else {
      setClassName(defaultGrade);
      setViewMode('form');
    }
  }, [open, existingRegistration, defaultGrade]);

  const pdfResult = useMemo(() => {
    if (!open || viewMode !== 'card' || !existingRegistration) return null;
    try {
      return generateStudentIdPdf(existingRegistration);
    } catch {
      return null;
    }
  }, [open, viewMode, existingRegistration]);

  useEffect(() => {
    return () => {
      if (pdfResult?.url) {
        URL.revokeObjectURL(pdfResult.url);
      }
    };
  }, [pdfResult]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedNotice(null);

    const cleanName = studentName.trim();
    const cleanSchool = schoolName.trim();
    const cleanFather = fatherName.trim();
    const cleanMother = motherName.trim();
    const cleanMobile = mobileNo.trim();
    const cleanCity = city.trim();
    const cleanState = state.trim();
    const parsedAge = Number(age);

    if (cleanName.length < STUDENT_ID_VALIDATION.studentNameMin) {
      setFormError(isHindi ? 'कृपया छात्र का पूरा नाम लिखें।' : 'Please enter the student full name.');
      return;
    }
    if (
      !Number.isFinite(parsedAge) ||
      parsedAge < STUDENT_ID_VALIDATION.ageMin ||
      parsedAge > STUDENT_ID_VALIDATION.ageMax
    ) {
      setFormError(
        isHindi ? 'कृपया सही उम्र (3 से 99) लिखें।' : 'Please enter a valid age between 3 and 99.'
      );
      return;
    }
    if (cleanSchool.length < STUDENT_ID_VALIDATION.schoolNameMin) {
      setFormError(isHindi ? 'कृपया स्कूल का नाम लिखें।' : 'Please enter your school name.');
      return;
    }
    if (cleanFather.length < STUDENT_ID_VALIDATION.parentNameMin) {
      setFormError(isHindi ? 'कृपया पिता का नाम लिखें।' : "Please enter father's name.");
      return;
    }
    if (cleanMother.length < STUDENT_ID_VALIDATION.parentNameMin) {
      setFormError(isHindi ? 'कृपया माता का नाम लिखें।' : "Please enter mother's name.");
      return;
    }
    if (!STUDENT_ID_VALIDATION.mobileNoPattern.test(cleanMobile)) {
      setFormError(
        isHindi
          ? 'कृपया सही मोबाइल नंबर (10 अंक) लिखें।'
          : 'Please enter a valid 10–15 digit mobile number.'
      );
      return;
    }
    if (cleanCity.length < STUDENT_ID_VALIDATION.cityMin) {
      setFormError(isHindi ? 'कृपया शहर का नाम लिखें।' : 'Please enter your city name.');
      return;
    }
    if (cleanState.length < STUDENT_ID_VALIDATION.stateMin) {
      setFormError(isHindi ? 'कृपया राज्य चुनें या लिखें।' : 'Please select your state.');
      return;
    }

    setSaving(true);
    try {
      const saved = await onSaveRegistration({
        studentName: cleanName.slice(0, STUDENT_ID_VALIDATION.studentNameMax),
        className,
        age: Math.round(parsedAge),
        schoolName: cleanSchool.slice(0, STUDENT_ID_VALIDATION.schoolNameMax),
        fatherName: cleanFather.slice(0, STUDENT_ID_VALIDATION.parentNameMax),
        motherName: cleanMother.slice(0, STUDENT_ID_VALIDATION.parentNameMax),
        mobileNo: cleanMobile.slice(0, STUDENT_ID_VALIDATION.mobileNoMax),
        city: cleanCity.slice(0, STUDENT_ID_VALIDATION.cityMax),
        state: cleanState.slice(0, STUDENT_ID_VALIDATION.stateMax),
      });
      setSavedNotice(
        saved.syncedToCloud
          ? isHindi
            ? `Student ID (${saved.studentIdCode}) सफलतापूर्वक सेव और Admin रिकॉर्ड में भेज दी गई है!`
            : `Student ID (${saved.studentIdCode}) saved & synced to Admin PDF records!`
          : isHindi
          ? `Student ID (${saved.studentIdCode}) बन गई है! Admin रिकॉर्ड में सेव करने के लिए Google Sign-In करें।`
          : `Student ID (${saved.studentIdCode}) created! Sign in with Google to submit it to Admin PDF records.`
      );
      setViewMode('card');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isHindi
          ? 'Student ID सेव नहीं हो सकी। कृपया दोबारा प्रयास करें।'
          : 'Could not save Student ID. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!pdfResult) return;
    downloadPdfBlob(pdfResult.blob, pdfResult.filename);
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setFormError(null);
    try {
      await onSignIn();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Student ID Registration"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/90 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40">
              <IdCard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white sm:text-lg">
                {isHindi ? 'स्टूडेंट आईडी कार्ड (Student ID)' : 'Student ID Registration'}
              </h2>
              <p className="text-[11px] text-slate-400 sm:text-xs">
                {isHindi
                  ? 'प्रोफेसर नोवा पहले से आपका नाम और क्लास जान जाएँगी'
                  : 'Professor Nova will automatically know your name & class'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Student ID modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {savedNotice && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-100">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{savedNotice}</span>
            </div>
          )}

          {formError && (
            <div className="mb-4 rounded-xl border border-rose-500/50 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-100">
              {formError}
            </div>
          )}

          {!user && (
            <div className="mb-4 flex flex-col justify-between gap-2.5 rounded-xl border border-sky-500/35 bg-sky-950/30 p-3 sm:flex-row sm:items-center">
              <div className="text-xs text-sky-100">
                <p className="font-semibold">
                  {isHindi ? 'ऑफ़िशियल PDF रिकॉर्ड के लिए साइन इन करें' : 'Sign in to submit official ID to Admin'}
                </p>
                <p className="mt-0.5 text-[11px] text-sky-200/80">
                  {isHindi
                    ? 'Google Sign-In से आपका फ़ॉर्म तारीख के अनुसार Admin पेज में PDF के रूप में सेव होगा।'
                    : 'Your registration form will be safely stored as a date-wise PDF in the Admin portal.'}
                </p>
              </div>
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleSignIn()}
                className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3.5 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogIn className="h-3.5 w-3.5" />
                )}
                <span>Sign in with Google</span>
              </button>
            </div>
          )}

          {viewMode === 'card' && existingRegistration ? (
            <div className="space-y-4">
              {/* Digital Student ID Card Preview */}
              <div className="overflow-hidden rounded-2xl border-2 border-amber-400/70 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 shadow-xl">
                <div className="flex items-center justify-between border-b border-amber-400/30 bg-amber-500/15 px-4 py-2.5">
                  <div>
                    <p className="font-display text-xs font-black tracking-wider text-amber-300">
                      GURUGYAN AI · DIGITAL STUDENT ID
                    </p>
                    <p className="text-[10px] text-slate-300">
                      Date: {existingRegistration.registrationDate}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-xs font-bold text-white">
                      {existingRegistration.studentIdCode}
                    </p>
                    <p
                      className={`text-[10px] font-semibold ${
                        existingRegistration.syncedToCloud ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {existingRegistration.syncedToCloud ? '● Synced to Admin' : '● Local Draft'}
                    </p>
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-500 font-display text-2xl font-black text-slate-950">
                      {(existingRegistration.studentName[0] || 'S').toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-lg font-extrabold text-white">
                        {existingRegistration.studentName}
                      </h3>
                      <p className="text-xs font-semibold text-sky-300">
                        {existingRegistration.className} · Age {existingRegistration.age} yrs
                      </p>
                      <p className="truncate text-xs text-slate-300">
                        {existingRegistration.schoolName}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-800 pt-3 text-xs sm:grid-cols-2">
                    <div className="rounded-lg bg-slate-950/70 px-3 py-2">
                      <span className="text-[10px] uppercase text-slate-400">Father's Name</span>
                      <p className="font-semibold text-slate-100">{existingRegistration.fatherName}</p>
                    </div>
                    <div className="rounded-lg bg-slate-950/70 px-3 py-2">
                      <span className="text-[10px] uppercase text-slate-400">Mother's Name</span>
                      <p className="font-semibold text-slate-100">{existingRegistration.motherName}</p>
                    </div>
                    <div className="rounded-lg bg-slate-950/70 px-3 py-2">
                      <span className="text-[10px] uppercase text-slate-400">Mobile Number</span>
                      <p className="font-semibold text-emerald-300">{existingRegistration.mobileNo}</p>
                    </div>
                    <div className="rounded-lg bg-slate-950/70 px-3 py-2">
                      <span className="text-[10px] uppercase text-slate-400">City & State</span>
                      <p className="font-semibold text-slate-100">
                        {existingRegistration.city}, {existingRegistration.state}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={!pdfResult}
                  className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>{isHindi ? 'PDF डाउनलोड करें' : 'Download ID PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfPreview((p) => !p)}
                  className="flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-slate-100 hover:border-sky-400"
                >
                  <FileText className="h-4 w-4 text-sky-400" />
                  <span>{showPdfPreview ? 'Hide PDF' : 'Preview PDF Form'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('form')}
                  className="flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 text-xs font-semibold text-slate-200 hover:border-amber-400"
                >
                  <Edit3 className="h-4 w-4 text-amber-300" />
                  <span>{isHindi ? 'एडिट करें' : 'Edit Details'}</span>
                </button>
              </div>

              {showPdfPreview && pdfResult?.previewDataUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-700 bg-white p-2 shadow-inner">
                  <img
                    src={pdfResult.previewDataUrl}
                    alt="Student ID Registration Form PDF Preview"
                    className="mx-auto w-full max-w-[520px] rounded border border-slate-200"
                  />
                </div>
              )}

              {!existingRegistration.syncedToCloud && user && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onSaveRegistration({
                        studentName: existingRegistration.studentName,
                        className: existingRegistration.className,
                        age: existingRegistration.age,
                        schoolName: existingRegistration.schoolName,
                        fatherName: existingRegistration.fatherName,
                        motherName: existingRegistration.motherName,
                        mobileNo: existingRegistration.mobileNo,
                        city: existingRegistration.city,
                        state: existingRegistration.state,
                      });
                      setSavedNotice(
                        isHindi
                          ? 'आपकी Student ID अब Admin रिकॉर्ड में सेव हो गई है!'
                          : 'Your Student ID is now synced to Admin PDF records!'
                      );
                    } catch (err) {
                      setFormError(err instanceof Error ? err.message : 'Sync failed.');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {saving ? 'Syncing...' : isHindi ? 'Admin रिकॉर्ड में सेव करें' : 'Submit Official ID to Admin Records'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Student Name */}
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'छात्र का पूरा नाम (Student Name) *' : 'Student Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={STUDENT_ID_VALIDATION.studentNameMax}
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Class */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'कक्षा (Class) *' : 'Class / Grade *'}
                  </label>
                  <select
                    value={className}
                    onChange={(e) => setClassName(e.target.value as GradeLevel)}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white focus:border-amber-400 focus:outline-none"
                  >
                    {GRADE_LEVELS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Age */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'उम्र (Age) *' : 'Age (Years) *'}
                  </label>
                  <input
                    type="number"
                    required
                    min={STUDENT_ID_VALIDATION.ageMin}
                    max={STUDENT_ID_VALIDATION.ageMax}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="e.g. 13"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* School Name */}
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'स्कूल का नाम (School Name) *' : 'School / College Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={STUDENT_ID_VALIDATION.schoolNameMax}
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="e.g. DAV Public School"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Father Name */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'पिता का नाम (Father Name) *' : "Father's Name *"}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={STUDENT_ID_VALIDATION.parentNameMax}
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder="e.g. Rajesh Sharma"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Mother Name */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'माता का नाम (Mother Name) *' : "Mother's Name *"}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={STUDENT_ID_VALIDATION.parentNameMax}
                    value={motherName}
                    onChange={(e) => setMotherName(e.target.value)}
                    placeholder="e.g. Sunita Sharma"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Mobile No */}
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'मोबाइल नंबर (Mobile No.) *' : 'Mobile Number *'}
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={STUDENT_ID_VALIDATION.mobileNoMax}
                    value={mobileNo}
                    onChange={(e) => setMobileNo(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* City */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'शहर (City) *' : 'City *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={STUDENT_ID_VALIDATION.cityMax}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Ludhiana"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* State */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    {isHindi ? 'राज्य (State) *' : 'State *'}
                  </label>
                  <select
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white focus:border-amber-400 focus:outline-none"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                {existingRegistration && (
                  <button
                    type="button"
                    onClick={() => setViewMode('card')}
                    className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-4 text-xs font-semibold text-slate-300 hover:text-white"
                  >
                    {isHindi ? 'वापस' : 'Cancel'}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <IdCard className="h-4 w-4" />
                  )}
                  <span>
                    {saving
                      ? isHindi
                        ? 'सेव हो रहा है...'
                        : 'Saving...'
                      : existingRegistration
                      ? isHindi
                        ? 'Student ID अपडेट करें'
                        : 'Update Student ID'
                      : isHindi
                      ? 'Student ID बनाएं'
                      : 'Create Student ID'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
