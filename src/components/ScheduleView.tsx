import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { DEPARTMENTS, DEPARTMENT_MAP } from '../data/syllabus';
import {
  ARABIC_DAYS,
  addDays,
  formatArabicDate,
  formatShortArabicDate,
  getDayOfWeek,
  getTodayISO,
} from '../lib/date';
import { getSourceLabel } from '../lib/planner';
import type { DepartmentId, ScheduledTask, StudyPreferences, StudySource } from '../types';

interface ScheduleViewProps {
  preferences: StudyPreferences;
  schedule: ScheduledTask[];
  onToggleTask: (taskId: string) => void;
  onMoveTask: (taskId: string, newDate: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddTask: (task: Omit<ScheduledTask, 'id' | 'completed'>) => void;
  onOpenSetup: () => void;
}

const PLANNER_IMAGE = '/src/assets/images/exam_prep_calendar_1797709893900.jpg';

export function ScheduleView({
  preferences,
  schedule,
  onToggleTask,
  onMoveTask,
  onDeleteTask,
  onAddTask,
  onOpenSetup,
}: ScheduleViewProps) {
  const todayISO = getTodayISO();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [imgFailed, setImgFailed] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newDept, setNewDept] = useState<DepartmentId>('obgyn');
  const [newSource, setNewSource] = useState<StudySource>('theory');
  const [newHours, setNewHours] = useState(2);

  // Build 14-day window starting from (today + weekOffset*7)
  const windowDays = useMemo(() => {
    const start = addDays(todayISO, weekOffset * 7);
    return Array.from({ length: 14 }, (_, i) => addDays(start, i));
  }, [todayISO, weekOffset]);

  const tasksByDate = useMemo(() => {
    const map: Record<string, ScheduledTask[]> = {};
    for (const t of schedule) {
      if (!map[t.date]) map[t.date] = [];
      map[t.date].push(t);
    }
    return map;
  }, [schedule]);

  const selectedTasks = tasksByDate[selectedDate] || [];
  const selectedDayHours = selectedTasks.reduce((acc, t) => acc + t.estimatedHours, 0);
  const selectedDayDone = selectedTasks.filter((t) => t.completed).length;

  const totalScheduledTasks = schedule.length;
  const totalCompletedTasks = schedule.filter((t) => t.completed).length;
  const totalRemainingHours = schedule
    .filter((t) => !t.completed)
    .reduce((acc, t) => acc + t.estimatedHours, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddTask({
      date: selectedDate,
      title: newTitle.trim(),
      departmentId: newDept,
      source: newSource,
      estimatedHours: newHours,
      isCustom: true,
    });
    setNewTitle('');
  };

  return (
    <div className="space-y-8">
      {/* Header Split with subtle editorial calendar photo */}
      <section className="grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl overflow-hidden items-stretch">
        <div className="lg:col-span-8 p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-2">
            <div className="text-xs font-medium text-[#53686E] dark:text-[#98ACB2]">
              الجدول الذكي · حتى {preferences.examDate}
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              تنسيق الخطة الأسبوعية والمهام
            </h1>
            <p className="text-sm text-[#53686E] dark:text-[#98ACB2] max-w-2xl leading-relaxed">
              اختر أي يوم لمراجعة المهام الموزعة تلقائياً، نقل مهمة ليوم آخر، أو إعادة توليد
              الجدول بالكامل عند تغير ساعاتك المتاحة.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 pt-4 border-t border-[#EDF1F1] dark:border-[#243439]">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">
              إجمالي المهام المنجزة:{' '}
              <span className="font-mono font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
                {totalCompletedTasks} / {totalScheduledTasks}
              </span>
            </div>
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">
              الساعات المتبقية بالخطة:{' '}
              <span className="font-mono font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
                {Math.round(totalRemainingHours)} س
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenSetup}
              className="ms-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0B5659] dark:text-[#6ECACA] bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 hover:bg-[#DCEEEF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة تنسيق الجدول</span>
            </button>
          </div>
        </div>
        <div className="lg:col-span-4 relative min-h-[160px] bg-[#E8EFEF] dark:bg-[#1B282D] hidden lg:block">
          {!imgFailed ? (
            <img
              src={PLANNER_IMAGE}
              alt="دفتر تخطيط دراسي أسبوعي"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#DCE9E9] to-[#BFD4D4] dark:from-[#1B282D] dark:to-[#0F171A]" />
          )}
        </div>
      </section>

      {/* 14-Day Interactive Strip */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
            نظرة على الأسبوعين القادمين
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              <span>أسبوع سابق</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekOffset(0);
                setSelectedDate(todayISO);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer"
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer"
            >
              <span>أسبوع تالٍ</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {windowDays.map((iso) => {
            const list = tasksByDate[iso] || [];
            const done = list.filter((t) => t.completed).length;
            const total = list.length;
            const hours = list.reduce((acc, t) => acc + t.estimatedHours, 0);
            const isSelected = iso === selectedDate;
            const isToday = iso === todayISO;
            const isRestDay =
              preferences.restDayOfWeek >= 0 && getDayOfWeek(iso) === preferences.restDayOfWeek;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;

            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelectedDate(iso)}
                className={`text-right p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2 min-h-[104px] ${
                  isSelected
                    ? 'bg-[#0E6B6E] text-white border-[#0E6B6E]'
                    : 'bg-white dark:bg-[#141E22] border-[#E2E8E7] dark:border-[#243439] hover:border-[#0E6B6E]/50 text-[#0F1F24] dark:text-[#ECF2F2]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-xs font-medium ${
                      isSelected ? 'text-white/90' : 'text-[#53686E] dark:text-[#98ACB2]'
                    }`}
                  >
                    {ARABIC_DAYS[getDayOfWeek(iso)]}
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isSelected
                        ? 'text-white'
                        : isToday
                        ? 'text-[#0E6B6E] dark:text-[#58C2C5] font-semibold'
                        : 'text-[#687C82]'
                    }`}
                  >
                    {formatShortArabicDate(iso)}
                  </span>
                </div>

                {total === 0 ? (
                  <div
                    className={`text-xs ${
                      isSelected ? 'text-white/75' : 'text-[#7B8E94]'
                    }`}
                  >
                    {isRestDay ? 'يوم راحة' : 'بدون مهام'}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div
                      className={`text-xs font-mono tabular-nums ${
                        isSelected ? 'text-white/95' : 'text-[#354B52] dark:text-[#C5D3D6]'
                      }`}
                    >
                      {done}/{total} مهام · {hours}س
                    </div>
                    <div
                      className={`h-1 rounded-full overflow-hidden ${
                        isSelected ? 'bg-white/25' : 'bg-[#EDF1F1] dark:bg-[#243439]'
                      }`}
                    >
                      <div
                        className={`h-full transition-all ${
                          isSelected ? 'bg-white' : 'bg-[#0E6B6E]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day Panel */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl">
          <div className="px-6 py-4 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                {formatArabicDate(selectedDate)}
              </h3>
              <p className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5 tabular-nums">
                {selectedTasks.length} مهام · {selectedDayDone} منجزة · {selectedDayHours} ساعة مقدّرة
              </p>
            </div>
            <label className="text-xs text-[#687C82] dark:text-[#82979E] flex items-center gap-2">
              <span>الانتقال لتاريخ:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="px-2 py-1 text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
              />
            </label>
          </div>

          {selectedTasks.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#687C82] dark:text-[#82979E]">
              لا توجد مهام مسجلة لهذا اليوم. استخدم النموذج الجانبي لإضافة مهمة مخصصة.
            </div>
          ) : (
            <ul className="divide-y divide-[#EDF1F1] dark:divide-[#243439]">
              {selectedTasks.map((task) => {
                const dept = DEPARTMENT_MAP[task.departmentId];
                return (
                  <li
                    key={task.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex items-start gap-3 text-right flex-1 min-w-0 cursor-pointer"
                    >
                      <span className="mt-0.5 shrink-0">
                        {task.completed ? (
                          <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                        ) : (
                          <Circle className="w-5 h-5 text-[#9AAAB0] hover:text-[#0E6B6E]" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium ${
                            task.completed
                              ? 'line-through text-[#7B8E94]'
                              : 'text-[#0F1F24] dark:text-[#ECF2F2]'
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="text-xs text-[#687C82] dark:text-[#82979E] mt-1 tabular-nums">
                          {dept?.shortName} · {getSourceLabel(task.source)} · {task.estimatedHours} س
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="date"
                        value={task.date}
                        onChange={(e) => {
                          if (e.target.value) onMoveTask(task.id, e.target.value);
                        }}
                        aria-label="نقل المهمة لتاريخ آخر"
                        className="px-2 py-1 text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] text-[#475B62] dark:text-[#A9BCC2]"
                      />
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label="حذف المهمة"
                        className="p-1.5 text-[#7B8E94] hover:text-[#B91C1C] rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Add Task Form for Selected Day */}
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 space-y-4"
        >
          <h3 className="font-display text-sm font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
            إضافة مهمة في {formatShortArabicDate(selectedDate)}
          </h3>
          <label className="block space-y-1">
            <span className="text-xs text-[#53686E] dark:text-[#98ACB2]">عنوان المهمة</span>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="مثال: حل دورة أيار 2024"
              required
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] focus:outline-none focus:border-[#0E6B6E]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-[#53686E] dark:text-[#98ACB2]">القسم</span>
            <select
              value={newDept}
              onChange={(e) => setNewDept(e.target.value as DepartmentId)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#53686E] dark:text-[#98ACB2]">المصدر</span>
              <select
                value={newSource}
                onChange={(e) => setNewSource(e.target.value as StudySource)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
              >
                <option value="theory">نظري</option>
                <option value="medboss">MedBoss</option>
                <option value="past_exams">دورات سابقة</option>
                <option value="review">مراجعة</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#53686E] dark:text-[#98ACB2]">المدة (ساعات)</span>
              <input
                type="number"
                min={0.5}
                max={10}
                step={0.5}
                value={newHours}
                onChange={(e) => setNewHours(parseFloat(e.target.value) || 1)}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
              />
            </label>
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة إلى الجدول</span>
          </button>
        </form>
      </section>
    </div>
  );
}
