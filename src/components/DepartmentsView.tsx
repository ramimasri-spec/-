import { CheckSquare, Square, ArrowLeft, Plus, ClipboardCheck } from 'lucide-react';
import { useState } from 'react';
import { DEPARTMENTS, DEPARTMENT_MAP } from '../data/syllabus';
import type { DepartmentId, SyllabusTopic } from '../types';

interface DepartmentsViewProps {
  topics: SyllabusTopic[];
  onUpdateTopic: (topicId: string, patch: Partial<SyllabusTopic>) => void;
  onStartDeptQuiz: (deptId: DepartmentId) => void;
}

export function DepartmentsView({
  topics,
  onUpdateTopic,
  onStartDeptQuiz,
}: DepartmentsViewProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<DepartmentId>('obgyn');
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  const selectedDept = DEPARTMENT_MAP[selectedDeptId];
  const deptTopics = topics.filter((t) => t.departmentId === selectedDeptId);

  const getDeptStats = (deptId: DepartmentId) => {
    const list = topics.filter((t) => t.departmentId === deptId);
    const totalChecks = list.length * 3;
    const doneChecks = list.reduce(
      (acc, t) =>
        acc + (t.theoryDone ? 1 : 0) + (t.medbossDone ? 1 : 0) + (t.pastExamsDone ? 1 : 0),
      0
    );
    const theoryDone = list.filter((t) => t.theoryDone).length;
    return {
      totalTopics: list.length,
      theoryDone,
      percent: totalChecks > 0 ? Math.round((doneChecks / totalChecks) * 100) : 0,
    };
  };

  const selectedStats = getDeptStats(selectedDeptId);

  return (
    <div className="space-y-8">
      <section className="pb-6 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#53686E] dark:text-[#98ACB2]">
            منهج الامتحان الوطني السوري للطب · 8 أقسام رئيسية
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
            الأقسام السريرية والمواضيع المطلوبة
          </h1>
        </div>
        <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
          إجمالي المواضيع المنهجية: {topics.length} محور أساسي
        </div>
      </section>

      {/* Department Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {DEPARTMENTS.map((dept) => {
          const stats = getDeptStats(dept.id);
          const isActive = dept.id === selectedDeptId;
          return (
            <button
              key={dept.id}
              type="button"
              onClick={() => setSelectedDeptId(dept.id)}
              className={`text-right p-5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
                isActive
                  ? 'bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 border-[#0E6B6E] dark:border-[#4BB5B8]'
                  : 'bg-white dark:bg-[#141E22] border-[#E2E8E7] dark:border-[#243439] hover:border-[#0E6B6E]/45'
              }`}
            >
              <div className="space-y-1.5">
                <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
                  وزن الامتحان {dept.examSharePercent}% · ~{dept.estimatedQuestions} سؤال
                </div>
                <div className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                  {dept.shortName}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[#53686E] dark:text-[#98ACB2]">
                    {stats.theoryDone}/{stats.totalTopics} نظري
                  </span>
                  <span className="font-mono font-semibold text-[#0F1F24] dark:text-[#ECF2F2]">
                    {stats.percent}%
                  </span>
                </div>
                <div className="h-1.5 bg-[#E6EDED] dark:bg-[#243439] rounded-full overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${stats.percent}%`,
                      backgroundColor: dept.colorHex,
                    }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Selected Department Detail Table */}
      <section className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl overflow-hidden">
        <div className="p-6 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
              نسبة الإنجاز الكلي بالقسم: {selectedStats.percent}% · {selectedDept.defaultHours} ساعة
              مقدّرة
            </div>
            <h2 className="font-display text-xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              {selectedDept.name}
            </h2>
            <p className="text-sm text-[#53686E] dark:text-[#98ACB2]">{selectedDept.description}</p>
          </div>

          <button
            type="button"
            onClick={() => onStartDeptQuiz(selectedDept.id)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>اختبار تجريبي للقسم</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-[#F6F8F8] dark:bg-[#0F171A] border-b border-[#E2E8E7] dark:border-[#243439] text-xs font-semibold text-[#53686E] dark:text-[#98ACB2]">
                <th className="py-3.5 px-6">المحور والمواضيع الفرعية</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">الوزن</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">الدراسة النظرية</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">MedBoss</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">الدورات</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">مرات المراجعة</th>
                <th className="py-3.5 px-5 text-center whitespace-nowrap">ملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF1F1] dark:divide-[#243439]">
              {deptTopics.map((topic) => {
                const isNoteOpen = openNoteId === topic.id;
                const priorityText =
                  topic.priority === 'high'
                    ? 'عالية'
                    : topic.priority === 'medium'
                    ? 'متوسطة'
                    : 'اعتيادية';
                return (
                  <tr
                    key={topic.id}
                    className="hover:bg-[#F9FAFA] dark:hover:bg-[#182428] transition-colors align-top"
                  >
                    <td className="py-4 px-6 min-w-[260px]">
                      <div className="text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2]">
                        {topic.title}
                      </div>
                      <div className="text-xs text-[#687C82] dark:text-[#82979E] mt-1 leading-relaxed">
                        {topic.subtopics}
                      </div>
                      {isNoteOpen && (
                        <div className="mt-3">
                          <textarea
                            rows={2}
                            value={topic.notes}
                            onChange={(e) =>
                              onUpdateTopic(topic.id, { notes: e.target.value })
                            }
                            placeholder="سجّل النقاط الذهبية أو الأخطاء المتكررة في هذا المحور..."
                            className="w-full px-3 py-2 text-xs rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] focus:outline-none focus:border-[#0E6B6E]"
                          />
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-3 text-center text-xs whitespace-nowrap">
                      <span
                        className={
                          topic.priority === 'high'
                            ? 'text-[#B45309] dark:text-[#F0B462] font-medium'
                            : 'text-[#687C82] dark:text-[#82979E]'
                        }
                      >
                        {priorityText}
                      </span>
                      <div className="font-mono text-[11px] text-[#7B8E94] tabular-nums mt-0.5">
                        {topic.estimatedHours} س
                      </div>
                    </td>
                    <td className="py-4 px-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTopic(topic.id, {
                            theoryDone: !topic.theoryDone,
                            lastStudiedAt: new Date().toISOString(),
                          })
                        }
                        aria-label={`الدراسة النظرية ${topic.title}`}
                        className="p-1 cursor-pointer text-[#0E6B6E] dark:text-[#58C2C5]"
                      >
                        {topic.theoryDone ? (
                          <CheckSquare className="w-5 h-5" />
                        ) : (
                          <Square className="w-5 h-5 text-[#A2B2B8]" />
                        )}
                      </button>
                    </td>
                    <td className="py-4 px-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTopic(topic.id, {
                            medbossDone: !topic.medbossDone,
                            lastStudiedAt: new Date().toISOString(),
                          })
                        }
                        aria-label={`MedBoss ${topic.title}`}
                        className="p-1 cursor-pointer text-[#1D5B79] dark:text-[#6EB2D4]"
                      >
                        {topic.medbossDone ? (
                          <CheckSquare className="w-5 h-5" />
                        ) : (
                          <Square className="w-5 h-5 text-[#A2B2B8]" />
                        )}
                      </button>
                    </td>
                    <td className="py-4 px-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTopic(topic.id, {
                            pastExamsDone: !topic.pastExamsDone,
                            lastStudiedAt: new Date().toISOString(),
                          })
                        }
                        aria-label={`الدورات ${topic.title}`}
                        className="p-1 cursor-pointer text-[#2E7D5B] dark:text-[#6DC59C]"
                      >
                        {topic.pastExamsDone ? (
                          <CheckSquare className="w-5 h-5" />
                        ) : (
                          <Square className="w-5 h-5 text-[#A2B2B8]" />
                        )}
                      </button>
                    </td>
                    <td className="py-4 px-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTopic(topic.id, {
                            reviewCount: topic.reviewCount + 1,
                            lastStudiedAt: new Date().toISOString(),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] hover:border-[#0E6B6E] cursor-pointer"
                      >
                        <span>{topic.reviewCount}</span>
                        <Plus className="w-3 h-3 text-[#0E6B6E]" />
                      </button>
                    </td>
                    <td className="py-4 px-5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setOpenNoteId(isNoteOpen ? null : topic.id)}
                        className="text-xs font-medium text-[#0E6B6E] dark:text-[#58C2C5] hover:underline cursor-pointer"
                      >
                        {isNoteOpen ? 'إخفاء' : topic.notes ? 'عرض الملاحظة' : 'تدوين'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
