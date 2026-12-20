import {
  CheckCircle2,
  Circle,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ArrowLeft,
  CalendarClock,
  Minus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEPARTMENTS, DEPARTMENT_MAP } from '../data/syllabus';
import {
  addDays,
  diffDays,
  formatArabicDate,
  formatDuration,
  getTodayISO,
} from '../lib/date';
import {
  getActiveBlocksForDate,
  getPhaseInfo,
  getSourceLabel,
  previewRebalanceOverdue,
} from '../lib/planner';
import type {
  DailyLog,
  DepartmentId,
  NavTab,
  ScheduledTask,
  StudyPlanBlock,
  StudyPreferences,
  StudySource,
} from '../types';

interface TodayViewProps {
  preferences: StudyPreferences;
  planBlocks: StudyPlanBlock[];
  schedule: ScheduledTask[];
  dailyLogs: Record<string, DailyLog>;
  streakDays: number;
  onToggleTask: (taskId: string) => void;
  onPostponeTask: (taskId: string, toDate: string) => void;
  onAddQuickTask: (task: Omit<ScheduledTask, 'id' | 'completed'>) => void;
  onLogMinutes: (date: string, deltaMinutes: number) => void;
  onLogQuestions: (date: string, deltaQuestions: number) => void;
  onNavigate: (tab: NavTab) => void;
  onStartDeptQuiz: (deptId: DepartmentId) => void;
  onApplyRebalance: (nextSchedule: ScheduledTask[], movedCount: number) => void;
}

export function TodayView({
  preferences,
  planBlocks,
  schedule,
  dailyLogs,
  streakDays,
  onToggleTask,
  onPostponeTask,
  onAddQuickTask,
  onLogMinutes,
  onLogQuestions,
  onNavigate,
  onStartDeptQuiz,
  onApplyRebalance,
}: TodayViewProps) {
  const todayISO = getTodayISO();
  const tomorrowISO = addDays(todayISO, 1);
  const daysRemaining = Math.max(0, diffDays(todayISO, preferences.examDate));
  const phase = getPhaseInfo(todayISO, preferences.startDate, preferences.examDate);
  const activeBlocks = getActiveBlocksForDate(planBlocks, todayISO);

  const todayTasks = schedule.filter((t) => t.date === todayISO);
  const overdueTasks = schedule.filter((t) => t.date < todayISO && !t.completed);
  const upcomingTasks = schedule
    .filter((t) => t.date > todayISO && !t.completed)
    .slice(0, 4);

  const completedTodayCount = todayTasks.filter((t) => t.completed).length;
  const totalTodayCount = todayTasks.length;
  const todayLog = dailyLogs[todayISO] || {
    date: todayISO,
    minutesStudied: 0,
    questionsSolved: 0,
    tasksCompleted: 0,
    targetMinutes: preferences.dailyHours * 60,
  };

  const hoursStudied = +(todayLog.minutesStudied / 60).toFixed(1);
  const targetHours = preferences.dailyHours;
  const timeProgress = Math.min(100, Math.round((todayLog.minutesStudied / (targetHours * 60)) * 100));
  const questionsProgress = Math.min(
    100,
    Math.round((todayLog.questionsSolved / Math.max(1, preferences.dailyQuestionTarget)) * 100)
  );
  const taskProgress =
    totalTodayCount > 0 ? Math.round((completedTodayCount / totalTodayCount) * 100) : 0;

  // Quick add task state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDept, setNewDept] = useState<DepartmentId>('internal');
  const [newSource, setNewSource] = useState<StudySource>('theory');
  const [newHours, setNewHours] = useState(2);

  // Study Focus Timer state
  const [timerMode, setTimerMode] = useState<'pomodoro' | 'stopwatch'>('pomodoro');
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const pomodoroTargetSeconds = 50 * 60;

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleSaveTimerSession = () => {
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
    onLogMinutes(todayISO, minutes);
    setTimerRunning(false);
    setElapsedSeconds(0);
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddQuickTask({
      date: todayISO,
      title: newTitle.trim(),
      departmentId: newDept,
      source: newSource,
      estimatedHours: newHours,
      isCustom: true,
    });
    setNewTitle('');
    setShowAddForm(false);
  };

  const displaySeconds =
    timerMode === 'pomodoro' ? Math.max(0, pomodoroTargetSeconds - elapsedSeconds) : elapsedSeconds;

  const greetingName = preferences.studentName ? `، ${preferences.studentName}` : '';

  return (
    <div className="space-y-8">
      {/* Top Context & Countdown Banner */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E2E8E7] dark:border-[#243439]">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-medium text-[#53686E] dark:text-[#98ACB2] flex flex-wrap items-center gap-2">
            <span>{formatArabicDate(todayISO)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeBlocks.length > 0
                ? activeBlocks.map((b) => b.title).join(' + ')
                : phase.name}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1F24] dark:text-[#ECF2F2] text-balance">
            مرحباً بك في يومك الدراسي{greetingName}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-sm text-[#53686E] dark:text-[#98ACB2] leading-relaxed">
            <span>{phase.description}</span>
            <button
              type="button"
              onClick={() => onNavigate('annual')}
              className="text-xs font-semibold text-[#0E6B6E] dark:text-[#58C2C5] hover:underline whitespace-nowrap cursor-pointer"
            >
              تخصيص خطة العام ←
            </button>
          </div>
        </div>

        <div className="flex items-center gap-6 shrink-0 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl px-6 py-4">
          <div>
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">متبقي على الامتحان</div>
            <div className="font-display text-2xl font-bold text-[#0E6B6E] dark:text-[#58C2C5] tabular-nums mt-0.5">
              {daysRemaining} <span className="text-sm font-medium text-[#53686E] dark:text-[#98ACB2]">يوم</span>
            </div>
          </div>
          <div className="h-10 w-px bg-[#E2E8E7] dark:bg-[#243439]" />
          <div>
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">الموعد المستهدف</div>
            <div className="font-mono text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums mt-1">
              {preferences.examDate}
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Flat KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#53686E] dark:text-[#98ACB2]">
            <span>مهام اليوم المنجزة</span>
            <span className="font-mono tabular-nums">{taskProgress}%</span>
          </div>
          <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
            {completedTodayCount} / {totalTodayCount}
          </div>
          <div className="h-1.5 bg-[#EDF1F1] dark:bg-[#243439] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#0E6B6E] transition-all duration-300"
              style={{ width: `${taskProgress}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#53686E] dark:text-[#98ACB2]">
            <span>ساعات الدراسة اليوم</span>
            <span className="font-mono tabular-nums">{timeProgress}%</span>
          </div>
          <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
            {hoursStudied} <span className="text-sm font-normal text-[#687C82]">/ {targetHours} س</span>
          </div>
          <div className="h-1.5 bg-[#EDF1F1] dark:bg-[#243439] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#2E7D5B] transition-all duration-300"
              style={{ width: `${timeProgress}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#53686E] dark:text-[#98ACB2]">
            <span>الأسئلة المحلولة اليوم</span>
            <span className="font-mono tabular-nums">{questionsProgress}%</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
              {todayLog.questionsSolved}{' '}
              <span className="text-sm font-normal text-[#687C82]">
                / {preferences.dailyQuestionTarget}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onLogQuestions(todayISO, -5)}
                aria-label="إنقاص 5 أسئلة"
                className="w-7 h-7 flex items-center justify-center rounded-md border border-[#D4DDDD] dark:border-[#2E4046] text-[#475B62] dark:text-[#A9BCC2] hover:bg-[#F3F6F6] dark:hover:bg-[#1E2B30] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onLogQuestions(todayISO, 10)}
                aria-label="إضافة 10 أسئلة"
                className="px-2 h-7 text-xs font-mono font-medium rounded-md bg-[#EDF6F6] dark:bg-[#0E6B6E]/25 text-[#0B5659] dark:text-[#6ECACA] hover:bg-[#DCEEEF] cursor-pointer"
              >
                +10
              </button>
            </div>
          </div>
          <div className="h-1.5 bg-[#EDF1F1] dark:bg-[#243439] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1D5B79] transition-all duration-300"
              style={{ width: `${questionsProgress}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#53686E] dark:text-[#98ACB2]">
            <span>الالتزام المتتالي</span>
            <span>يومي</span>
          </div>
          <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
            {streakDays}{' '}
            <span className="text-sm font-normal text-[#687C82]">
              {streakDays === 1 ? 'يوم' : 'أيام'}
            </span>
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">
            {streakDays > 0
              ? 'استمرارية ممتازة، حافظ على وتيرتك اليوم.'
              : 'أنجز أول مهمة أو جلسة تركيز لبدء السلسلة.'}
          </div>
        </div>
      </section>

      {/* Main Split: Tasks Queue (8 cols) + Focus Timer & Upcoming (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Overdue Tasks Alert (Calm hairline surface, no thick left bar!) */}
          {overdueTasks.length > 0 && (
            <div className="bg-[#FDF8F1] dark:bg-[#2B2114] border border-[#ECD6B5] dark:border-[#5E4521] rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[#8A530B] dark:text-[#F0C078]">
                  لديك {overdueTasks.length} مهمة متأخرة من أيام سابقة
                </div>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      const preview = previewRebalanceOverdue(schedule, preferences, todayISO);
                      onApplyRebalance(preview.nextSchedule, preview.affectedTasksCount);
                    }}
                    className="text-xs font-semibold text-[#8A530B] dark:text-[#F0C078] underline underline-offset-4 hover:opacity-80 cursor-pointer"
                  >
                    إعادة توزيع تلقائي على بقية العام
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('annual')}
                    className="text-xs font-medium text-[#8A530B]/85 dark:text-[#DFC191] hover:underline cursor-pointer"
                  >
                    معاينة
                  </button>
                </div>
              </div>
              <div className="divide-y divide-[#ECD6B5]/70 dark:divide-[#5E4521]/70">
                {overdueTasks.slice(0, 3).map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#3B2608] dark:text-[#F5E1BE] truncate">
                        {task.title}
                      </div>
                      <div className="text-xs text-[#8A530B]/80 dark:text-[#DFC191] mt-0.5 tabular-nums">
                        {DEPARTMENT_MAP[task.departmentId]?.shortName} · مجدولة {task.date}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg border border-[#D8B480] dark:border-[#78592C] text-[#7A4A0B] dark:text-[#F0C078] hover:bg-white/60 dark:hover:bg-black/20 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      تحديد كمنجزة
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Today's Agenda */}
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl">
            <div className="px-6 py-4 border-b border-[#E2E8E7] dark:border-[#243439] flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                  مهام اليوم المطلوبة
                </h2>
                <p className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5">
                  الأولوية لإتمام المهام الأساسية ثم حل أسئلة القسم.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0B5659] dark:text-[#6ECACA] bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 hover:bg-[#DCEEEF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة مهمة</span>
              </button>
            </div>

            {showAddForm && (
              <form
                onSubmit={handleQuickAddSubmit}
                className="px-6 py-4 bg-[#F6F8F8] dark:bg-[#0F171A] border-b border-[#E2E8E7] dark:border-[#243439] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="عنوان المهمة (مثال: مراجعة محاضرة النزوف التوليدية)"
                    className="sm:col-span-6 px-3 py-2 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] focus:outline-none focus:border-[#0E6B6E]"
                    required
                  />
                  <select
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value as DepartmentId)}
                    className="sm:col-span-3 px-2.5 py-2 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.shortName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value as StudySource)}
                    className="sm:col-span-3 px-2.5 py-2 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                  >
                    <option value="theory">دراسة نظرية</option>
                    <option value="medboss">MedBoss</option>
                    <option value="past_exams">دورات سابقة</option>
                    <option value="review">مراجعة واختبار</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-[#53686E] dark:text-[#98ACB2]">
                    <span>المدة المقدّرة (ساعات):</span>
                    <input
                      type="number"
                      min={0.5}
                      max={8}
                      step={0.5}
                      value={newHours}
                      onChange={(e) => setNewHours(parseFloat(e.target.value) || 1)}
                      className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="px-3 py-1.5 text-xs text-[#53686E] hover:text-[#0F1F24] cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-medium text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg cursor-pointer"
                    >
                      حفظ في اليوم
                    </button>
                  </div>
                </div>
              </form>
            )}

            {todayTasks.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-3">
                <p className="text-sm font-medium text-[#0F1F24] dark:text-[#ECF2F2]">
                  لا توجد مهام مجدولة لهذا اليوم (يوم راحة أو تم إنجاز الكل).
                </p>
                <p className="text-xs text-[#687C82] dark:text-[#82979E]">
                  يمكنك إضافة مهمة اختيارية، حل اختبار تجريبي سريع، أو معاينة الجدول الأسبوعي.
                </p>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('exams')}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0E6B6E] rounded-lg hover:bg-[#0B5659] cursor-pointer"
                  >
                    بدء اختبار تجريبي
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('schedule')}
                    className="px-4 py-2 text-xs font-medium text-[#475B62] dark:text-[#A9BCC2] border border-[#D4DDDD] dark:border-[#2E4046] rounded-lg hover:bg-[#F6F8F8] dark:hover:bg-[#1E2B30] cursor-pointer"
                  >
                    عرض الجدول
                  </button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-[#EDF1F1] dark:divide-[#243439]">
                {todayTasks.map((task) => {
                  const dept = DEPARTMENT_MAP[task.departmentId];
                  return (
                    <li
                      key={task.id}
                      className="px-6 py-4 flex items-start sm:items-center justify-between gap-4 hover:bg-[#F9FAFA] dark:hover:bg-[#182428] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        className="flex items-start gap-3.5 text-right flex-1 min-w-0 cursor-pointer"
                      >
                        <span className="mt-0.5 shrink-0">
                          {task.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                          ) : (
                            <Circle className="w-5 h-5 text-[#9AAAB0] hover:text-[#0E6B6E]" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-sm font-medium leading-snug ${
                              task.completed
                                ? 'line-through text-[#7B8E94]'
                                : 'text-[#0F1F24] dark:text-[#ECF2F2]'
                            }`}
                          >
                            {task.title}
                          </div>
                          <div className="text-xs text-[#687C82] dark:text-[#82979E] mt-1 flex flex-wrap items-center gap-2 tabular-nums">
                            <span>{dept?.shortName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{getSourceLabel(task.source)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{task.estimatedHours} س</span>
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {!task.completed && (
                          <>
                            <button
                              type="button"
                              onClick={() => onStartDeptQuiz(task.departmentId)}
                              className="hidden sm:inline-flex px-2.5 py-1.5 text-xs text-[#0B5659] dark:text-[#6ECACA] hover:bg-[#EDF6F6] dark:hover:bg-[#0E6B6E]/20 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              اختبر نفسك
                            </button>
                            <button
                              type="button"
                              onClick={() => onPostponeTask(task.id, tomorrowISO)}
                              title="تأجيل إلى الغد"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#687C82] dark:text-[#98ACB2] hover:text-[#0F1F24] dark:hover:text-white border border-transparent hover:border-[#D4DDDD] dark:hover:border-[#2E4046] rounded-md whitespace-nowrap cursor-pointer"
                            >
                              <CalendarClock className="w-3.5 h-3.5" />
                              <span>للغد</span>
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Side Column: Focus Timer & Upcoming */}
        <div className="lg:col-span-4 space-y-6">
          {/* Study Timer */}
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                مؤقت التركيز
              </h2>
              <div className="flex items-center bg-[#F3F6F6] dark:bg-[#0F171A] p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setElapsedSeconds(0);
                    setTimerMode('pomodoro');
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    timerMode === 'pomodoro'
                      ? 'bg-white dark:bg-[#1C2A2F] text-[#0F1F24] dark:text-white font-medium'
                      : 'text-[#687C82]'
                  }`}
                >
                  50 دقيقة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setElapsedSeconds(0);
                    setTimerMode('stopwatch');
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    timerMode === 'stopwatch'
                      ? 'bg-white dark:bg-[#1C2A2F] text-[#0F1F24] dark:text-white font-medium'
                      : 'text-[#687C82]'
                  }`}
                >
                  مفتوح
                </button>
              </div>
            </div>

            <div className="py-4 text-center">
              <div className="font-mono text-4xl font-semibold tracking-wider text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
                {formatDuration(displaySeconds)}
              </div>
              <div className="text-xs text-[#687C82] dark:text-[#82979E] mt-1.5">
                {timerRunning
                  ? 'جلسة قيد التسجيل — ركّز دون مقاطعة'
                  : 'يُضاف الوقت المسجل تلقائياً لإحصائيات اليوم'}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg transition-colors cursor-pointer"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{timerRunning ? 'إيقاف مؤقت' : 'بدء الجلسة'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSeconds(0);
                }}
                aria-label="إعادة ضبط المؤقت"
                className="p-2.5 rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] text-[#53686E] dark:text-[#A9BCC2] hover:bg-[#F6F8F8] dark:hover:bg-[#1E2B30] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {elapsedSeconds >= 60 && (
              <button
                type="button"
                onClick={handleSaveTimerSession}
                className="w-full py-2 text-xs font-medium text-[#0B5659] dark:text-[#6ECACA] bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 rounded-lg hover:bg-[#DCEEEF] cursor-pointer"
              >
                حفظ +{Math.max(1, Math.round(elapsedSeconds / 60))} دقيقة في سجل اليوم
              </button>
            )}

            <div className="pt-4 border-t border-[#EDF1F1] dark:border-[#243439] flex items-center justify-between text-xs">
              <span className="text-[#687C82] dark:text-[#82979E]">إضافة سريعة لوقت منجز:</span>
              <div className="flex items-center gap-1.5">
                {[30, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onLogMinutes(todayISO, mins)}
                    className="px-2.5 py-1 font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] text-[#354B52] dark:text-[#C5D3D6] hover:border-[#0E6B6E] cursor-pointer"
                  >
                    +{mins}د
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Upcoming Preview */}
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                القادم في جدولك
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0E6B6E] dark:text-[#58C2C5] hover:underline cursor-pointer"
              >
                <span>الجدول الكامل</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            {upcomingTasks.length === 0 ? (
              <p className="text-xs text-[#687C82]">لا توجد مهام قادمة مجدولة.</p>
            ) : (
              <ul className="divide-y divide-[#EDF1F1] dark:divide-[#243439]">
                {upcomingTasks.map((t) => (
                  <li key={t.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="text-sm font-medium text-[#0F1F24] dark:text-[#ECF2F2] line-clamp-1">
                      {t.title}
                    </div>
                    <div className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5 tabular-nums">
                      {DEPARTMENT_MAP[t.departmentId]?.shortName} ·{' '}
                      <span className="font-mono">{t.date}</span> · {t.estimatedHours} س
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
