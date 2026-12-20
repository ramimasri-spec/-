import { Calendar, Clock, Check, ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { ARABIC_DAYS, diffDays, formatArabicDate, getTodayISO } from '../lib/date';
import type { StudyPreferences } from '../types';

interface SetupWizardProps {
  initialPreferences: StudyPreferences;
  isModal?: boolean;
  onComplete: (prefs: StudyPreferences, regenerateSchedule: boolean) => void;
  onCancel?: () => void;
}

const HERO_IMAGE = '/src/assets/images/medical_desk_hero_1797709893829.jpg';

export function SetupWizard({
  initialPreferences,
  isModal = false,
  onComplete,
  onCancel,
}: SetupWizardProps) {
  const [studentName, setStudentName] = useState(initialPreferences.studentName);
  const [examDate, setExamDate] = useState(initialPreferences.examDate || '2027-12-15');
  const [dailyHours, setDailyHours] = useState(initialPreferences.dailyHours);
  const [dailyQuestionTarget, setDailyQuestionTarget] = useState(
    initialPreferences.dailyQuestionTarget
  );
  const [restDayOfWeek, setRestDayOfWeek] = useState(initialPreferences.restDayOfWeek);
  const [includeMedBoss, setIncludeMedBoss] = useState(initialPreferences.includeMedBoss);
  const [includePastExams, setIncludePastExams] = useState(initialPreferences.includePastExams);
  const [regenerate, setRegenerate] = useState(true);
  const [imgFailed, setImgFailed] = useState(false);

  const todayISO = getTodayISO();
  const daysLeft = Math.max(1, diffDays(todayISO, examDate));
  const restDaysPerWeek = restDayOfWeek >= 0 ? 1 : 0;
  const effectiveDays = Math.round((daysLeft / 7) * (7 - restDaysPerWeek));
  const totalStudyHours = effectiveDays * dailyHours;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete(
      {
        ...initialPreferences,
        studentName: studentName.trim(),
        examDate,
        startDate: isModal ? initialPreferences.startDate : todayISO,
        dailyHours: Math.max(1, Math.min(14, Number(dailyHours) || 6)),
        dailyQuestionTarget: Math.max(5, Math.min(250, Number(dailyQuestionTarget) || 40)),
        restDayOfWeek,
        includeMedBoss,
        includePastExams,
        setupCompleted: true,
      },
      regenerate
    );
  };

  return (
    <div
      className={
        isModal
          ? 'fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px] overflow-y-auto'
          : 'min-h-screen bg-[#F6F8F8] dark:bg-[#0D1417] text-[#0F1F24] dark:text-[#ECF2F2] flex items-center justify-center p-4 md:p-8'
      }
    >
      <div className="w-full max-w-5xl bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Visual Editorial Side */}
        <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#0E6B6E] flex flex-col justify-end overflow-hidden">
          {!imgFailed ? (
            <img
              src={HERO_IMAGE}
              alt="مكتب دراسة طبي مرتب للاستعداد للامتحان الوطني السوري"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#0E6B6E] via-[#0B5054] to-[#08393D]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#082426]/90 via-[#082426]/45 to-[#082426]/15" />
          <div className="relative z-10 p-7 md:p-9 text-white space-y-4">
            <div className="text-xs font-medium text-white/80 tracking-wide">
              مسار الوطني · التحضير المنظم للطب البشري
            </div>
            <h1 className="font-display text-2xl md:text-3xl font-bold leading-snug text-balance">
              خطة واضحة يوم بيوم حتى قاعة الامتحان
            </h1>
            <p className="text-sm text-white/85 leading-relaxed max-w-sm">
              نسّق الأقسام الثمانية، الدورات السابقة، وبنك أسئلة MedBoss ضمن جدول واقعي يتكيف مع
              وقتك اليومي حتى تاريخ الامتحان.
            </p>
            <div className="pt-4 border-t border-white/20 flex items-center gap-6 text-sm tabular-nums">
              <div>
                <div className="text-white/70 text-xs">المدة المتبقية</div>
                <div className="font-mono font-semibold text-lg mt-0.5">{daysLeft} يوماً</div>
              </div>
              <div className="h-8 w-px bg-white/20" />
              <div>
                <div className="text-white/70 text-xs">الساعات المتاحة</div>
                <div className="font-mono font-semibold text-lg mt-0.5">{totalStudyHours} ساعة</div>
              </div>
            </div>
          </div>
        </div>

        {/* Form Side */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 p-7 md:p-10 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                {isModal ? 'تعديل إعدادات الجدول الدراسي' : 'إعداد خطتك الدراسية الأولى'}
              </h2>
              <p className="text-sm text-[#53686E] dark:text-[#98ACB2] mt-1">
                يمكنك تغيير أي خيار لاحقاً في أي وقت دون فقدان تقدمك المسجل.
              </p>
            </div>
            {isModal && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="text-sm text-[#53686E] hover:text-[#0F1F24] dark:text-[#98ACB2] dark:hover:text-white px-3 py-1.5 rounded-lg border border-[#E2E8E7] dark:border-[#243439] whitespace-nowrap shrink-0 cursor-pointer"
              >
                إغلاق
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#2A3F45] dark:text-[#C5D3D6]">
                اسمك (اختياري)
              </span>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="مثال: د. رامي"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-[#ECF2F2] focus:outline-none focus:ring-2 focus:ring-[#0E6B6E]/30 focus:border-[#0E6B6E]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#2A3F45] dark:text-[#C5D3D6] flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#0E6B6E]" />
                تاريخ الامتحان المتوقع
              </span>
              <input
                type="date"
                value={examDate}
                min={todayISO}
                onChange={(e) => setExamDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-[#ECF2F2] focus:outline-none focus:ring-2 focus:ring-[#0E6B6E]/30 focus:border-[#0E6B6E]"
              />
              <span className="block text-xs text-[#687C82] dark:text-[#82979E]">
                {formatArabicDate(examDate)}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#2A3F45] dark:text-[#C5D3D6] flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#0E6B6E]" />
                  ساعات الدراسة اليومية
                </span>
                <span className="font-mono font-semibold text-[#0E6B6E] dark:text-[#4BB5B8] tabular-nums">
                  {dailyHours} س
                </span>
              </span>
              <input
                type="range"
                min={2}
                max={12}
                step={0.5}
                value={dailyHours}
                onChange={(e) => setDailyHours(parseFloat(e.target.value))}
                className="w-full accent-[#0E6B6E] mt-2 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-[#687C82] dark:text-[#82979E] font-mono tabular-nums">
                <span>2 س</span>
                <span>6 س</span>
                <span>12 س</span>
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#2A3F45] dark:text-[#C5D3D6]">
                الهدف اليومي لعدد الأسئلة
              </span>
              <input
                type="number"
                min={5}
                max={250}
                value={dailyQuestionTarget}
                onChange={(e) => setDailyQuestionTarget(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-[#ECF2F2] focus:outline-none focus:ring-2 focus:ring-[#0E6B6E]/30 focus:border-[#0E6B6E]"
              />
              <span className="block text-xs text-[#687C82] dark:text-[#82979E]">
                سؤال يومياً من MedBoss والدورات
              </span>
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-sm font-medium text-[#2A3F45] dark:text-[#C5D3D6] block">
              يوم الراحة الأسبوعي
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'بدون راحة', value: -1 },
                ...ARABIC_DAYS.map((name, idx) => ({ label: name, value: idx })),
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRestDayOfWeek(opt.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    restDayOfWeek === opt.value
                      ? 'bg-[#0E6B6E] text-white border-[#0E6B6E]'
                      : 'bg-white dark:bg-[#0F171A] text-[#475B62] dark:text-[#98ACB2] border-[#D4DDDD] dark:border-[#2E4046] hover:border-[#0E6B6E]/50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-[#E2E8E7] dark:border-[#243439] space-y-2.5">
            <span className="text-sm font-medium text-[#2A3F45] dark:text-[#C5D3D6] block">
              المصادر المدمجة في الجدول
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIncludeMedBoss(!includeMedBoss)}
                className={`flex items-center justify-between px-3.5 py-2.5 text-sm rounded-lg border text-right transition-colors cursor-pointer ${
                  includeMedBoss
                    ? 'bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 border-[#0E6B6E]/50 text-[#0B5659] dark:text-[#6ECACA]'
                    : 'bg-white dark:bg-[#0F171A] border-[#D4DDDD] dark:border-[#2E4046] text-[#53686E]'
                }`}
              >
                <span>إدراج بلوكات MedBoss</span>
                {includeMedBoss && <Check className="w-4 h-4 shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => setIncludePastExams(!includePastExams)}
                className={`flex items-center justify-between px-3.5 py-2.5 text-sm rounded-lg border text-right transition-colors cursor-pointer ${
                  includePastExams
                    ? 'bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 border-[#0E6B6E]/50 text-[#0B5659] dark:text-[#6ECACA]'
                    : 'bg-white dark:bg-[#0F171A] border-[#D4DDDD] dark:border-[#2E4046] text-[#53686E]'
                }`}
              >
                <span>إدراج الدورات السابقة</span>
                {includePastExams && <Check className="w-4 h-4 shrink-0" />}
              </button>
            </div>

            {isModal && (
              <label className="flex items-center gap-2 pt-2 text-sm text-[#475B62] dark:text-[#A9BCC2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={regenerate}
                  onChange={(e) => setRegenerate(e.target.checked)}
                  className="accent-[#0E6B6E] w-4 h-4 rounded"
                />
                <span>إعادة توزيع المهام غير المنجزة تلقائياً حسب الخطة الجديدة</span>
              </label>
            )}
          </div>

          <div className="pt-2 flex items-center justify-between gap-4">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">
              يتم الحفظ تلقائياً في متصفحك مع خيار النسخ الاحتياطي.
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isModal ? 'حفظ وتحديث الخطة' : 'إنشاء جدولي الدراسي'}</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
