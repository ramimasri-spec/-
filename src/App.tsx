/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  FileSearch,
  LayoutDashboard,
  Layers,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { AnnualPlanView } from './components/AnnualPlanView';
import { DepartmentsView } from './components/DepartmentsView';
import { MockExamsView } from './components/MockExamsView';
import { NotebookStudioView } from './components/NotebookStudioView';
import { ScheduleView } from './components/ScheduleView';
import { SetupWizard } from './components/SetupWizard';
import { SourcesView } from './components/SourcesView';
import { TodayView } from './components/TodayView';
import { addDays, diffDays, getTodayISO } from './lib/date';
import {
  generateDefaultPlanBlocks,
  generateScheduleFromBlocks,
} from './lib/planner';
import {
  createInitialState,
  exportBackupJSON,
  loadState,
  parseBackupJSON,
  saveState,
} from './lib/storage';
import type {
  AppState,
  DepartmentId,
  ExamAttempt,
  MedBossModule,
  NavTab,
  PastExamSession,
  ScheduledTask,
  StudyPlanBlock,
  StudyPreferences,
  SyllabusTopic,
} from './types';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'today', label: 'خطة اليوم', icon: LayoutDashboard },
  { id: 'annual', label: 'الخطة السنوية', icon: CalendarRange },
  { id: 'schedule', label: 'الجدول الأسبوعي', icon: CalendarDays },
  { id: 'departments', label: 'الأقسام والمنهج', icon: BookOpen },
  { id: 'sources', label: 'الدورات و MedBoss', icon: Layers },
  { id: 'notebook', label: 'استوديو المذاكرة', icon: FileSearch },
  { id: 'exams', label: 'اختبارات تجريبية', icon: ClipboardCheck },
  { id: 'analytics', label: 'الإحصائيات والتقدم', icon: BarChart3 },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quizTargetDept, setQuizTargetDept] = useState<DepartmentId | 'mixed' | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Persist to localStorage whenever state updates
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', Boolean(state.preferences.darkMode));
  }, [state.preferences.darkMode]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const todayISO = getTodayISO();
  const daysRemaining = Math.max(0, diffDays(todayISO, state.preferences.examDate));

  // Compute study streak dynamically from dailyLogs
  const streakDays = useMemo(() => {
    let count = 0;
    let cursor = todayISO;
    // Allow streak to stay alive if today has no activity yet but yesterday did
    const todayLog = state.dailyLogs[cursor];
    const hasTodayActivity =
      todayLog && (todayLog.minutesStudied > 0 || todayLog.tasksCompleted > 0 || todayLog.questionsSolved > 0);
    if (!hasTodayActivity) {
      cursor = addDays(cursor, -1);
    }
    for (let i = 0; i < 365; i++) {
      const log = state.dailyLogs[cursor];
      if (log && (log.minutesStudied > 0 || log.tasksCompleted > 0 || log.questionsSolved > 0)) {
        count++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }
    return count;
  }, [state.dailyLogs, todayISO]);

  // Handlers
  const handleCompleteSetup = (prefs: StudyPreferences, regenerateSchedule: boolean) => {
    setState((prev) => {
      if (!regenerateSchedule) {
        return { ...prev, preferences: prefs };
      }
      const nextBlocks = generateDefaultPlanBlocks(
        prefs,
        prev.topics,
        prev.pastExams,
        prev.medbossModules
      );
      const nextSchedule = generateScheduleFromBlocks(
        prefs,
        nextBlocks,
        prev.topics,
        prev.pastExams,
        prev.medbossModules,
        prev.schedule
      );
      return {
        ...prev,
        preferences: prefs,
        planBlocks: nextBlocks,
        schedule: nextSchedule,
      };
    });
    setShowSetupModal(false);
    showToast(regenerateSchedule ? 'تم إنشاء وتحديث خطتك السنوية وجدولك اليومي.' : 'تم حفظ الإعدادات.');
  };

  const handleApplyPlanBlocks = (
    blocks: StudyPlanBlock[],
    taskMoves?: Record<string, string>
  ) => {
    setState((prev) => {
      const movedExisting =
        taskMoves && Object.keys(taskMoves).length > 0
          ? prev.schedule.map((t) =>
              taskMoves[t.id] ? { ...t, date: taskMoves[t.id] } : t
            )
          : prev.schedule;
      const nextSchedule = generateScheduleFromBlocks(
        prev.preferences,
        blocks,
        prev.topics,
        prev.pastExams,
        prev.medbossModules,
        movedExisting
      );
      return {
        ...prev,
        planBlocks: blocks,
        schedule: nextSchedule,
      };
    });
    showToast('تم اعتماد وتطبيق الخطة السنوية بنجاح.');
  };

  const handleApplyRebalance = (nextSchedule: ScheduledTask[], movedCount: number) => {
    setState((prev) => ({
      ...prev,
      schedule: nextSchedule,
    }));
    showToast(`تمت إعادة توزيع ${movedCount} مهمة تلقائياً على الأيام القادمة.`);
  };

  const handleToggleTask = (taskId: string) => {
    setState((prev) => {
      let toggledToCompleted = false;
      const nextSchedule = prev.schedule.map((t) => {
        if (t.id !== taskId) return t;
        toggledToCompleted = !t.completed;
        return {
          ...t,
          completed: !t.completed,
          completedAt: !t.completed ? new Date().toISOString() : undefined,
        };
      });

      const curLog = prev.dailyLogs[todayISO] || {
        date: todayISO,
        minutesStudied: 0,
        questionsSolved: 0,
        tasksCompleted: 0,
        targetMinutes: prev.preferences.dailyHours * 60,
      };

      const nextLog = {
        ...curLog,
        tasksCompleted: Math.max(0, curLog.tasksCompleted + (toggledToCompleted ? 1 : -1)),
      };

      return {
        ...prev,
        schedule: nextSchedule,
        dailyLogs: { ...prev.dailyLogs, [todayISO]: nextLog },
      };
    });
  };

  const handleMoveTask = (taskId: string, newDate: string) => {
    setState((prev) => ({
      ...prev,
      schedule: prev.schedule.map((t) => (t.id === taskId ? { ...t, date: newDate } : t)),
    }));
    showToast('تم نقل المهمة إلى التاريخ الجديد.');
  };

  const handleDeleteTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      schedule: prev.schedule.filter((t) => t.id !== taskId),
    }));
  };

  const handleAddTask = (task: Omit<ScheduledTask, 'id' | 'completed'>) => {
    setState((prev) => ({
      ...prev,
      schedule: [
        ...prev.schedule,
        {
          ...task,
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          completed: false,
        },
      ],
    }));
    showToast('تمت إضافة المهمة إلى الجدول.');
  };

  const handleLogMinutes = (date: string, deltaMinutes: number) => {
    setState((prev) => {
      const cur = prev.dailyLogs[date] || {
        date,
        minutesStudied: 0,
        questionsSolved: 0,
        tasksCompleted: 0,
        targetMinutes: prev.preferences.dailyHours * 60,
      };
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [date]: { ...cur, minutesStudied: Math.max(0, cur.minutesStudied + deltaMinutes) },
        },
      };
    });
    showToast(`تم تسجيل +${deltaMinutes} دقيقة دراسة.`);
  };

  const handleLogQuestions = (date: string, deltaQuestions: number) => {
    setState((prev) => {
      const cur = prev.dailyLogs[date] || {
        date,
        minutesStudied: 0,
        questionsSolved: 0,
        tasksCompleted: 0,
        targetMinutes: prev.preferences.dailyHours * 60,
      };
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [date]: { ...cur, questionsSolved: Math.max(0, cur.questionsSolved + deltaQuestions) },
        },
      };
    });
  };

  const handleUpdateTopic = (topicId: string, patch: Partial<SyllabusTopic>) => {
    setState((prev) => ({
      ...prev,
      topics: prev.topics.map((t) => (t.id === topicId ? { ...t, ...patch } : t)),
    }));
  };

  const handleUpdatePastExam = (id: string, patch: Partial<PastExamSession>) => {
    setState((prev) => ({
      ...prev,
      pastExams: prev.pastExams.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const handleUpdateMedBoss = (id: string, patch: Partial<MedBossModule>) => {
    setState((prev) => ({
      ...prev,
      medbossModules: prev.medbossModules.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const handleSaveAttempt = (attempt: ExamAttempt) => {
    setState((prev) => {
      const curLog = prev.dailyLogs[todayISO] || {
        date: todayISO,
        minutesStudied: 0,
        questionsSolved: 0,
        tasksCompleted: 0,
        targetMinutes: prev.preferences.dailyHours * 60,
      };
      const addedMinutes = Math.round(attempt.durationSeconds / 60);
      return {
        ...prev,
        examAttempts: [...prev.examAttempts, attempt],
        dailyLogs: {
          ...prev.dailyLogs,
          [todayISO]: {
            ...curLog,
            questionsSolved: curLog.questionsSolved + attempt.totalQuestions,
            minutesStudied: curLog.minutesStudied + addedMinutes,
          },
        },
      };
    });
    showToast('تم حفظ نتيجة الاختبار وتحديث إحصائيات اليوم.');
  };

  const handleStartDeptQuiz = (deptId: DepartmentId) => {
    setQuizTargetDept(deptId);
    setActiveTab('exams');
    setMobileMenuOpen(false);
  };

  const handleToggleDarkMode = () => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, darkMode: !prev.preferences.darkMode },
    }));
  };

  const handleExportBackup = () => {
    exportBackupJSON(state);
    showToast('تم تحميل النسخة الاحتياطية بنجاح.');
  };

  const handleImportBackup = (text: string) => {
    const parsed = parseBackupJSON(text);
    if (!parsed) {
      showToast('تعذّر قراءة ملف النسخة الاحتياطية.');
      return;
    }
    setState(parsed);
    showToast('تم استيراد بياناتك بنجاح.');
  };

  const handleResetAll = () => {
    const fresh = createInitialState();
    setState(fresh);
    setActiveTab('today');
    showToast('تم إعادة ضبط البيانات بالكامل.');
  };

  // First-run Schedule Setup Wizard
  if (!state.preferences.setupCompleted) {
    return (
      <SetupWizard
        initialPreferences={state.preferences}
        onComplete={handleCompleteSetup}
      />
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-[#F6F8F8] dark:bg-[#0D1417] text-[#0F1F24] dark:text-[#ECF2F2] flex">
      {/* Desktop Sidebar (RTL Right Side) */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-white dark:bg-[#141E22] border-l border-[#E2E8E7] dark:border-[#243439] sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-[#E2E8E7] dark:border-[#243439]">
          <span className="font-display text-lg font-bold tracking-tight text-[#0F1F24] dark:text-white whitespace-nowrap shrink-0">
            مسار الوطني
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#EDF6F6] dark:bg-[#0E6B6E]/25 text-[#0B5659] dark:text-[#78D3D3] font-semibold'
                    : 'text-[#475B62] dark:text-[#9CB0B6] hover:bg-[#F3F6F6] dark:hover:bg-[#1B282D] font-medium'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2E8E7] dark:border-[#243439] space-y-3">
          <div className="px-2 space-y-0.5">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">موعد الامتحان الوطني</div>
            <div className="font-mono text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
              {state.preferences.examDate}
            </div>
            <div className="text-xs text-[#0E6B6E] dark:text-[#58C2C5] tabular-nums">
              متبقي {daysRemaining} يوماً
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSetupModal(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#354B52] dark:text-[#C5D3D6] border border-[#D4DDDD] dark:border-[#2E4046] rounded-lg hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>تعديل الجدول</span>
            </button>
            <button
              type="button"
              onClick={handleToggleDarkMode}
              aria-label="تبديل المظهر الفاتح والداكن"
              className="p-2 rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] text-[#354B52] dark:text-[#C5D3D6] hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer shrink-0"
            >
              {state.preferences.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-white dark:bg-[#141E22] h-full flex flex-col border-l border-[#E2E8E7] dark:border-[#243439]">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[#E2E8E7] dark:border-[#243439]">
              <span className="font-display text-base font-bold text-[#0F1F24] dark:text-white">
                مسار الوطني
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="إغلاق القائمة"
                className="p-1.5 text-[#53686E] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-lg cursor-pointer ${
                      isActive
                        ? 'bg-[#EDF6F6] dark:bg-[#0E6B6E]/25 text-[#0B5659] dark:text-[#78D3D3] font-semibold'
                        : 'text-[#475B62] dark:text-[#9CB0B6]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E2E8E7] dark:border-[#243439] flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowSetupModal(true);
                }}
                className="flex-1 py-2 px-3 text-xs font-medium border border-[#D4DDDD] dark:border-[#2E4046] rounded-lg cursor-pointer"
              >
                تعديل الجدول
              </button>
              <button
                type="button"
                onClick={handleToggleDarkMode}
                aria-label="تبديل المظهر"
                className="p-2 border border-[#D4DDDD] dark:border-[#2E4046] rounded-lg cursor-pointer"
              >
                {state.preferences.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean 3-Zone Top Header */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 dark:bg-[#141E22]/95 backdrop-blur-xs border-b border-[#E2E8E7] dark:border-[#243439] px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden p-2 -mr-2 text-[#475B62] dark:text-[#A9BCC2] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2] whitespace-nowrap truncate">
              {activeNavMeta?.label}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-[#687C82] dark:text-[#82979E] whitespace-nowrap shrink-0 tabular-nums">
            <span>الامتحان الوطني السوري</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{state.preferences.examDate}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#0E6B6E] dark:text-[#58C2C5]">
              {daysRemaining} يوماً
            </span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('exams')}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              اختبار سريع
            </button>
          </div>
        </header>

        <main
          className={`flex-1 w-full mx-auto px-4 md:px-8 ${
            activeTab === 'notebook'
              ? 'max-w-[1440px] py-4 md:py-5'
              : 'max-w-6xl py-6 md:py-8'
          }`}
        >
          {activeTab === 'today' && (
            <TodayView
              preferences={state.preferences}
              planBlocks={state.planBlocks}
              schedule={state.schedule}
              dailyLogs={state.dailyLogs}
              streakDays={streakDays}
              onToggleTask={handleToggleTask}
              onPostponeTask={handleMoveTask}
              onAddQuickTask={handleAddTask}
              onLogMinutes={handleLogMinutes}
              onLogQuestions={handleLogQuestions}
              onNavigate={setActiveTab}
              onStartDeptQuiz={handleStartDeptQuiz}
              onApplyRebalance={handleApplyRebalance}
            />
          )}

          {activeTab === 'annual' && (
            <AnnualPlanView
              preferences={state.preferences}
              planBlocks={state.planBlocks}
              topics={state.topics}
              pastExams={state.pastExams}
              medbossModules={state.medbossModules}
              schedule={state.schedule}
              onApplyPlanBlocks={handleApplyPlanBlocks}
              onToggleTask={handleToggleTask}
              onMoveTask={handleMoveTask}
              onAddTask={handleAddTask}
              onApplyRebalance={handleApplyRebalance}
            />
          )}

          {activeTab === 'schedule' && (
            <ScheduleView
              preferences={state.preferences}
              schedule={state.schedule}
              onToggleTask={handleToggleTask}
              onMoveTask={handleMoveTask}
              onDeleteTask={handleDeleteTask}
              onAddTask={handleAddTask}
              onOpenSetup={() => setShowSetupModal(true)}
            />
          )}

          {activeTab === 'departments' && (
            <DepartmentsView
              topics={state.topics}
              onUpdateTopic={handleUpdateTopic}
              onStartDeptQuiz={handleStartDeptQuiz}
            />
          )}

          {activeTab === 'sources' && (
            <SourcesView
              pastExams={state.pastExams}
              medbossModules={state.medbossModules}
              onUpdatePastExam={handleUpdatePastExam}
              onUpdateMedBoss={handleUpdateMedBoss}
            />
          )}

          {activeTab === 'notebook' && (
            <NotebookStudioView onAddTaskToToday={handleAddTask} />
          )}

          {activeTab === 'exams' && (
            <MockExamsView
              attempts={state.examAttempts}
              initialDept={quizTargetDept}
              onClearInitialDept={() => setQuizTargetDept(null)}
              onSaveAttempt={handleSaveAttempt}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              state={state}
              topics={state.topics}
              pastExams={state.pastExams}
              medbossModules={state.medbossModules}
              dailyLogs={state.dailyLogs}
              examAttempts={state.examAttempts}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetAll={handleResetAll}
            />
          )}
        </main>
      </div>

      {/* Edit Schedule Modal */}
      {showSetupModal && (
        <SetupWizard
          initialPreferences={state.preferences}
          isModal
          onComplete={handleCompleteSetup}
          onCancel={() => setShowSetupModal(false)}
        />
      )}

      {/* Subtle Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#0F1F24] text-white dark:bg-[#ECF2F2] dark:text-[#0F1F24] text-xs font-medium whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
