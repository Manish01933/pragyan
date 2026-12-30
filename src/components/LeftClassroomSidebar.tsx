import { useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  IdCard,
  Layers,
  Loader2,
  MessageSquare,
  Upload,
  X,
} from 'lucide-react';
import {
  CLASSROOM_SUBJECT_CHOICES,
  GRADE_LEVEL_GROUPS,
  type AcademicSubject,
  type ActiveSyllabusContext,
  type GradeLevel,
  type TeachingLanguage,
  type WeakTopicRecord,
} from '../types/classroom';
import type { Interactive3DObjectId } from './ClassroomScene3D';

type LeftSectionId = 'subjects' | 'materials' | null;

interface LeftClassroomSidebarProps {
  open: boolean;
  onClose: () => void;
  language: TeachingLanguage;
  gradeLevel: GradeLevel;
  activeSubject: string;
  activeTopic: string;
  suggestedTopics: string[];
  activeSyllabusContext?: ActiveSyllabusContext;
  weakTopics: WeakTopicRecord[];
  busyAction: string | null;
  disabled: boolean;
  onSelectGradeLevel: (grade: GradeLevel) => void;
  onSelectSubject: (subject: AcademicSubject) => void;
  onSelectTopic: (prompt: string) => void;
  onOpenSyllabus: () => void;
  onOpenGovtExams: () => void;
  onOpenHomework: () => void;
  onOpenHomeworkHistory: () => void;
  homeworkHistoryCount: number;
  onGenerateNotes: () => void;
  onOpenHistory: () => void;
  onOpenDialogue: () => void;
  onOpenStudentId: () => void;
  studentIdCode?: string;
  onReviseWeakTopic: (record: WeakTopicRecord) => void;
  onInspect3DObject: (objectId: Interactive3DObjectId) => void;
}

export function LeftClassroomSidebar({
  open,
  onClose,
  language,
  gradeLevel,
  activeSubject,
  activeTopic,
  suggestedTopics,
  activeSyllabusContext,
  weakTopics,
  busyAction,
  disabled,
  onSelectGradeLevel,
  onSelectSubject,
  onSelectTopic,
  onOpenSyllabus,
  onOpenGovtExams,
  onOpenHomework,
  onOpenHomeworkHistory,
  homeworkHistoryCount,
  onGenerateNotes,
  onOpenHistory,
  onOpenDialogue,
  onOpenStudentId,
  studentIdCode,
  onReviseWeakTopic,
  onInspect3DObject,
}: LeftClassroomSidebarProps) {
  const [expanded, setExpanded] = useState<LeftSectionId>('subjects');
  const isHindi = language === 'Hindi';
  const unresolvedWeak = weakTopics.filter((w) => !w.resolved);

  const selectedPreset = CLASSROOM_SUBJECT_CHOICES.find(
    (s) => s.id.toLowerCase() === activeSubject.toLowerCase()
  );
  const topicsToShow =
    suggestedTopics.length > 0
      ? suggestedTopics
      : selectedPreset
      ? isHindi
        ? selectedPreset.hindiStarterTopics
        : selectedPreset.starterTopics
      : [];

  return (
    <>
      {/* Click-outside scrim on mobile & tablet */}
      {open && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-[#0c1714]/55 lg:hidden"
        />
      )}

      <aside
        aria-label="Study Navigation Sidebar"
        aria-hidden={!open}
        className={`fixed top-[calc(3.25rem+env(safe-area-inset-top))] bottom-0 left-0 z-40 flex w-[288px] max-w-[85vw] flex-col border-r border-[#2c463f]/90 bg-[#10211c]/97 text-stone-100 shadow-2xl transition-transform duration-250 ease-out ${
          open ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2c463f]/90 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              {isHindi ? 'अध्ययन कक्ष' : 'Study Navigation'}
            </p>
            <p className="mt-0.5 text-xs text-stone-300/80">
              {activeSubject || (isHindi ? 'कोई भी विषय चुनें' : 'Select a subject or tool')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close left sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2f4b43] bg-[#182e28] text-stone-200 transition-colors hover:border-amber-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-3">
          {/* 0. Student ID Card */}
          <button
            type="button"
            onClick={() => {
              onOpenStudentId();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/25 px-3 py-2.5 text-left transition-colors hover:border-amber-400 hover:bg-amber-950/45"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <IdCard className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-amber-100">
                  {isHindi ? 'स्टूडेंट आईडी (Student ID)' : 'Student ID Card'}
                </span>
                <span className="block truncate text-[11px] text-amber-300/80">
                  {studentIdCode
                    ? `ID: ${studentIdCode}`
                    : isHindi
                    ? 'नाम, क्लास व स्कूल सेव करें'
                    : 'Create your official ID & PDF'}
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-amber-400/80" />
          </button>

          {/* 1. Subjects (Expandable inline 12-subject + grade picker) */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70">
            <button
              type="button"
              onClick={() => setExpanded((cur) => (cur === 'subjects' ? null : 'subjects'))}
              className="flex min-h-[44px] w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:text-sky-300"
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 text-sky-400" />
                <span>{isHindi ? 'विषय (Subjects)' : 'Subjects'}</span>
              </span>
              <ChevronRight
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  expanded === 'subjects' ? 'rotate-90 text-sky-400' : ''
                }`}
              />
            </button>

            {expanded === 'subjects' && (
              <div className="space-y-3 border-t border-slate-800/80 px-3 py-3">
                {/* Grade / Class Level Selector */}
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                    {isHindi ? 'कक्षा स्तर' : 'Class / Level'}
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {GRADE_LEVEL_GROUPS.map((grp) => {
                      const active = grp.grades.includes(gradeLevel);
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => onSelectGradeLevel(grp.defaultGrade)}
                          className={`min-h-[34px] rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white'
                          }`}
                        >
                          {isHindi ? grp.hindiLabel : grp.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 12 Subjects Grid */}
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                    {isHindi ? 'विषय चुनें' : 'Choose Subject'}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CLASSROOM_SUBJECT_CHOICES.map((subj) => {
                      const isSelected = activeSubject.toLowerCase() === subj.id.toLowerCase();
                      return (
                        <button
                          key={subj.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            onSelectSubject(subj.id);
                            onClose();
                          }}
                          className={`min-h-[36px] truncate rounded-lg border px-2 py-1.5 text-left text-xs font-medium transition-colors disabled:opacity-50 ${
                            isSelected
                              ? 'border-sky-400 bg-sky-500/20 text-white'
                              : 'border-slate-800 bg-slate-950 text-slate-200 hover:border-sky-500/60 hover:text-white'
                          }`}
                        >
                          {isHindi ? subj.hindiLabel.split(' ')[0] : subj.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Suggested Topics when a subject is selected */}
                {topicsToShow.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-800/80 pt-2.5">
                    <p className="text-[11px] font-medium text-amber-300">
                      {isHindi ? 'सुझाए गए टॉपिक' : 'Suggested Topics'}
                    </p>
                    {topicsToShow.slice(0, 4).map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          onSelectTopic(
                            activeSubject
                              ? `Teach me ${topic} in ${activeSubject}`
                              : `Teach me ${topic}`
                          );
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-left text-xs text-slate-200 transition-colors hover:border-amber-400/70 hover:text-white disabled:opacity-50"
                      >
                        <span className="truncate">{topic}</span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Syllabus */}
          <button
            type="button"
            onClick={() => {
              onOpenSyllabus();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-900"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <GraduationCap className="h-4 w-4 shrink-0 text-sky-400" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white">
                  {isHindi ? 'सिलेबस (Syllabus)' : 'Syllabus'}
                </span>
                {activeSyllabusContext && (
                  <span className="block truncate text-[11px] text-emerald-300">
                    {activeSyllabusContext.chapterTitle}
                  </span>
                )}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
          </button>

          {/* 2B. Govt Exam Prep Hub */}
          <button
            type="button"
            onClick={() => {
              onOpenGovtExams();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-950/35 to-emerald-950/25 px-3 py-2.5 text-left transition-colors hover:border-amber-400 hover:from-amber-950/55"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Award className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-amber-100">
                  {isHindi ? 'सरकारी परीक्षा तैयारी' : 'Govt Exams Prep'}
                </span>
                <span className="block truncate text-[11px] text-amber-300/80">
                  {isHindi
                    ? 'SSC, RRB, Bank, Police, UPSC व Mock'
                    : 'SSC, RRB, Bank, Police, Mock Tests'}
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-amber-400/80" />
          </button>

          {/* 3. Upload Your Homework / Syllabus */}
          <button
            type="button"
            onClick={() => {
              onOpenHomework();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-950/25 px-3 py-2.5 text-left transition-colors hover:border-emerald-400/70 hover:bg-emerald-950/45"
          >
            <span className="flex items-center gap-2.5">
              <Upload className="h-4 w-4 text-emerald-400" />
              <span>
                <span className="block text-sm font-semibold text-white">
                  {isHindi ? 'होमवर्क अपलोड करें' : 'Upload Your Homework'}
                </span>
                <span className="block text-[11px] text-slate-400">
                  {isHindi ? 'फ़ोटो, कैमरा, PDF या सिलेबस' : 'Camera, Gallery, PDF or Syllabus'}
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          {/* 3B. Homework History (Student Completed & Tutor Guided) */}
          <button
            type="button"
            onClick={() => {
              onOpenHomeworkHistory();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5 text-left transition-colors hover:border-emerald-500/60 hover:bg-slate-900"
          >
            <span className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 text-sky-400" />
              <span>
                <span className="block text-sm font-semibold text-white">
                  {isHindi ? 'होमवर्क हिस्ट्री' : 'Homework History'}
                </span>
                <span className="block text-[11px] text-slate-400 tabular-nums">
                  {homeworkHistoryCount > 0
                    ? isHindi
                      ? `${homeworkHistoryCount} सेव किए गए · फिर से देखें`
                      : `${homeworkHistoryCount} saved · Replay anytime`
                    : isHindi
                    ? 'पूर्ण व टीचर द्वारा कराया होमवर्क'
                    : 'Student & tutor guided records'}
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </button>

          {/* 4. Notes (Printable Study Notes & Formula Sheet) */}
          <button
            type="button"
            disabled={busyAction === 'sheet'}
            onClick={() => {
              onGenerateNotes();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-900 disabled:opacity-50"
          >
            <span className="flex items-center gap-2.5">
              {busyAction === 'sheet' ? (
                <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              ) : (
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
              )}
              <span>
                <span className="block text-sm font-semibold text-white">
                  {isHindi ? 'नोट्स व फॉर्मूला शीट' : 'Notes'}
                </span>
                <span className="block text-[11px] text-slate-400">
                  {activeTopic || (isHindi ? 'प्रिंट करने योग्य नोट्स' : 'Printable study sheet')}
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </button>

          {/* 5. Study Materials (Weak Topics & Interactive 3D Models) */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70">
            <button
              type="button"
              onClick={() => setExpanded((cur) => (cur === 'materials' ? null : 'materials'))}
              className="flex min-h-[44px] w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:text-sky-300"
            >
              <span className="flex items-center gap-2.5">
                <Layers className="h-4 w-4 text-amber-400" />
                <span>{isHindi ? 'अध्ययन सामग्री' : 'Study Materials'}</span>
              </span>
              <ChevronRight
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  expanded === 'materials' ? 'rotate-90 text-amber-400' : ''
                }`}
              />
            </button>

            {expanded === 'materials' && (
              <div className="space-y-2 border-t border-slate-800/80 px-3 py-3 text-xs">
                <p className="text-[11px] font-medium text-slate-400">
                  {isHindi ? '3D क्लासरूम मॉडल' : 'Interactive 3D Models'}
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      { id: 'globe', label: '3D Earth Globe (Geography)' },
                      { id: 'left_wall_charts', label: 'Solar System & Anatomy Charts' },
                      { id: 'right_wall_charts', label: 'Space, Physics & Math Wall Charts' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        onInspect3DObject(item.id);
                        onClose();
                      }}
                      className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-left text-slate-200 transition-colors hover:border-amber-400/70 hover:text-white disabled:opacity-50"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {unresolvedWeak.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-800 pt-2">
                    <p className="text-[11px] font-medium text-rose-300">
                      {isHindi ? 'कमज़ोर विषय (रिवीज़न)' : `Weak Topics to Revise (${unresolvedWeak.length})`}
                    </p>
                    {unresolvedWeak.slice(0, 3).map((wt) => (
                      <button
                        key={wt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          onReviseWeakTopic(wt);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-lg border border-rose-500/35 bg-rose-950/30 px-2.5 py-2 text-left text-rose-100 hover:border-rose-400"
                      >
                        <span className="truncate">{wt.topic}</span>
                        <span className="ml-2 shrink-0 text-[10px] text-rose-300">Revise</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 6. Learning History & Classroom Dialogue */}
          <button
            type="button"
            onClick={() => {
              onOpenHistory();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-900"
          >
            <span className="flex items-center gap-2.5">
              <History className="h-4 w-4 text-sky-400" />
              <span className="text-sm font-semibold text-white">
                {isHindi ? 'अध्ययन इतिहास' : 'Learning History'}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenDialogue();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-900"
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare className="h-4 w-4 text-slate-300" />
              <span className="text-sm font-medium text-slate-200">
                {isHindi ? 'कक्षा संवाद (Dialogue)' : 'Classroom Dialogue'}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </button>
        </nav>
      </aside>
    </>
  );
}
