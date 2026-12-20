import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { QUESTION_BANK } from '../data/questionBank';
import { DEPARTMENTS, DEPARTMENT_MAP } from '../data/syllabus';
import { formatDuration } from '../lib/date';
import type { DepartmentId, ExamAttempt, QuizQuestion } from '../types';

interface MockExamsViewProps {
  attempts: ExamAttempt[];
  initialDept?: DepartmentId | 'mixed' | null;
  onClearInitialDept?: () => void;
  onSaveAttempt: (attempt: ExamAttempt) => void;
}

const BANNER_IMAGE = '/src/assets/images/mock_test_banner_1797709894011.jpg';

type ScreenMode = 'hub' | 'running' | 'review';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function MockExamsView({
  attempts,
  initialDept,
  onClearInitialDept,
  onSaveAttempt,
}: MockExamsViewProps) {
  const [screen, setScreen] = useState<ScreenMode>('hub');
  const [feedbackMode, setFeedbackMode] = useState<'instant' | 'exam'>('instant');
  const [activeMode, setActiveMode] = useState<DepartmentId | 'mixed'>('obgyn');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastAttempt, setLastAttempt] = useState<ExamAttempt | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const startQuiz = (mode: DepartmentId | 'mixed') => {
    const pool =
      mode === 'mixed'
        ? shuffle(QUESTION_BANK).slice(0, 16)
        : shuffle(QUESTION_BANK.filter((q) => q.departmentId === mode));
    setActiveMode(mode);
    setQuestions(pool);
    setCurrentIdx(0);
    setAnswers({});
    setElapsedSeconds(0);
    setLastAttempt(null);
    setScreen('running');
  };

  useEffect(() => {
    if (initialDept) {
      startQuiz(initialDept);
      onClearInitialDept?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDept]);

  useEffect(() => {
    if (screen !== 'running') return;
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [screen]);

  const finishQuiz = () => {
    const correctCount = questions.reduce(
      (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
      0
    );
    const attempt: ExamAttempt = {
      id: `att-${Date.now()}`,
      date: new Date().toISOString(),
      mode: activeMode,
      totalQuestions: questions.length,
      correctCount,
      durationSeconds: elapsedSeconds,
      answers,
      questionIds: questions.map((q) => q.id),
    };
    setLastAttempt(attempt);
    onSaveAttempt(attempt);
    setScreen('review');
  };

  const viewPastAttempt = (att: ExamAttempt) => {
    const qList = att.questionIds
      .map((id) => QUESTION_BANK.find((q) => q.id === id))
      .filter((q): q is QuizQuestion => Boolean(q));
    if (qList.length === 0) return;
    setActiveMode(att.mode);
    setQuestions(qList);
    setAnswers(att.answers);
    setElapsedSeconds(att.durationSeconds);
    setLastAttempt(att);
    setScreen('review');
  };

  // RUNNING QUIZ SCREEN
  if (screen === 'running' && questions[currentIdx]) {
    const q = questions[currentIdx];
    const selected = answers[q.id];
    const isAnswered = selected !== undefined;
    const showFeedback = feedbackMode === 'instant' && isAnswered;
    const answeredCount = Object.keys(answers).length;
    const modeLabel =
      activeMode === 'mixed' ? 'اختبار شامل مختلط' : DEPARTMENT_MAP[activeMode]?.name;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Quiz Top Status */}
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">
              {modeLabel} · سؤال{' '}
              <span className="font-mono tabular-nums">
                {currentIdx + 1}/{questions.length}
              </span>
            </div>
            <div className="text-xs text-[#53686E] dark:text-[#98ACB2] mt-0.5 tabular-nums">
              أجبت عن {answeredCount} من {questions.length} · نمط{' '}
              {feedbackMode === 'instant' ? 'الشرح الفوري' : 'الامتحان الصامت'}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 font-mono text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
              <Clock className="w-4 h-4 text-[#0E6B6E]" />
              <span>{formatDuration(elapsedSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={finishQuiz}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg cursor-pointer whitespace-nowrap"
            >
              إنهاء وتصحيح
            </button>
          </div>
        </div>

        {/* Question Card */}
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 md:p-8 space-y-6">
          <div className="text-xs text-[#687C82] dark:text-[#82979E] flex items-center gap-2">
            <span>{DEPARTMENT_MAP[q.departmentId]?.shortName}</span>
            <span aria-hidden="true">·</span>
            <span>{q.difficulty}</span>
            <span aria-hidden="true">·</span>
            <span>{q.reference}</span>
          </div>

          <h2 className="font-display text-lg md:text-xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] leading-relaxed">
            {q.stem}
          </h2>

          <div className="space-y-2.5">
            {q.options.map((opt, idx) => {
              const isChosen = selected === idx;
              const isCorrect = idx === q.correctIndex;
              let btnStyle =
                'bg-white dark:bg-[#0F171A] border-[#D4DDDD] dark:border-[#2E4046] text-[#1E3137] dark:text-[#DCE6E8] hover:border-[#0E6B6E]/60';
              if (showFeedback) {
                if (isCorrect) {
                  btnStyle =
                    'bg-[#EEF7F1] dark:bg-[#143020] border-[#15803D] text-[#14532D] dark:text-[#A3E4B5]';
                } else if (isChosen && !isCorrect) {
                  btnStyle =
                    'bg-[#FDF2F2] dark:bg-[#331818] border-[#B91C1C] text-[#7F1D1D] dark:text-[#F5B0B0]';
                }
              } else if (isChosen) {
                btnStyle =
                  'bg-[#EDF6F6] dark:bg-[#0E6B6E]/25 border-[#0E6B6E] text-[#0B5659] dark:text-[#8AE0E0]';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (showFeedback) return;
                    setAnswers((prev) => ({ ...prev, [q.id]: idx }));
                  }}
                  className={`w-full text-right px-4 py-3.5 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer ${btnStyle}`}
                >
                  <span className="font-mono text-xs font-semibold mt-0.5 shrink-0 opacity-80">
                    {['أ', 'ب', 'ج', 'د'][idx]}.
                  </span>
                  <span className="text-sm leading-relaxed flex-1">{opt}</span>
                  {showFeedback && isCorrect && (
                    <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                  )}
                  {showFeedback && isChosen && !isCorrect && (
                    <XCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {showFeedback && (
            <div className="p-4 rounded-lg bg-[#F6F8F8] dark:bg-[#0F171A] border border-[#DCE5E5] dark:border-[#243439] space-y-1.5">
              <div className="text-xs font-semibold text-[#0E6B6E] dark:text-[#58C2C5]">
                {selected === q.correctIndex ? 'إجابة صحيحة — التوضيح السريري:' : 'الشرح السريري للإجابة الصحيحة:'}
              </div>
              <p className="text-sm text-[#354B52] dark:text-[#C5D3D6] leading-relaxed">
                {q.explanation}
              </p>
            </div>
          )}

          {/* Question Navigator & Controls */}
          <div className="pt-4 border-t border-[#EDF1F1] dark:border-[#243439] flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              disabled={currentIdx === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] disabled:opacity-40 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>السابق</span>
            </button>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {questions.map((item, i) => {
                const ans = answers[item.id] !== undefined;
                const isCur = i === currentIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentIdx(i)}
                    className={`w-7 h-7 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                      isCur
                        ? 'bg-[#0E6B6E] text-white border-[#0E6B6E]'
                        : ans
                        ? 'bg-[#EDF6F6] dark:bg-[#0E6B6E]/25 border-[#0E6B6E]/40 text-[#0B5659] dark:text-[#7CD3D3]'
                        : 'bg-white dark:bg-[#0F171A] border-[#D4DDDD] dark:border-[#2E4046] text-[#687C82]'
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            {currentIdx < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => i + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg cursor-pointer"
              >
                <span>التالي</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={finishQuiz}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116631] rounded-lg cursor-pointer"
              >
                <span>عرض النتيجة</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // REVIEW SCREEN
  if (screen === 'review' && lastAttempt) {
    const accuracy =
      lastAttempt.totalQuestions > 0
        ? Math.round((lastAttempt.correctCount / lastAttempt.totalQuestions) * 100)
        : 0;
    const modeLabel =
      activeMode === 'mixed' ? 'اختبار شامل مختلط' : DEPARTMENT_MAP[activeMode]?.name;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">نتيجة الاختبار التجريبي</div>
            <h1 className="font-display text-2xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              {modeLabel}
            </h1>
            <div className="text-xs text-[#53686E] dark:text-[#98ACB2] tabular-nums">
              المدة: <span className="font-mono">{formatDuration(lastAttempt.durationSeconds)}</span>{' '}
              · الإجابات الصحيحة: {lastAttempt.correctCount} من {lastAttempt.totalQuestions}
            </div>
          </div>
          <div className="flex items-center gap-5 shrink-0">
            <div className="text-center">
              <div
                className={`font-mono text-4xl font-bold tabular-nums ${
                  accuracy >= 75
                    ? 'text-[#15803D] dark:text-[#65C484]'
                    : accuracy >= 60
                    ? 'text-[#B45309] dark:text-[#F0B462]'
                    : 'text-[#B91C1C] dark:text-[#EF8585]'
                }`}
              >
                {accuracy}%
              </div>
              <div className="text-xs text-[#687C82] mt-0.5">
                {accuracy >= 75 ? 'أداء ممتاز' : accuracy >= 60 ? 'مستوى جيد' : 'يحتاج مراجعة'}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => startQuiz(activeMode)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E6B6E] rounded-lg hover:bg-[#0B5659] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة الاختبار</span>
              </button>
              <button
                type="button"
                onClick={() => setScreen('hub')}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer whitespace-nowrap"
              >
                العودة للقائمة
              </button>
            </div>
          </div>
        </div>

        {/* Full Question-by-Question Review */}
        <div className="space-y-4">
          {questions.map((q, idx) => {
            const chosen = answers[q.id];
            const isCorrect = chosen === q.correctIndex;
            return (
              <div
                key={q.id}
                className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 md:p-6 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2] leading-relaxed">
                    <span className="font-mono text-[#687C82] ml-2">{idx + 1}.</span>
                    {q.stem}
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      isCorrect
                        ? 'text-[#15803D] dark:text-[#65C484]'
                        : 'text-[#B91C1C] dark:text-[#EF8585]'
                    }`}
                  >
                    {isCorrect ? 'صحيح' : chosen === undefined ? 'غير مجاب' : 'خطأ'}
                  </span>
                </div>
                <div className="text-xs space-y-1">
                  <div className="text-[#15803D] dark:text-[#65C484]">
                    الإجابة الصحيحة: {q.options[q.correctIndex]}
                  </div>
                  {!isCorrect && chosen !== undefined && (
                    <div className="text-[#B91C1C] dark:text-[#EF8585]">
                      اختيارك: {q.options[chosen]}
                    </div>
                  )}
                </div>
                <p className="text-xs text-[#475B62] dark:text-[#A9BCC2] bg-[#F6F8F8] dark:bg-[#0F171A] rounded-lg p-3 leading-relaxed">
                  {q.explanation}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // HUB SCREEN
  return (
    <div className="space-y-8">
      <section className="grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl overflow-hidden items-stretch">
        <div className="lg:col-span-8 p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-2">
            <div className="text-xs font-medium text-[#53686E] dark:text-[#98ACB2]">
              بنك حالات سريرية عربية · {QUESTION_BANK.length} سؤال تفاعلي موثّق
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              الاختبارات التجريبية لكل قسم
            </h1>
            <p className="text-sm text-[#53686E] dark:text-[#98ACB2] max-w-2xl leading-relaxed">
              تدرّب على حالات سريرية مشابهة للامتحان الوطني السوري و MedBoss مع توقيت مباشر، شرح
              تفصيلي للإجابات، وحفظ تاريخ كل محاولة في إحصائياتك.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-[#EDF1F1] dark:border-[#243439]">
            <div className="inline-flex items-center p-0.5 bg-[#E9EFEF] dark:bg-[#1B282D] rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setFeedbackMode('instant')}
                className={`px-3 py-1.5 rounded-md cursor-pointer whitespace-nowrap ${
                  feedbackMode === 'instant'
                    ? 'bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-white font-semibold'
                    : 'text-[#53686E] dark:text-[#98ACB2]'
                }`}
              >
                نمط الشرح الفوري
              </button>
              <button
                type="button"
                onClick={() => setFeedbackMode('exam')}
                className={`px-3 py-1.5 rounded-md cursor-pointer whitespace-nowrap ${
                  feedbackMode === 'exam'
                    ? 'bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-white font-semibold'
                    : 'text-[#53686E] dark:text-[#98ACB2]'
                }`}
              >
                نمط الامتحان الصامت
              </button>
            </div>
            <button
              type="button"
              onClick={() => startQuiz('mixed')}
              className="ms-auto inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>بدء محاكاة شاملة (16 سؤال)</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="lg:col-span-4 relative min-h-[160px] bg-[#E8EFEF] dark:bg-[#1B282D] hidden lg:block">
          {!imgFailed ? (
            <img
              src={BANNER_IMAGE}
              alt="ساعة توقيت وبطاقات مراجعة سريرية"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#DCE9E9] to-[#BFD4D4] dark:from-[#1B282D] dark:to-[#0F171A]" />
          )}
        </div>
      </section>

      {/* Department Quiz Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {DEPARTMENTS.map((dept) => {
          const count = QUESTION_BANK.filter((q) => q.departmentId === dept.id).length;
          const deptAttempts = attempts.filter((a) => a.mode === dept.id);
          const best =
            deptAttempts.length > 0
              ? Math.max(
                  ...deptAttempts.map((a) =>
                    Math.round((a.correctCount / Math.max(1, a.totalQuestions)) * 100)
                  )
                )
              : null;

          return (
            <div
              key={dept.id}
              className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
                  {count} حالات سريرية · وزن {dept.examSharePercent}%
                </div>
                <h3 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                  {dept.shortName}
                </h3>
                <div className="text-xs text-[#53686E] dark:text-[#98ACB2] tabular-nums">
                  {best !== null
                    ? `أفضل نتيجة: ${best}% (${deptAttempts.length} محاولة)`
                    : 'لم يتم إجراء اختبار بعد'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => startQuiz(dept.id)}
                className="w-full py-2 px-3 text-xs font-semibold text-[#0B5659] dark:text-[#6ECACA] bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 hover:bg-[#DCEEEF] rounded-lg transition-colors cursor-pointer"
              >
                ابدأ اختبار {dept.shortName}
              </button>
            </div>
          );
        })}
      </section>

      {/* Past Attempts Table */}
      <section className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8E7] dark:border-[#243439]">
          <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
            سجل الاختبارات التجريبية السابقة
          </h2>
        </div>
        {attempts.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[#687C82] dark:text-[#82979E]">
            ستظهر جميع محاولاتك ودرجاتك هنا فور إنهاء أول اختبار تجريبي.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[#F6F8F8] dark:bg-[#0F171A] border-b border-[#E2E8E7] dark:border-[#243439] text-xs font-semibold text-[#53686E] dark:text-[#98ACB2]">
                  <th className="py-3 px-6">القسم</th>
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4 text-center">النتيجة</th>
                  <th className="py-3 px-4 text-center">النسبة</th>
                  <th className="py-3 px-4 text-center">المدة</th>
                  <th className="py-3 px-6 text-center">مراجعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1F1] dark:divide-[#243439] text-sm">
                {[...attempts].reverse().map((att) => {
                  const pct = Math.round((att.correctCount / Math.max(1, att.totalQuestions)) * 100);
                  const modeName =
                    att.mode === 'mixed' ? 'شامل مختلط' : DEPARTMENT_MAP[att.mode]?.shortName;
                  return (
                    <tr key={att.id} className="hover:bg-[#F9FAFA] dark:hover:bg-[#182428]">
                      <td className="py-3 px-6 font-medium text-[#0F1F24] dark:text-[#ECF2F2]">
                        {modeName}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-[#687C82] tabular-nums">
                        {att.date.slice(0, 10)}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs tabular-nums">
                        {att.correctCount} / {att.totalQuestions}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs font-semibold tabular-nums">
                        <span
                          className={
                            pct >= 75
                              ? 'text-[#15803D] dark:text-[#65C484]'
                              : pct >= 60
                              ? 'text-[#B45309] dark:text-[#F0B462]'
                              : 'text-[#B91C1C] dark:text-[#EF8585]'
                          }
                        >
                          {pct}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs text-[#687C82] tabular-nums">
                        {formatDuration(att.durationSeconds)}
                      </td>
                      <td className="py-3 px-6 text-center">
                        <button
                          type="button"
                          onClick={() => viewPastAttempt(att)}
                          className="text-xs font-medium text-[#0E6B6E] dark:text-[#58C2C5] hover:underline cursor-pointer"
                        >
                          عرض الشرح
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
