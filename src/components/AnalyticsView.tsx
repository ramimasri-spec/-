import { Download, RotateCcw, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DEPARTMENTS, DEPARTMENT_MAP } from '../data/syllabus';
import { addDays, formatShortArabicDate, getTodayISO } from '../lib/date';
import type {
  AppState,
  DailyLog,
  ExamAttempt,
  MedBossModule,
  PastExamSession,
  SyllabusTopic,
} from '../types';

interface AnalyticsViewProps {
  state: AppState;
  topics: SyllabusTopic[];
  pastExams: PastExamSession[];
  medbossModules: MedBossModule[];
  dailyLogs: Record<string, DailyLog>;
  examAttempts: ExamAttempt[];
  onExportBackup: () => void;
  onImportBackup: (text: string) => void;
  onResetAll: () => void;
}

export function AnalyticsView({
  state,
  topics,
  pastExams,
  medbossModules,
  dailyLogs,
  examAttempts,
  onExportBackup,
  onImportBackup,
  onResetAll,
}: AnalyticsViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const todayISO = getTodayISO();

  // Last 14 days activity data
  const last14Days = useMemo(() => {
    return Array.from({ length: 14 }, (_, idx) => {
      const iso = addDays(todayISO, idx - 13);
      const log = dailyLogs[iso];
      return {
        date: iso,
        label: formatShortArabicDate(iso),
        hours: log ? +(log.minutesStudied / 60).toFixed(1) : 0,
        questions: log ? log.questionsSolved : 0,
        tasks: log ? log.tasksCompleted : 0,
      };
    });
  }, [dailyLogs, todayISO]);

  // Department readiness chart data
  const deptReadiness = useMemo(() => {
    return DEPARTMENTS.map((d) => {
      const list = topics.filter((t) => t.departmentId === d.id);
      const total = list.length * 3;
      const done = list.reduce(
        (acc, t) =>
          acc + (t.theoryDone ? 1 : 0) + (t.medbossDone ? 1 : 0) + (t.pastExamsDone ? 1 : 0),
        0
      );
      const mbList = medbossModules.filter((m) => m.departmentId === d.id);
      const mbSolved = mbList.reduce((a, m) => a + m.solvedQuestions, 0);
      const mbCorrect = mbList.reduce((a, m) => a + m.correctCount, 0);

      return {
        name: d.shortName,
        completion: total > 0 ? Math.round((done / total) * 100) : 0,
        medbossAcc: mbSolved > 0 ? Math.round((mbCorrect / mbSolved) * 100) : 0,
      };
    });
  }, [topics, medbossModules]);

  // Mock test score trend
  const attemptTrend = useMemo(() => {
    return examAttempts.slice(-10).map((a, idx) => ({
      index: `#${idx + 1}`,
      score: Math.round((a.correctCount / Math.max(1, a.totalQuestions)) * 100),
      label: a.mode === 'mixed' ? 'شامل' : DEPARTMENT_MAP[a.mode]?.shortName || '',
    }));
  }, [examAttempts]);

  // Overall KPIs
  const totalMinutes = Object.values(dailyLogs).reduce((a, l) => a + l.minutesStudied, 0);
  const totalHoursAll = +(totalMinutes / 60).toFixed(1);
  const totalQuestionsAll =
    Object.values(dailyLogs).reduce((a, l) => a + l.questionsSolved, 0) +
    medbossModules.reduce((a, m) => a + m.solvedQuestions, 0);
  const totalChecks = topics.length * 3;
  const doneChecks = topics.reduce(
    (acc, t) =>
      acc + (t.theoryDone ? 1 : 0) + (t.medbossDone ? 1 : 0) + (t.pastExamsDone ? 1 : 0),
    0
  );
  const overallPercent = totalChecks > 0 ? Math.round((doneChecks / totalChecks) * 100) : 0;
  const completedPastPapers = pastExams.filter((p) => p.status === 'completed').length;

  const avgDailyHours14 = +(
    last14Days.reduce((a, d) => a + d.hours, 0) / 14
  ).toFixed(1);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const tooltipStyle = {
    backgroundColor: state.preferences.darkMode ? '#141E22' : '#FFFFFF',
    borderColor: state.preferences.darkMode ? '#243439' : '#E2E8E7',
    borderRadius: '8px',
    fontSize: '12px',
    color: state.preferences.darkMode ? '#ECF2F2' : '#0F1F24',
  };

  return (
    <div className="space-y-8">
      <section className="pb-6 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#53686E] dark:text-[#98ACB2]">
            تحليل الأداء اليومي · إحصائيات دقيقة ومحدثة فورياً
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
            الإحصائيات وتقدم الاستعداد للامتحان
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير نسخة احتياطية</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>استيراد نسخة</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </section>

      {/* Top Overall KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">نسبة إتمام المنهج الكلي</div>
          <div className="font-mono text-2xl font-semibold text-[#0E6B6E] dark:text-[#58C2C5] tabular-nums">
            {overallPercent}%
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
            {doneChecks} / {totalChecks} خطوة منجزة
          </div>
        </div>
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">إجمالي ساعات الدراسة المسجلة</div>
          <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
            {totalHoursAll} س
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
            المعدل اليومي (آخر 14 يوماً): {avgDailyHours14} س
          </div>
        </div>
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">الأسئلة المحلولة</div>
          <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
            {totalQuestionsAll}
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">
            شاملة السجل اليومي و MedBoss
          </div>
        </div>
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">الدورات السابقة المكتملة</div>
          <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
            {completedPastPapers} / {pastExams.length}
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
            اختبارات تجريبية مسجلة: {examAttempts.length}
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              ساعات الدراسة اليومية (آخر 14 يوماً)
            </h2>
            <p className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5 tabular-nums">
              الهدف اليومي المحدد: {state.preferences.dailyHours} ساعات
            </p>
          </div>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={last14Days} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E7" opacity={0.4} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#687C82' }} />
                <YAxis tick={{ fontSize: 11, fill: '#687C82' }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="hours" name="ساعات الدراسة" fill="#0E6B6E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              الأسئلة المحلولة يومياً (آخر 14 يوماً)
            </h2>
            <p className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5 tabular-nums">
              الهدف اليومي: {state.preferences.dailyQuestionTarget} سؤال
            </p>
          </div>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={last14Days} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E7" opacity={0.4} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#687C82' }} />
                <YAxis tick={{ fontSize: 11, fill: '#687C82' }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="questions" name="الأسئلة" fill="#1D5B79" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Department Readiness & Quiz Trend */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              نسبة الإنجاز حسب كل قسم (%)
            </h2>
            <p className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5">
              مقارنة النظري + MedBoss + الدورات لكل اختصاص سريري
            </p>
          </div>
          <div className="h-72 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={deptReadiness}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 24, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E7" opacity={0.4} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#687C82' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={90}
                  tick={{ fontSize: 11, fill: '#687C82' }}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="completion" name="نسبة الإنجاز %" fill="#2E7D5B" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 space-y-4 flex flex-col">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              تطور درجات الاختبارات التجريبية
            </h2>
            <p className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5">
              آخر 10 محاولات مسجلة في التطبيق
            </p>
          </div>
          {attemptTrend.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center text-sm text-[#687C82] dark:text-[#82979E] py-10">
              أنجز اختباراً تجريبياً واحداً على الأقل لبدء رسم منحنى التطور.
            </div>
          ) : (
            <div className="h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={attemptTrend} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E7" opacity={0.4} />
                  <XAxis dataKey="index" tick={{ fontSize: 11, fill: '#687C82' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#687C82' }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line
                    type="monotone"
                    dataKey="score"
                    name="النسبة %"
                    stroke="#8C4A5E"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Safe Data Management Footer Row */}
      <section className="pt-4 border-t border-[#E2E8E7] dark:border-[#243439] flex flex-wrap items-center justify-between gap-4 text-xs text-[#687C82] dark:text-[#82979E]">
        <span>جميع بياناتك محفوظة محلياً في المتصفح. يمكنك تصدير نسخة احتياطية JSON في أي وقت.</span>
        {confirmReset ? (
          <div className="flex items-center gap-3">
            <span className="text-[#B91C1C] dark:text-[#EF8585] font-medium">
              تأكيد تصفير كافة السجلات؟
            </span>
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onResetAll();
              }}
              className="px-3 py-1.5 rounded-md bg-[#B91C1C] text-white font-medium hover:bg-[#991B1B] cursor-pointer"
            >
              نعم، إعادة ضبط
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-1.5 rounded-md border border-[#D4DDDD] dark:border-[#2E4046] text-[#475B62] dark:text-[#A9BCC2] cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 text-[#B91C1C] dark:text-[#EF8585] hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط البيانات</span>
          </button>
        )}
      </section>
    </div>
  );
}
