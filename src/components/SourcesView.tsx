import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DEPARTMENTS, DEPARTMENT_MAP } from '../data/syllabus';
import type { DepartmentId, MedBossModule, PastExamSession, TaskStatus } from '../types';

interface SourcesViewProps {
  pastExams: PastExamSession[];
  medbossModules: MedBossModule[];
  onUpdatePastExam: (id: string, patch: Partial<PastExamSession>) => void;
  onUpdateMedBoss: (id: string, patch: Partial<MedBossModule>) => void;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  not_started: 'لم يبدأ',
  in_progress: 'قيد الحل',
  completed: 'مكتمل',
  needs_review: 'للمراجعة',
};

export function SourcesView({
  pastExams,
  medbossModules,
  onUpdatePastExam,
  onUpdateMedBoss,
}: SourcesViewProps) {
  const [activeTab, setActiveTab] = useState<'past_exams' | 'medboss'>('past_exams');
  const [deptFilter, setDeptFilter] = useState<DepartmentId | 'all'>('all');
  const [query, setQuery] = useState('');

  // Past Exam aggregates
  const pastDone = pastExams.filter((p) => p.status === 'completed').length;
  const pastSolvedQ = pastExams.reduce((a, p) => a + p.solvedQuestions, 0);
  const pastTotalQ = pastExams.reduce((a, p) => a + p.totalQuestions, 0);
  const scoredExams = pastExams.filter((p) => p.correctCount !== null && p.solvedQuestions > 0);
  const pastAvgAcc =
    scoredExams.length > 0
      ? Math.round(
          (scoredExams.reduce((a, p) => a + (p.correctCount || 0) / p.solvedQuestions, 0) /
            scoredExams.length) *
            100
        )
      : null;

  // MedBoss aggregates
  const mbSolvedQ = medbossModules.reduce((a, m) => a + m.solvedQuestions, 0);
  const mbTotalQ = medbossModules.reduce((a, m) => a + m.totalQuestions, 0);
  const mbCorrectQ = medbossModules.reduce((a, m) => a + m.correctCount, 0);
  const mbAvgAcc = mbSolvedQ > 0 ? Math.round((mbCorrectQ / mbSolvedQ) * 100) : null;

  const filteredPastExams = useMemo(() => {
    const q = query.trim();
    return pastExams.filter((p) => !q || p.title.includes(q) || String(p.year).includes(q));
  }, [pastExams, query]);

  const filteredMedBoss = useMemo(() => {
    const q = query.trim().toLowerCase();
    return medbossModules.filter((m) => {
      const deptMatch = deptFilter === 'all' || m.departmentId === deptFilter;
      const textMatch = !q || m.title.toLowerCase().includes(q);
      return deptMatch && textMatch;
    });
  }, [medbossModules, deptFilter, query]);

  return (
    <div className="space-y-8">
      <section className="pb-6 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#53686E] dark:text-[#98ACB2]">
            المصادر التطبيقية · الدورات السابقة وبنك الأسئلة
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
            متابعة الدورات السابقة و MedBoss
          </h1>
        </div>

        {/* Segmented Control */}
        <div className="inline-flex items-center p-1 bg-[#E9EFEF] dark:bg-[#1B282D] rounded-lg self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab('past_exams');
              setQuery('');
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'past_exams'
                ? 'bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-white'
                : 'text-[#53686E] dark:text-[#98ACB2] hover:text-[#0F1F24]'
            }`}
          >
            الدورات السابقة ({pastExams.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('medboss');
              setQuery('');
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'medboss'
                ? 'bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-white'
                : 'text-[#53686E] dark:text-[#98ACB2] hover:text-[#0F1F24]'
            }`}
          >
            بنك MedBoss ({medbossModules.length})
          </button>
        </div>
      </section>

      {/* Summary Metrics Strip */}
      {activeTab === 'past_exams' ? (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">الدورات المكتملة</div>
            <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums mt-1">
              {pastDone} / {pastExams.length}
            </div>
          </div>
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">الأسئلة المحلولة</div>
            <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums mt-1">
              {pastSolvedQ} <span className="text-sm font-normal text-[#687C82]">/ {pastTotalQ}</span>
            </div>
          </div>
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">متوسط الدقة المسجل</div>
            <div className="font-mono text-2xl font-semibold text-[#0E6B6E] dark:text-[#58C2C5] tabular-nums mt-1">
              {pastAvgAcc !== null ? `${pastAvgAcc}%` : '—'}
            </div>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">تقدم حل MedBoss</div>
            <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums mt-1">
              {mbTotalQ > 0 ? Math.round((mbSolvedQ / mbTotalQ) * 100) : 0}%
            </div>
          </div>
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">الأسئلة المحلولة</div>
            <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums mt-1">
              {mbSolvedQ} <span className="text-sm font-normal text-[#687C82]">/ {mbTotalQ}</span>
            </div>
          </div>
          <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5">
            <div className="text-xs text-[#687C82] dark:text-[#82979E]">نسبة الإجابات الصحيحة</div>
            <div className="font-mono text-2xl font-semibold text-[#0E6B6E] dark:text-[#58C2C5] tabular-nums mt-1">
              {mbAvgAcc !== null ? `${mbAvgAcc}%` : '—'}
            </div>
          </div>
        </section>
      )}

      {/* Search & Filter Toolbar */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#7B8E94] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeTab === 'past_exams'
                ? 'بحث بالسنة أو اسم الدورة...'
                : 'بحث باسم بلوك MedBoss...'
            }
            className="w-full pr-9 pl-3 py-2 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] focus:outline-none focus:border-[#0E6B6E]"
          />
        </div>

        {activeTab === 'medboss' && (
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value as DepartmentId | 'all')}
            className="px-3 py-2 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] self-start sm:self-auto"
          >
            <option value="all">كل الأقسام</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.shortName}
              </option>
            ))}
          </select>
        )}
      </section>

      {/* Data Table */}
      <section className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          {activeTab === 'past_exams' ? (
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[#F6F8F8] dark:bg-[#0F171A] border-b border-[#E2E8E7] dark:border-[#243439] text-xs font-semibold text-[#53686E] dark:text-[#98ACB2]">
                  <th className="py-3.5 px-6">الدورة الامتحانية</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">المحلول / الإجمالي</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">الإجابات الصحيحة</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">النسبة</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">الحالة</th>
                  <th className="py-3.5 px-5">ملاحظات الأخطاء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1F1] dark:divide-[#243439]">
                {filteredPastExams.map((pe) => {
                  const pct =
                    pe.correctCount !== null && pe.solvedQuestions > 0
                      ? Math.round((pe.correctCount / pe.solvedQuestions) * 100)
                      : null;
                  return (
                    <tr
                      key={pe.id}
                      className="hover:bg-[#F9FAFA] dark:hover:bg-[#182428] transition-colors"
                    >
                      <td className="py-3.5 px-6 whitespace-nowrap">
                        <div className="text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2]">
                          {pe.title}
                        </div>
                        <div className="text-xs text-[#687C82] tabular-nums font-mono">
                          {pe.year} · {pe.totalQuestions} سؤال
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <input
                          type="number"
                          min={0}
                          max={pe.totalQuestions}
                          value={pe.solvedQuestions}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Math.min(pe.totalQuestions, Number(e.target.value) || 0)
                            );
                            const status: TaskStatus =
                              val >= pe.totalQuestions
                                ? 'completed'
                                : val > 0
                                ? 'in_progress'
                                : 'not_started';
                            onUpdatePastExam(pe.id, {
                              solvedQuestions: val,
                              status,
                              solvedAt: val > 0 ? new Date().toISOString() : pe.solvedAt,
                            });
                          }}
                          className="w-20 px-2 py-1 text-center text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                        />
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <input
                          type="number"
                          min={0}
                          max={pe.solvedQuestions || pe.totalQuestions}
                          value={pe.correctCount ?? ''}
                          placeholder="—"
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              onUpdatePastExam(pe.id, { correctCount: null });
                              return;
                            }
                            const val = Math.max(
                              0,
                              Math.min(pe.totalQuestions, Number(raw) || 0)
                            );
                            onUpdatePastExam(pe.id, {
                              correctCount: val,
                              solvedQuestions: Math.max(pe.solvedQuestions, val),
                            });
                          }}
                          className="w-20 px-2 py-1 text-center text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                        />
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        {pct !== null ? (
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
                        ) : (
                          <span className="text-[#9AAAB0]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <select
                          value={pe.status}
                          onChange={(e) =>
                            onUpdatePastExam(pe.id, {
                              status: e.target.value as TaskStatus,
                              solvedQuestions:
                                e.target.value === 'completed' && pe.solvedQuestions === 0
                                  ? pe.totalQuestions
                                  : pe.solvedQuestions,
                            })
                          }
                          className="px-2 py-1 text-xs rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                        >
                          {Object.entries(STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-5 min-w-[200px]">
                        <input
                          type="text"
                          value={pe.notes}
                          onChange={(e) =>
                            onUpdatePastExam(pe.id, { notes: e.target.value })
                          }
                          placeholder="مثال: تكرار في أسئلة الغدد والنسائية"
                          className="w-full px-2.5 py-1 text-xs rounded border border-transparent hover:border-[#D4DDDD] focus:border-[#0E6B6E] focus:bg-white dark:focus:bg-[#0F171A] bg-transparent focus:outline-none"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[#F6F8F8] dark:bg-[#0F171A] border-b border-[#E2E8E7] dark:border-[#243439] text-xs font-semibold text-[#53686E] dark:text-[#98ACB2]">
                  <th className="py-3.5 px-6">البلوك / الوحدة</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">القسم</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">المحلول / الإجمالي</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">الصحيح</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">الدقة</th>
                  <th className="py-3.5 px-5 text-center whitespace-nowrap">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1F1] dark:divide-[#243439]">
                {filteredMedBoss.map((mod) => {
                  const pct =
                    mod.solvedQuestions > 0
                      ? Math.round((mod.correctCount / mod.solvedQuestions) * 100)
                      : null;
                  const dept = DEPARTMENT_MAP[mod.departmentId];
                  return (
                    <tr
                      key={mod.id}
                      className="hover:bg-[#F9FAFA] dark:hover:bg-[#182428] transition-colors"
                    >
                      <td className="py-3.5 px-6 min-w-[220px]">
                        <div className="text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2]">
                          {mod.title}
                        </div>
                        <div className="w-40 h-1 bg-[#EDF1F1] dark:bg-[#243439] rounded-full overflow-hidden mt-1.5">
                          <div
                            className="h-full bg-[#0E6B6E]"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((mod.solvedQuestions / mod.totalQuestions) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-[#53686E] dark:text-[#98ACB2] whitespace-nowrap">
                        {dept?.shortName}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                          <input
                            type="number"
                            min={0}
                            max={mod.totalQuestions}
                            value={mod.solvedQuestions}
                            onChange={(e) => {
                              const val = Math.max(
                                0,
                                Math.min(mod.totalQuestions, Number(e.target.value) || 0)
                              );
                              onUpdateMedBoss(mod.id, {
                                solvedQuestions: val,
                                status:
                                  val >= mod.totalQuestions
                                    ? 'completed'
                                    : val > 0
                                    ? 'in_progress'
                                    : 'not_started',
                                lastPracticedAt: new Date().toISOString(),
                              });
                            }}
                            className="w-16 px-2 py-1 text-center rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                          />
                          <span className="text-[#7B8E94]">/ {mod.totalQuestions}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <input
                          type="number"
                          min={0}
                          max={mod.solvedQuestions || mod.totalQuestions}
                          value={mod.correctCount}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Math.min(mod.totalQuestions, Number(e.target.value) || 0)
                            );
                            onUpdateMedBoss(mod.id, {
                              correctCount: val,
                              solvedQuestions: Math.max(mod.solvedQuestions, val),
                              lastPracticedAt: new Date().toISOString(),
                            });
                          }}
                          className="w-16 px-2 py-1 text-center text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                        />
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        {pct !== null ? (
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
                        ) : (
                          <span className="text-[#9AAAB0]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-center whitespace-nowrap">
                        <select
                          value={mod.status}
                          onChange={(e) =>
                            onUpdateMedBoss(mod.id, {
                              status: e.target.value as TaskStatus,
                              solvedQuestions:
                                e.target.value === 'completed' && mod.solvedQuestions === 0
                                  ? mod.totalQuestions
                                  : mod.solvedQuestions,
                            })
                          }
                          className="px-2 py-1 text-xs rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                        >
                          {Object.entries(STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
