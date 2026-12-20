import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarRange,
  CheckCircle2,
  Circle,
  GripVertical,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEPARTMENTS, DEPARTMENT_MAP } from '../data/syllabus';
import {
  ARABIC_DAYS,
  addDays,
  clampDateISO,
  diffDays,
  formatArabicDate,
  formatShortArabicDate,
  getDayOfWeek,
  getDaysInMonthKey,
  getMonthKey,
  getMonthLabel,
  getMonthShortLabel,
  getMonthsBetween,
  getTodayISO,
} from '../lib/date';
import {
  evaluateBlockCapacity,
  generateDefaultPlanBlocks,
  getPhaseLabel,
  getSourceLabel,
  previewRebalanceOverdue,
  type RebalancePreview,
} from '../lib/planner';
import type {
  DepartmentId,
  MedBossModule,
  PastExamSession,
  PlanBlockDepartment,
  ScheduledTask,
  StudyPlanBlock,
  StudyPreferences,
  StudySource,
  SyllabusTopic,
} from '../types';

interface AnnualPlanViewProps {
  preferences: StudyPreferences;
  planBlocks: StudyPlanBlock[];
  topics: SyllabusTopic[];
  pastExams: PastExamSession[];
  medbossModules: MedBossModule[];
  schedule: ScheduledTask[];
  onApplyPlanBlocks: (blocks: StudyPlanBlock[], taskMoves?: Record<string, string>) => void;
  onToggleTask: (taskId: string) => void;
  onMoveTask: (taskId: string, newDate: string) => void;
  onAddTask: (task: Omit<ScheduledTask, 'id' | 'completed'>) => void;
  onApplyRebalance: (nextSchedule: ScheduledTask[], movedCount: number) => void;
}

const SOURCE_COLORS: Record<StudySource, string> = {
  theory: '#0E6B6E',
  medboss: '#1D5B79',
  past_exams: '#8C4A5E',
  review: '#2E7D5B',
};

interface ActiveDragState {
  blockId: string;
  mode: 'move' | 'resize-start' | 'resize-end';
  startClientX: number;
  trackWidth: number;
  origStartDate: string;
  origEndDate: string;
  previewStart: string;
  previewEnd: string;
}

export function AnnualPlanView({
  preferences,
  planBlocks,
  topics,
  pastExams,
  medbossModules,
  schedule,
  onApplyPlanBlocks,
  onToggleTask,
  onMoveTask,
  onAddTask,
  onApplyRebalance,
}: AnnualPlanViewProps) {
  const todayISO = getTodayISO();
  const [subView, setSubView] = useState<'timeline' | 'blocks'>('timeline');
  const [draftBlocks, setDraftBlocks] = useState<StudyPlanBlock[]>(planBlocks);
  const [blocksDirty, setBlocksDirty] = useState(false);
  const [stagedTaskMoves, setStagedTaskMoves] = useState<Record<string, string>>({});
  const [expandedBlockId, setExpandedBlockId] = useState<string | null>(null);

  // Horizontal Gantt pointer drag state
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const trackRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Vertical row drag-and-drop reorder state (for both Gantt and Block Editor)
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  const [dragOverRowId, setDragOverRowId] = useState<string | null>(null);

  // Daily task drag-and-drop between days in selected month
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  // Timeline filters & selected month
  const months = useMemo(
    () => getMonthsBetween(preferences.startDate, preferences.examDate),
    [preferences.startDate, preferences.examDate]
  );
  const defaultMonth = useMemo(() => {
    const cur = getMonthKey(todayISO);
    return months.includes(cur) ? cur : months[0] || cur;
  }, [months, todayISO]);

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [sourceFilter, setSourceFilter] = useState<StudySource | 'all'>('all');
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDept, setQuickDept] = useState<DepartmentId>('pediatrics');
  const [quickSource, setQuickSource] = useState<StudySource>('theory');
  const [quickHours, setQuickHours] = useState(2);

  // Auto-rebalance preview modal
  const [rebalanceModal, setRebalanceModal] = useState<RebalancePreview | null>(null);

  // Sync draft blocks if parent updates externally while clean
  useEffect(() => {
    if (!blocksDirty) {
      setDraftBlocks(planBlocks);
    }
  }, [planBlocks, blocksDirty]);

  const activeBlocks = blocksDirty ? draftBlocks : planBlocks;
  const stagedTaskMoveCount = Object.keys(stagedTaskMoves).length;
  const hasUnsavedChanges = blocksDirty || stagedTaskMoveCount > 0;

  // Apply staged task moves virtually for live preview inside Monthly Breakdown
  const effectiveSchedule = useMemo(() => {
    if (stagedTaskMoveCount === 0) return schedule;
    return schedule.map((t) =>
      stagedTaskMoves[t.id] ? { ...t, date: stagedTaskMoves[t.id] } : t
    );
  }, [schedule, stagedTaskMoves, stagedTaskMoveCount]);

  // Compute exact number of changed blocks vs committed planBlocks for commit bar feedback
  const changedBlocksCount = useMemo(() => {
    if (!blocksDirty) return 0;
    const origMap = new Map(planBlocks.map((b, i) => [b.id, { b, i }]));
    let diff = 0;
    if (draftBlocks.length !== planBlocks.length) diff += Math.abs(draftBlocks.length - planBlocks.length);
    draftBlocks.forEach((b, idx) => {
      const orig = origMap.get(b.id);
      if (!orig) {
        diff++;
      } else if (
        orig.i !== idx ||
        orig.b.startDate !== b.startDate ||
        orig.b.endDate !== b.endDate ||
        orig.b.title !== b.title ||
        orig.b.enabled !== b.enabled ||
        orig.b.departmentId !== b.departmentId ||
        orig.b.source !== b.source ||
        orig.b.phase !== b.phase ||
        orig.b.manualHours !== b.manualHours ||
        JSON.stringify(orig.b.selectedItemIds || []) !== JSON.stringify(b.selectedItemIds || [])
      ) {
        diff++;
      }
    });
    return diff;
  }, [blocksDirty, draftBlocks, planBlocks]);

  const overdueTasks = useMemo(
    () => effectiveSchedule.filter((t) => !t.completed && !t.isCustom && t.date < todayISO),
    [effectiveSchedule, todayISO]
  );
  const overdueHours = +overdueTasks.reduce((a, t) => a + t.estimatedHours, 0).toFixed(1);

  const tasksByDate = useMemo(() => {
    const map: Record<string, ScheduledTask[]> = {};
    for (const t of effectiveSchedule) {
      if (!map[t.date]) map[t.date] = [];
      map[t.date].push(t);
    }
    return map;
  }, [effectiveSchedule]);

  const summary = useMemo(() => {
    const enabled = activeBlocks.filter((b) => b.enabled);
    let required = 0;
    let tightCount = 0;
    for (const b of enabled) {
      const cap = evaluateBlockCapacity(b, preferences, topics, pastExams, medbossModules);
      required += cap.requiredHours;
      if (cap.status === 'tight' || cap.status === 'invalid') tightCount++;
    }
    const totalDone = effectiveSchedule.filter((t) => t.completed).length;
    return {
      enabledCount: enabled.length,
      requiredHours: Math.round(required),
      tightCount,
      totalTasks: effectiveSchedule.length,
      totalDone,
    };
  }, [activeBlocks, preferences, topics, pastExams, medbossModules, effectiveSchedule]);

  // Block draft mutation helpers
  const mutateDraft = (updater: (list: StudyPlanBlock[]) => StudyPlanBlock[]) => {
    const base = blocksDirty ? draftBlocks : planBlocks;
    setDraftBlocks(updater(base));
    setBlocksDirty(true);
  };

  const handleUpdateBlock = (id: string, patch: Partial<StudyPlanBlock>) => {
    mutateDraft((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const handleDeleteBlock = (id: string) => {
    mutateDraft((list) => list.filter((b) => b.id !== id));
    if (expandedBlockId === id) setExpandedBlockId(null);
  };

  const handleReorderBlocks = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    mutateDraft((list) => {
      const copy = [...list];
      const fromIdx = copy.findIndex((b) => b.id === sourceId);
      const toIdx = copy.findIndex((b) => b.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return list;
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  };

  const handleShiftBlockOrder = (id: string, direction: -1 | 1) => {
    mutateDraft((list) => {
      const idx = list.findIndex((b) => b.id === id);
      const nextIdx = idx + direction;
      if (idx === -1 || nextIdx < 0 || nextIdx >= list.length) return list;
      const copy = [...list];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  /**
   * Auto-packs enabled blocks sequentially in their CURRENT visual order while preserving
   * each block's duration proportionally across [startDate, examDate - 1].
   */
  const handleAutoPackSequentially = () => {
    const endLimit =
      addDays(preferences.examDate, -1) > preferences.startDate
        ? addDays(preferences.examDate, -1)
        : preferences.examDate;
    const totalSpan = Math.max(1, diffDays(preferences.startDate, endLimit) + 1);

    mutateDraft((list) => {
      const enabled = list.filter((b) => b.enabled);
      if (enabled.length === 0) return list;
      const rawDurations = enabled.map((b) => Math.max(2, diffDays(b.startDate, b.endDate) + 1));
      const sumDur = rawDurations.reduce((a, d) => a + d, 0);

      let cursor = preferences.startDate;
      const updatedMap = new Map<string, { startDate: string; endDate: string }>();

      enabled.forEach((b, i) => {
        const isLast = i === enabled.length - 1;
        const scaledDays = isLast
          ? Math.max(1, diffDays(cursor, endLimit) + 1)
          : Math.max(2, Math.round((rawDurations[i] / sumDur) * totalSpan));
        let nextEnd = isLast ? endLimit : addDays(cursor, scaledDays - 1);
        if (nextEnd > endLimit) nextEnd = endLimit;
        if (nextEnd < cursor) nextEnd = cursor;
        updatedMap.set(b.id, { startDate: cursor, endDate: nextEnd });
        const after = addDays(nextEnd, 1);
        cursor = after <= endLimit ? after : endLimit;
      });

      return list.map((b) => {
        const patch = updatedMap.get(b.id);
        return patch ? { ...b, ...patch } : b;
      });
    });
  };

  const handleToggleBlockItem = (block: StudyPlanBlock, itemId: string) => {
    const current = block.selectedItemIds || [];
    const exists = current.includes(itemId);
    const next = exists ? current.filter((x) => x !== itemId) : [...current, itemId];
    handleUpdateBlock(block.id, {
      selectedItemIds: next.length > 0 ? next : undefined,
    });
  };

  const handleAddCustomBlock = () => {
    const newId = `blk-custom-${Date.now()}`;
    const lastBlock = activeBlocks[activeBlocks.length - 1];
    const startDate =
      lastBlock && lastBlock.startDate >= preferences.startDate
        ? lastBlock.startDate
        : preferences.startDate;
    const endDate =
      preferences.examDate > startDate ? preferences.examDate : startDate;
    const newBlock: StudyPlanBlock = {
      id: newId,
      title: 'فترة دراسية مخصصة جديدة',
      phase: 4,
      departmentId: 'pediatrics',
      source: 'review',
      startDate,
      endDate,
      enabled: true,
      manualHours: 16,
    };
    mutateDraft((list) => [...list, newBlock]);
    setExpandedBlockId(newId);
    setSubView('blocks');
  };

  const handleResetDefaultBlocks = () => {
    const defaults = generateDefaultPlanBlocks(
      preferences,
      topics,
      pastExams,
      medbossModules
    );
    setDraftBlocks(defaults);
    setBlocksDirty(true);
  };

  const handleDiscardChanges = () => {
    setDraftBlocks(planBlocks);
    setBlocksDirty(false);
    setStagedTaskMoves({});
  };

  const handleCommitChanges = () => {
    if (blocksDirty) {
      onApplyPlanBlocks(draftBlocks, stagedTaskMoves);
      setBlocksDirty(false);
      setStagedTaskMoves({});
    } else if (stagedTaskMoveCount > 0) {
      // Only task moves were staged — apply each cleanly without regenerating untouched tasks
      Object.entries(stagedTaskMoves).forEach(([taskId, newDate]) => {
        onMoveTask(taskId, newDate);
      });
      setStagedTaskMoves({});
    }
  };

  const handleStageTaskMove = (taskId: string, newDate: string) => {
    const original = schedule.find((t) => t.id === taskId);
    if (!original) return;
    setStagedTaskMoves((prev) => {
      const next = { ...prev };
      if (original.date === newDate) {
        delete next[taskId];
      } else {
        next[taskId] = newDate;
      }
      return next;
    });
  };

  const handleOpenRebalance = () => {
    const preview = previewRebalanceOverdue(effectiveSchedule, preferences, todayISO);
    setRebalanceModal(preview);
  };

  const handleConfirmRebalance = () => {
    if (!rebalanceModal) return;
    onApplyRebalance(rebalanceModal.nextSchedule, rebalanceModal.affectedTasksCount);
    setStagedTaskMoves({});
    setRebalanceModal(null);
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAddDate || !quickTitle.trim()) return;
    onAddTask({
      date: quickAddDate,
      title: quickTitle.trim(),
      departmentId: quickDept,
      source: quickSource,
      estimatedHours: quickHours,
      isCustom: true,
    });
    setQuickTitle('');
    setQuickAddDate(null);
  };

  // Timeline span math (RTL: right=0% is startDate, right=100% is examDate)
  const timelineStartISO = preferences.startDate;
  const timelineEndISO =
    preferences.examDate > timelineStartISO
      ? preferences.examDate
      : addDays(timelineStartISO, 30);
  const totalTimelineDays = Math.max(1, diffDays(timelineStartISO, timelineEndISO));

  const getBarGeometry = (startISO: string, endISO: string) => {
    const startOffset = Math.max(0, diffDays(timelineStartISO, startISO));
    const endOffset = Math.min(totalTimelineDays, diffDays(timelineStartISO, endISO) + 1);
    const rightPct = (startOffset / totalTimelineDays) * 100;
    const widthPct = Math.max(2, ((endOffset - startOffset) / totalTimelineDays) * 100);
    return {
      rightPct: Math.max(0, Math.min(98, rightPct)),
      widthPct: Math.min(100 - rightPct, widthPct),
    };
  };

  // Pointer drag/resize handlers for Gantt bars
  const startBarPointerDrag = (
    e: React.PointerEvent,
    block: StudyPlanBlock,
    mode: ActiveDragState['mode']
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const track = trackRefs.current[block.id];
    if (!track) return;
    const rect = track.getBoundingClientRect();
    setActiveDrag({
      blockId: block.id,
      mode,
      startClientX: e.clientX,
      trackWidth: Math.max(120, rect.width),
      origStartDate: block.startDate,
      origEndDate: block.endDate,
      previewStart: block.startDate,
      previewEnd: block.endDate,
    });
  };

  useEffect(() => {
    if (!activeDrag) return;

    const handleMove = (e: PointerEvent) => {
      // In RTL, dragging LEFT (negative clientX delta) moves forward in time
      const deltaX = e.clientX - activeDrag.startClientX;
      const deltaDays = Math.round((-deltaX / activeDrag.trackWidth) * totalTimelineDays);

      const duration = Math.max(0, diffDays(activeDrag.origStartDate, activeDrag.origEndDate));
      let nextStart = activeDrag.origStartDate;
      let nextEnd = activeDrag.origEndDate;

      if (activeDrag.mode === 'move') {
        const candidateStart = addDays(activeDrag.origStartDate, deltaDays);
        const maxStart = addDays(timelineEndISO, -duration);
        nextStart = clampDateISO(
          candidateStart,
          timelineStartISO,
          maxStart >= timelineStartISO ? maxStart : timelineStartISO
        );
        nextEnd = clampDateISO(addDays(nextStart, duration), nextStart, timelineEndISO);
      } else if (activeDrag.mode === 'resize-start') {
        const candidate = addDays(activeDrag.origStartDate, deltaDays);
        nextStart = clampDateISO(candidate, timelineStartISO, activeDrag.origEndDate);
      } else if (activeDrag.mode === 'resize-end') {
        const candidate = addDays(activeDrag.origEndDate, deltaDays);
        nextEnd = clampDateISO(candidate, activeDrag.origStartDate, timelineEndISO);
      }

      setActiveDrag((prev) =>
        prev ? { ...prev, previewStart: nextStart, previewEnd: nextEnd } : null
      );
    };

    const handleUp = () => {
      setActiveDrag((current) => {
        if (
          current &&
          (current.previewStart !== current.origStartDate ||
            current.previewEnd !== current.origEndDate)
        ) {
          handleUpdateBlock(current.blockId, {
            startDate: current.previewStart,
            endDate: current.previewEnd,
          });
        }
        return null;
      });
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDrag?.blockId, activeDrag?.mode, totalTimelineDays, timelineStartISO, timelineEndISO]);

  // Monthly breakdown data
  const monthDays = useMemo(() => {
    const allDays = getDaysInMonthKey(selectedMonth);
    return allDays
      .map((iso) => {
        const raw = tasksByDate[iso] || [];
        const filtered =
          sourceFilter === 'all' ? raw : raw.filter((t) => t.source === sourceFilter);
        return { iso, allTasks: raw, tasks: filtered };
      })
      .filter((d) => d.tasks.length > 0 || d.iso === todayISO || d.iso === dragOverDate);
  }, [selectedMonth, tasksByDate, sourceFilter, todayISO, dragOverDate]);

  // Blocks that overlap the selected month
  const blocksInSelectedMonth = useMemo(() => {
    const monthStart = `${selectedMonth}-01`;
    const lastDay = getDaysInMonthKey(selectedMonth).slice(-1)[0] || monthStart;
    return activeBlocks.filter(
      (b) => b.enabled && b.startDate <= lastDay && b.endDate >= monthStart
    );
  }, [activeBlocks, selectedMonth]);

  return (
    <div className={`space-y-8 ${hasUnsavedChanges ? 'pb-24' : ''}`}>
      {/* Header */}
      <section className="pb-6 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-medium text-[#53686E] dark:text-[#98ACB2] flex flex-wrap items-center gap-2 tabular-nums">
            <span>خطة العام الكامل</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{preferences.startDate}</span>
            <span>←</span>
            <span className="font-mono">{preferences.examDate}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
            تخصيص الخطة السنوية والخط الزمني
          </h1>
          <p className="text-sm text-[#53686E] dark:text-[#98ACB2] leading-relaxed">
            اسحب الأشرطة مباشرةً لتغيير مواعيد الأقسام أو مدتها، أعد ترتيب الأولويات بالسحب، انقل
            المهام بين الأيام، ثم اضغط اعتماد لحفظ التغييرات.
          </p>
        </div>

        {/* Sub-view Switcher */}
        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          <div className="inline-flex items-center p-1 bg-[#E9EFEF] dark:bg-[#1B282D] rounded-lg">
            <button
              type="button"
              onClick={() => setSubView('timeline')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subView === 'timeline'
                  ? 'bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-white'
                  : 'text-[#53686E] dark:text-[#98ACB2]'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>الخط الزمني التفاعلي</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('blocks')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subView === 'blocks'
                  ? 'bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-white'
                  : 'text-[#53686E] dark:text-[#98ACB2]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>تخصيص الكتل والمصادر</span>
            </button>
          </div>
        </div>
      </section>

      {/* Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">الكتل المفعّلة بالعام</div>
          <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
            {summary.enabledCount}
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">
            عبر {months.length} شهراً حتى الامتحان
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">الساعات المطلوبة بالخطة</div>
          <div className="font-mono text-2xl font-semibold text-[#0F1F24] dark:text-[#ECF2F2] tabular-nums">
            {summary.requiredHours} س
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">
            {summary.tightCount > 0
              ? `${summary.tightCount} كتلة تحتاج وقتاً إضافياً`
              : 'كل الفترات متوازنة ومناسبة'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">تقدم المهام السنوية</div>
          <div className="font-mono text-2xl font-semibold text-[#0E6B6E] dark:text-[#58C2C5] tabular-nums">
            {summary.totalTasks > 0
              ? Math.round((summary.totalDone / summary.totalTasks) * 100)
              : 0}
            %
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
            {summary.totalDone} / {summary.totalTasks} مهمة منجزة
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#687C82] dark:text-[#82979E]">المهام المتأخرة</div>
          <div
            className={`font-mono text-2xl font-semibold tabular-nums ${
              overdueTasks.length > 0
                ? 'text-[#B45309] dark:text-[#F0B462]'
                : 'text-[#15803D] dark:text-[#65C484]'
            }`}
          >
            {overdueTasks.length}
          </div>
          <div className="text-xs text-[#687C82] dark:text-[#82979E] tabular-nums">
            {overdueTasks.length > 0
              ? `${overdueHours} س بانتظار إعادة التوزيع`
              : 'أنت ملتزم بالجدول تماماً'}
          </div>
        </div>
      </section>

      {/* Auto-Rebalance Bar when overdue tasks exist */}
      {overdueTasks.length > 0 && (
        <section className="bg-[#FDF8F1] dark:bg-[#2B2114] border border-[#ECD6B5] dark:border-[#5E4521] rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#B45309] dark:text-[#F0B462] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-[#7A4A0B] dark:text-[#F0C078]">
                لديك {overdueTasks.length} مهمة متأخرة بإجمالي {overdueHours} ساعة
              </div>
              <p className="text-xs text-[#8A530B] dark:text-[#DFC191]">
                يمكنك إعادة توزيعها تلقائياً على الأيام الدراسية القادمة دون إرهاق يوم واحد أو
                المساس بالمهام المنجزة.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleOpenRebalance}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>إعادة توزيع المتأخرات تلقائياً</span>
          </button>
        </section>
      )}

      {/* ================ VIEW 1: INTERACTIVE DRAG-AND-DROP MONTHLY TIMELINE ================ */}
      {subView === 'timeline' && (
        <div className="space-y-8">
          {/* Interactive Draggable Gantt Matrix */}
          <section className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                  خارطة العام القابلة للسحب والتعديل
                </h2>
                <p className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5">
                  اسحب الشريط يميناً أو يساراً لتحريك موعده، اسحب أطرافه لتغيير المدة، أو اسحب الصف
                  لتغيير الترتيب.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoPackSequentially}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] text-[#0B5659] dark:text-[#6ECACA] hover:bg-[#EDF6F6] dark:hover:bg-[#0E6B6E]/20 cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>ترتيب متسلسل تلقائي</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddCustomBlock}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#EDF6F6] dark:bg-[#0E6B6E]/25 text-[#0B5659] dark:text-[#78D3D3] hover:bg-[#DCEEEF] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>كتلة جديدة</span>
                </button>
              </div>
            </div>

            {/* Source Color Legend */}
            <div className="px-6 py-2.5 bg-[#F9FAFA] dark:bg-[#0F171A]/60 border-b border-[#EDF1F1] dark:border-[#243439] flex flex-wrap items-center justify-between gap-3 text-xs text-[#53686E] dark:text-[#98ACB2]">
              <div className="flex flex-wrap items-center gap-4">
                {(['theory', 'medboss', 'past_exams', 'review'] as StudySource[]).map((src) => (
                  <span key={src} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-xs inline-block"
                      style={{ backgroundColor: SOURCE_COLORS[src] }}
                    />
                    <span>{getSourceLabel(src)}</span>
                  </span>
                ))}
              </div>
              <span className="text-[11px] text-[#687C82]">
                لا تُحفظ التعديلات في جدولك اليومي إلا بعد الضغط على «اعتماد وتطبيق الخطة»
              </span>
            </div>

            <div className="overflow-x-auto select-none">
              <div className="min-w-[820px] p-6 space-y-2.5">
                {/* Month Axis Header */}
                <div className="grid grid-cols-12 items-center gap-4 text-[11px] font-mono text-[#687C82] dark:text-[#82979E] pb-2 border-b border-[#EDF1F1] dark:border-[#243439]">
                  <div className="col-span-4 font-sans font-semibold text-xs text-[#53686E] dark:text-[#98ACB2]">
                    الترتيب · القسم / المصدر
                  </div>
                  <div className="col-span-8 flex justify-between gap-0.5">
                    {months.map((mk) => (
                      <button
                        key={mk}
                        type="button"
                        onClick={() => setSelectedMonth(mk)}
                        className={`flex-1 text-center py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                          mk === selectedMonth
                            ? 'text-[#0E6B6E] dark:text-[#58C2C5] font-bold bg-[#EDF6F6] dark:bg-[#0E6B6E]/20'
                            : 'hover:text-[#0F1F24] dark:hover:text-white'
                        }`}
                      >
                        {getMonthShortLabel(mk)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Draggable Gantt Rows */}
                {activeBlocks.map((block, rowIdx) => {
                  const isDraggingThis = activeDrag?.blockId === block.id;
                  const displayStart = isDraggingThis ? activeDrag.previewStart : block.startDate;
                  const displayEnd = isDraggingThis ? activeDrag.previewEnd : block.endDate;
                  const geom = getBarGeometry(displayStart, displayEnd);
                  const color =
                    block.departmentId !== 'all'
                      ? DEPARTMENT_MAP[block.departmentId]?.colorHex || SOURCE_COLORS[block.source]
                      : SOURCE_COLORS[block.source];
                  const bTasks = effectiveSchedule.filter((t) => t.blockId === block.id);
                  const bDone = bTasks.filter((t) => t.completed).length;
                  const bPct = bTasks.length > 0 ? Math.round((bDone / bTasks.length) * 100) : 0;
                  const durationDays = Math.max(1, diffDays(displayStart, displayEnd) + 1);
                  const isRowDropTarget =
                    dragOverRowId === block.id && draggingRowId !== block.id;

                  return (
                    <div
                      key={block.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingRowId(block.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (!draggingRowId || draggingRowId === block.id) return;
                        e.preventDefault();
                        setDragOverRowId(block.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverRowId === block.id) setDragOverRowId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggingRowId && draggingRowId !== block.id) {
                          handleReorderBlocks(draggingRowId, block.id);
                        }
                        setDraggingRowId(null);
                        setDragOverRowId(null);
                      }}
                      onDragEnd={() => {
                        setDraggingRowId(null);
                        setDragOverRowId(null);
                      }}
                      className={`grid grid-cols-12 items-center gap-4 py-1.5 px-2 -mx-2 rounded-lg transition-colors ${
                        isRowDropTarget
                          ? 'bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 ring-1 ring-[#0E6B6E]/50'
                          : ''
                      } ${!block.enabled ? 'opacity-45' : ''}`}
                    >
                      {/* Row Handle & Meta */}
                      <div className="col-span-4 flex items-center gap-2 min-w-0">
                        <span
                          className="text-[#9AAAB0] hover:text-[#0E6B6E] cursor-grab active:cursor-grabbing shrink-0"
                          title="اسحب لإعادة ترتيب الصف"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <div className="flex flex-col shrink-0">
                          <button
                            type="button"
                            onClick={() => handleShiftBlockOrder(block.id, -1)}
                            disabled={rowIdx === 0}
                            aria-label="تحريك للأعلى"
                            className="p-0.5 text-[#9AAAB0] hover:text-[#0E6B6E] disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShiftBlockOrder(block.id, 1)}
                            disabled={rowIdx === activeBlocks.length - 1}
                            aria-label="تحريك للأسفل"
                            className="p-0.5 text-[#9AAAB0] hover:text-[#0E6B6E] disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[#0F1F24] dark:text-[#ECF2F2] truncate">
                            {block.title}
                          </div>
                          <div className="text-[11px] text-[#687C82] dark:text-[#82979E] font-mono tabular-nums mt-0.5">
                            {formatShortArabicDate(displayStart)} – {formatShortArabicDate(displayEnd)} ·{' '}
                            {durationDays} ي · {bPct}%
                          </div>
                        </div>
                      </div>

                      {/* Draggable & Resizable Timeline Bar Track */}
                      <div
                        ref={(el) => {
                          trackRefs.current[block.id] = el;
                        }}
                        className="col-span-8 relative h-8 bg-[#F3F6F6] dark:bg-[#0F171A] rounded-md overflow-visible"
                      >
                        <div
                          onPointerDown={(e) => startBarPointerDrag(e, block, 'move')}
                          className={`group absolute top-1 bottom-1 rounded-md touch-none cursor-grab active:cursor-grabbing transition-shadow flex items-center justify-between ${
                            isDraggingThis ? 'ring-2 ring-[#0E6B6E] z-20 shadow-md' : 'hover:brightness-95 z-10'
                          }`}
                          style={{
                            right: `${geom.rightPct}%`,
                            width: `${geom.widthPct}%`,
                            backgroundColor: color,
                          }}
                          title="اسحب لتحريك الفترة أو اسحب الأطراف لتغيير المدة"
                        >
                          {/* Start Edge Resize Handle (RTL Right Edge) */}
                          <div
                            onPointerDown={(e) => startBarPointerDrag(e, block, 'resize-start')}
                            className="w-2.5 h-full cursor-ew-resize shrink-0 flex items-center justify-center rounded-r-md hover:bg-black/20"
                            title="تغيير تاريخ البداية"
                          >
                            <span className="w-0.5 h-3 bg-white/75 rounded-full" />
                          </div>

                          {/* Live Preview Label while dragging */}
                          {isDraggingThis && (
                            <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#0F1F24] text-white text-[10px] font-mono whitespace-nowrap pointer-events-none z-30">
                              {formatShortArabicDate(displayStart)} ← {formatShortArabicDate(displayEnd)} ({durationDays} ي)
                            </div>
                          )}

                          {/* End Edge Resize Handle (RTL Left Edge) */}
                          <div
                            onPointerDown={(e) => startBarPointerDrag(e, block, 'resize-end')}
                            className="w-2.5 h-full cursor-ew-resize shrink-0 flex items-center justify-center rounded-l-md hover:bg-black/20"
                            title="تغيير تاريخ النهاية"
                          >
                            <span className="w-0.5 h-3 bg-white/75 rounded-full" />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Interactive Month Strip */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                أشهر العام — اختر شهراً لعرض ونقل المهام اليومية
              </h2>
              <button
                type="button"
                onClick={() => setSubView('blocks')}
                className="text-xs font-medium text-[#0E6B6E] dark:text-[#58C2C5] hover:underline cursor-pointer"
              >
                تخصيص المحتوى داخل كل كتلة ←
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5">
              {months.map((mk) => {
                const mTasks = effectiveSchedule.filter((t) => getMonthKey(t.date) === mk);
                const mDone = mTasks.filter((t) => t.completed).length;
                const mHours = Math.round(mTasks.reduce((a, t) => a + t.estimatedHours, 0));
                const mPct = mTasks.length > 0 ? Math.round((mDone / mTasks.length) * 100) : 0;
                const isSelected = mk === selectedMonth;
                const isCurrent = mk === getMonthKey(todayISO);

                return (
                  <button
                    key={mk}
                    type="button"
                    onClick={() => setSelectedMonth(mk)}
                    className={`text-right p-3.5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-[#0E6B6E] text-white border-[#0E6B6E]'
                        : 'bg-white dark:bg-[#141E22] border-[#E2E8E7] dark:border-[#243439] hover:border-[#0E6B6E]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{getMonthLabel(mk)}</span>
                      {isCurrent && !isSelected && (
                        <span className="text-[10px] font-medium text-[#0E6B6E] dark:text-[#58C2C5]">
                          الحالي
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[11px] font-mono tabular-nums ${
                        isSelected ? 'text-white/85' : 'text-[#687C82] dark:text-[#82979E]'
                      }`}
                    >
                      {mTasks.length} مهمة · {mHours} س
                    </div>
                    <div
                      className={`h-1 rounded-full overflow-hidden ${
                        isSelected ? 'bg-white/25' : 'bg-[#EDF1F1] dark:bg-[#243439]'
                      }`}
                    >
                      <div
                        className={isSelected ? 'h-full bg-white' : 'h-full bg-[#0E6B6E]'}
                        style={{ width: `${mPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Month Daily Breakdown with Drag-and-Drop Between Days */}
          <section className="bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                  المهام اليومية — {getMonthLabel(selectedMonth)}
                </h3>
                <div className="text-xs text-[#687C82] dark:text-[#82979E] mt-1 flex flex-wrap items-center gap-2">
                  <span>اسحب أي مهمة وأفلتها في يوم آخر أو عدّل تاريخها، ثم اضغط اعتماد.</span>
                  {blocksInSelectedMonth.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        النشط:{' '}
                        <span className="font-medium text-[#354B52] dark:text-[#C5D3D6]">
                          {blocksInSelectedMonth.map((b) => b.title).join(' · ')}
                        </span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Filter by Source */}
              <div className="flex flex-wrap items-center gap-1 bg-[#F3F6F6] dark:bg-[#0F171A] p-1 rounded-lg self-start md:self-auto">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'theory', label: 'نظري' },
                    { id: 'medboss', label: 'MedBoss' },
                    { id: 'past_exams', label: 'دورات' },
                    { id: 'review', label: 'مراجعة' },
                  ] as Array<{ id: StudySource | 'all'; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSourceFilter(f.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      sourceFilter === f.id
                        ? 'bg-white dark:bg-[#1C2A2F] text-[#0F1F24] dark:text-white'
                        : 'text-[#687C82] hover:text-[#0F1F24]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {monthDays.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-[#687C82] dark:text-[#82979E]">
                لا توجد مهام مطابقة للتصفية في {getMonthLabel(selectedMonth)}.
              </div>
            ) : (
              <div className="divide-y divide-[#EDF1F1] dark:divide-[#243439]">
                {monthDays.map(({ iso, tasks }) => {
                  const dayHours = +tasks.reduce((a, t) => a + t.estimatedHours, 0).toFixed(1);
                  const isToday = iso === todayISO;
                  const isPast = iso < todayISO;
                  const isAdding = quickAddDate === iso;
                  const isDropTarget = dragOverDate === iso && draggingTaskId !== null;

                  return (
                    <div
                      key={iso}
                      onDragOver={(e) => {
                        if (!draggingTaskId) return;
                        e.preventDefault();
                        setDragOverDate(iso);
                      }}
                      onDragLeave={() => {
                        if (dragOverDate === iso) setDragOverDate(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggingTaskId) {
                          handleStageTaskMove(draggingTaskId, iso);
                        }
                        setDraggingTaskId(null);
                        setDragOverDate(null);
                      }}
                      className={`px-6 py-4 space-y-3 transition-colors ${
                        isDropTarget
                          ? 'bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 ring-1 ring-inset ring-[#0E6B6E]/45'
                          : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-semibold text-[#0F1F24] dark:text-[#ECF2F2]">
                            {ARABIC_DAYS[getDayOfWeek(iso)]}
                          </span>
                          <span className="font-mono text-xs text-[#687C82] tabular-nums">
                            {iso}
                          </span>
                          {isToday && (
                            <span className="text-xs font-semibold text-[#0E6B6E] dark:text-[#58C2C5]">
                              · اليوم
                            </span>
                          )}
                          {isPast && tasks.some((t) => !t.completed) && (
                            <span className="text-xs font-medium text-[#B45309] dark:text-[#F0B462]">
                              · مهام متأخرة
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs text-[#687C82] tabular-nums">
                          <span className="font-mono">{dayHours} س</span>
                          <button
                            type="button"
                            onClick={() => setQuickAddDate(isAdding ? null : iso)}
                            className="inline-flex items-center gap-1 text-[#0E6B6E] dark:text-[#58C2C5] hover:underline cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة</span>
                          </button>
                        </div>
                      </div>

                      {isAdding && (
                        <form
                          onSubmit={handleQuickAddSubmit}
                          className="p-3 bg-[#F6F8F8] dark:bg-[#0F171A] rounded-lg grid grid-cols-1 sm:grid-cols-12 gap-2"
                        >
                          <input
                            type="text"
                            value={quickTitle}
                            onChange={(e) => setQuickTitle(e.target.value)}
                            placeholder="عنوان المهمة..."
                            required
                            className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                          />
                          <select
                            value={quickDept}
                            onChange={(e) => setQuickDept(e.target.value as DepartmentId)}
                            className="sm:col-span-2 px-2 py-1.5 text-xs rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                          >
                            {DEPARTMENTS.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.shortName}
                              </option>
                            ))}
                          </select>
                          <select
                            value={quickSource}
                            onChange={(e) => setQuickSource(e.target.value as StudySource)}
                            className="sm:col-span-2 px-2 py-1.5 text-xs rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                          >
                            <option value="theory">نظري</option>
                            <option value="medboss">MedBoss</option>
                            <option value="past_exams">دورات</option>
                            <option value="review">مراجعة</option>
                          </select>
                          <input
                            type="number"
                            min={0.5}
                            max={8}
                            step={0.5}
                            value={quickHours}
                            onChange={(e) => setQuickHours(parseFloat(e.target.value) || 1)}
                            className="sm:col-span-1 px-2 py-1.5 text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                          />
                          <button
                            type="submit"
                            className="sm:col-span-2 px-3 py-1.5 text-xs font-semibold text-white bg-[#0E6B6E] rounded hover:bg-[#0B5659] cursor-pointer"
                          >
                            حفظ
                          </button>
                        </form>
                      )}

                      {tasks.length > 0 && (
                        <ul className="space-y-1.5">
                          {tasks.map((task) => {
                            const dept = DEPARTMENT_MAP[task.departmentId];
                            const isStagedMoved = Boolean(stagedTaskMoves[task.id]);
                            return (
                              <li
                                key={task.id}
                                draggable
                                onDragStart={(e) => {
                                  setDraggingTaskId(task.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragEnd={() => {
                                  setDraggingTaskId(null);
                                  setDragOverDate(null);
                                }}
                                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5 px-2 -mx-2 rounded-md transition-colors ${
                                  isStagedMoved
                                    ? 'bg-[#EDF6F6]/70 dark:bg-[#0E6B6E]/15'
                                    : 'hover:bg-[#F9FAFA] dark:hover:bg-[#182428]'
                                }`}
                              >
                                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                  <span
                                    className="mt-1 text-[#9AAAB0] hover:text-[#0E6B6E] cursor-grab active:cursor-grabbing shrink-0"
                                    title="اسحب لنقل المهمة ليوم آخر"
                                  >
                                    <GripVertical className="w-3.5 h-3.5" />
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onToggleTask(task.id)}
                                    className="flex items-start gap-2 text-right flex-1 min-w-0 cursor-pointer"
                                  >
                                    <span className="mt-0.5 shrink-0">
                                      {task.completed ? (
                                        <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                                      ) : (
                                        <Circle className="w-4 h-4 text-[#9AAAB0] hover:text-[#0E6B6E]" />
                                      )}
                                    </span>
                                    <div className="min-w-0">
                                      <span
                                        className={`text-sm ${
                                          task.completed
                                            ? 'line-through text-[#7B8E94]'
                                            : 'text-[#0F1F24] dark:text-[#ECF2F2]'
                                        }`}
                                      >
                                        {task.title}
                                      </span>
                                      <span className="block sm:inline sm:mr-2 text-xs text-[#687C82] tabular-nums">
                                        {dept?.shortName} · {getSourceLabel(task.source)} ·{' '}
                                        {task.estimatedHours} س
                                        {isStagedMoved && (
                                          <span className="text-[#0E6B6E] dark:text-[#58C2C5] font-medium">
                                            {' '}
                                            · منقول (بانتظار الاعتماد)
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                  </button>
                                </div>
                                <input
                                  type="date"
                                  value={task.date}
                                  onChange={(e) => {
                                    if (e.target.value) handleStageTaskMove(task.id, e.target.value);
                                  }}
                                  aria-label="تغيير تاريخ المهمة"
                                  className="px-2 py-1 text-[11px] font-mono tabular-nums rounded border border-[#E2E8E7] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] text-[#53686E] dark:text-[#98ACB2] self-start sm:self-auto"
                                />
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================ VIEW 2: BLOCK EDITOR WITH REORDERING ================ */}
      {subView === 'blocks' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                محرر كتل العام — ترتيب وتخصيص التواريخ والمحتوى
              </h2>
              <p className="text-xs text-[#687C82] dark:text-[#82979E] mt-0.5">
                اسحب الكتل لإعادة ترتيبها، اضبط تاريخ البداية والنهاية، أو اختر مواضيع محددة ثم
                اضغط «اعتماد وتطبيق الخطة».
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAutoPackSequentially}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] text-[#0B5659] dark:text-[#6ECACA] hover:bg-[#EDF6F6] dark:hover:bg-[#0E6B6E]/20 cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>ترتيب متسلسل تلقائي</span>
              </button>
              <button
                type="button"
                onClick={handleResetDefaultBlocks}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] hover:bg-[#F6F8F8] dark:hover:bg-[#1C2A2F] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>استعادة الافتراضي</span>
              </button>
              <button
                type="button"
                onClick={handleAddCustomBlock}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#EDF6F6] dark:bg-[#0E6B6E]/25 text-[#0B5659] dark:text-[#78D3D3] hover:bg-[#DCEEEF] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة كتلة جديدة</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {activeBlocks.map((block, idx) => {
              const cap = evaluateBlockCapacity(
                block,
                preferences,
                topics,
                pastExams,
                medbossModules
              );
              const isExpanded = expandedBlockId === block.id;
              const isDropTarget = dragOverRowId === block.id && draggingRowId !== block.id;
              const statusText =
                cap.status === 'invalid'
                  ? 'تاريخ النهاية قبل البداية'
                  : cap.status === 'tight'
                  ? `مضغوط (${cap.requiredHours} س / متاح ${cap.availableHours} س)`
                  : cap.status === 'comfortable'
                  ? `مريح (${cap.requiredHours} س / متاح ${cap.availableHours} س)`
                  : `متوازن (${cap.requiredHours} س / متاح ${cap.availableHours} س)`;
              const statusClass =
                cap.status === 'invalid' || cap.status === 'tight'
                  ? 'text-[#B91C1C] dark:text-[#EF8585]'
                  : cap.status === 'comfortable'
                  ? 'text-[#15803D] dark:text-[#65C484]'
                  : 'text-[#53686E] dark:text-[#98ACB2]';

              const selectableTopics =
                block.source === 'theory'
                  ? topics.filter(
                      (t) => block.departmentId === 'all' || t.departmentId === block.departmentId
                    )
                  : [];
              const selectableMedBoss =
                block.source === 'medboss'
                  ? medbossModules.filter(
                      (m) => block.departmentId === 'all' || m.departmentId === block.departmentId
                    )
                  : [];
              const selectablePastExams = block.source === 'past_exams' ? pastExams : [];

              return (
                <div
                  key={block.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggingRowId(block.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (!draggingRowId || draggingRowId === block.id) return;
                    e.preventDefault();
                    setDragOverRowId(block.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverRowId === block.id) setDragOverRowId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggingRowId && draggingRowId !== block.id) {
                      handleReorderBlocks(draggingRowId, block.id);
                    }
                    setDraggingRowId(null);
                    setDragOverRowId(null);
                  }}
                  onDragEnd={() => {
                    setDraggingRowId(null);
                    setDragOverRowId(null);
                  }}
                  className={`bg-white dark:bg-[#141E22] border rounded-xl overflow-hidden transition-colors ${
                    isDropTarget
                      ? 'border-[#0E6B6E] ring-1 ring-[#0E6B6E]/40'
                      : block.enabled
                      ? 'border-[#E2E8E7] dark:border-[#243439]'
                      : 'border-[#E2E8E7]/60 dark:border-[#243439]/60 opacity-65'
                  }`}
                >
                  <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    {/* Drag Handle + Order + Enable + Title */}
                    <div className="lg:col-span-4 flex items-center gap-2.5">
                      <span
                        className="text-[#9AAAB0] hover:text-[#0E6B6E] cursor-grab active:cursor-grabbing shrink-0"
                        title="اسحب لإعادة الترتيب"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <div className="flex flex-col shrink-0">
                        <button
                          type="button"
                          onClick={() => handleShiftBlockOrder(block.id, -1)}
                          disabled={idx === 0}
                          aria-label="رفع الترتيب"
                          className="p-0.5 text-[#9AAAB0] hover:text-[#0E6B6E] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShiftBlockOrder(block.id, 1)}
                          disabled={idx === activeBlocks.length - 1}
                          aria-label="خفض الترتيب"
                          className="p-0.5 text-[#9AAAB0] hover:text-[#0E6B6E] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                      <input
                        type="checkbox"
                        checked={block.enabled}
                        onChange={(e) =>
                          handleUpdateBlock(block.id, { enabled: e.target.checked })
                        }
                        aria-label={`تفعيل ${block.title}`}
                        className="w-4 h-4 accent-[#0E6B6E] cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <input
                          type="text"
                          value={block.title}
                          onChange={(e) =>
                            handleUpdateBlock(block.id, { title: e.target.value })
                          }
                          className="w-full text-sm font-semibold text-[#0F1F24] dark:text-[#ECF2F2] bg-transparent border-b border-transparent focus:border-[#0E6B6E] focus:outline-none py-0.5"
                        />
                        <div className="text-xs text-[#687C82] dark:text-[#82979E]">
                          {getPhaseLabel(block.phase)}
                        </div>
                      </div>
                    </div>

                    {/* Department & Source */}
                    <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                      <select
                        value={block.departmentId}
                        onChange={(e) =>
                          handleUpdateBlock(block.id, {
                            departmentId: e.target.value as PlanBlockDepartment,
                            selectedItemIds: undefined,
                          })
                        }
                        aria-label="القسم"
                        className="px-2 py-1.5 text-xs rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                      >
                        <option value="all">كل الأقسام</option>
                        {DEPARTMENTS.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.shortName}
                          </option>
                        ))}
                      </select>
                      <select
                        value={block.source}
                        onChange={(e) =>
                          handleUpdateBlock(block.id, {
                            source: e.target.value as StudySource,
                            selectedItemIds: undefined,
                          })
                        }
                        aria-label="المصدر"
                        className="px-2 py-1.5 text-xs rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                      >
                        <option value="theory">نظري</option>
                        <option value="medboss">MedBoss</option>
                        <option value="past_exams">دورات سابقة</option>
                        <option value="review">مراجعة</option>
                      </select>
                    </div>

                    {/* Start / End Dates */}
                    <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[#687C82]">البداية</span>
                        <input
                          type="date"
                          value={block.startDate}
                          onChange={(e) =>
                            handleUpdateBlock(block.id, { startDate: e.target.value })
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[#687C82]">النهاية</span>
                        <input
                          type="date"
                          value={block.endDate}
                          onChange={(e) =>
                            handleUpdateBlock(block.id, { endDate: e.target.value })
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A]"
                        />
                      </label>
                    </div>

                    {/* Actions */}
                    <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedBlockId(isExpanded ? null : block.id)}
                        className="text-xs font-medium text-[#0E6B6E] dark:text-[#58C2C5] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {isExpanded ? 'إخفاء التفاصيل' : 'تخصيص المحتوى'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBlock(block.id)}
                        aria-label="حذف الكتلة"
                        className="p-1.5 text-[#7B8E94] hover:text-[#B91C1C] rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Capacity Footer Line */}
                  <div className="px-5 py-2 bg-[#F9FAFA] dark:bg-[#0F171A]/70 border-t border-[#EDF1F1] dark:border-[#243439] flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <span className={statusClass}>{statusText}</span>
                    <span className="text-[#687C82] dark:text-[#82979E]">
                      {cap.studyDays} يوم دراسة فعلي ·{' '}
                      {block.selectedItemIds && block.selectedItemIds.length > 0
                        ? `محدد ${block.selectedItemIds.length} عنصر`
                        : 'جميع عناصر القسم / المصدر غير المكتملة'}
                    </span>
                  </div>

                  {/* Expanded Item Picker */}
                  {isExpanded && (
                    <div className="px-5 py-4 border-t border-[#EDF1F1] dark:border-[#243439] bg-[#F6F8F8] dark:bg-[#0F171A] space-y-4">
                      <div className="flex flex-wrap items-center gap-4">
                        <label className="text-xs text-[#53686E] dark:text-[#98ACB2] flex items-center gap-2">
                          <span>المرحلة:</span>
                          <select
                            value={block.phase}
                            onChange={(e) =>
                              handleUpdateBlock(block.id, {
                                phase: Number(e.target.value) as StudyPlanBlock['phase'],
                              })
                            }
                            className="px-2.5 py-1 text-xs rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                          >
                            <option value={1}>المرحلة 1 (التأسيس)</option>
                            <option value={2}>المرحلة 2 (MedBoss)</option>
                            <option value={3}>المرحلة 3 (الدورات السابقة)</option>
                            <option value={4}>المرحلة 4 (المراجعة)</option>
                          </select>
                        </label>

                        {block.source === 'review' && (
                          <label className="text-xs text-[#53686E] dark:text-[#98ACB2] flex items-center gap-2">
                            <span>إجمالي ساعات المراجعة المقدّرة:</span>
                            <input
                              type="number"
                              min={2}
                              max={400}
                              value={block.manualHours ?? 24}
                              onChange={(e) =>
                                handleUpdateBlock(block.id, {
                                  manualHours: Math.max(2, Number(e.target.value) || 2),
                                })
                              }
                              className="w-20 px-2 py-1 text-xs font-mono tabular-nums rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22]"
                            />
                          </label>
                        )}
                      </div>

                      {selectableTopics.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#354B52] dark:text-[#C5D3D6]">
                            اختر محاور نظرية محددة (ترك الكل فارغاً يشمل جميع المحاور غير المنجزة):
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {selectableTopics.map((t) => {
                              const checked = Boolean(block.selectedItemIds?.includes(t.id));
                              return (
                                <label
                                  key={t.id}
                                  className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => handleToggleBlockItem(block, t.id)}
                                    className="accent-[#0E6B6E]"
                                  />
                                  <span className="truncate flex-1">{t.title}</span>
                                  <span className="font-mono text-[#7B8E94] tabular-nums">
                                    {t.estimatedHours}س
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {selectableMedBoss.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#354B52] dark:text-[#C5D3D6]">
                            اختر بلوكات MedBoss محددة (أو اترك الكل فارغاً لتضمين جميع بلوكات القسم):
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {selectableMedBoss.map((m) => {
                              const checked = Boolean(block.selectedItemIds?.includes(m.id));
                              return (
                                <label
                                  key={m.id}
                                  className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => handleToggleBlockItem(block, m.id)}
                                    className="accent-[#0E6B6E]"
                                  />
                                  <span className="truncate flex-1">{m.title}</span>
                                  <span className="font-mono text-[#7B8E94] tabular-nums">
                                    {m.totalQuestions}سؤال
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {selectablePastExams.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#354B52] dark:text-[#C5D3D6]">
                            اختر دورات امتحانية محددة (أو اترك الكل فارغاً لتضمين كل الدورات):
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                            {selectablePastExams.map((pe) => {
                              const checked = Boolean(block.selectedItemIds?.includes(pe.id));
                              return (
                                <label
                                  key={pe.id}
                                  className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => handleToggleBlockItem(block, pe.id)}
                                    className="accent-[#0E6B6E]"
                                  />
                                  <span className="truncate">{pe.title}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sticky Commit / Discard Bar when staged edits exist */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-4 left-4 right-4 lg:right-68 z-40 max-w-4xl mx-auto bg-[#0F1F24] dark:bg-[#141E22] text-white border border-[#2C4248] rounded-xl px-5 py-3.5 shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-medium flex flex-wrap items-center gap-2 tabular-nums">
            <span>لديك تغييرات غير معتمدة:</span>
            {changedBlocksCount > 0 && (
              <span className="text-[#78D3D3] font-semibold">
                {changedBlocksCount} كتلة معدّلة
              </span>
            )}
            {changedBlocksCount > 0 && stagedTaskMoveCount > 0 && (
              <span className="opacity-50">·</span>
            )}
            {stagedTaskMoveCount > 0 && (
              <span className="text-[#78D3D3] font-semibold">
                {stagedTaskMoveCount} مهمة منقولة
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscardChanges}
              className="px-3.5 py-2 text-xs font-medium text-white/80 hover:text-white border border-white/20 rounded-lg cursor-pointer whitespace-nowrap"
            >
              تراجع
            </button>
            <button
              type="button"
              onClick={handleCommitChanges}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#0E6B6E] hover:bg-[#138386] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <span>اعتماد وتطبيق الخطة</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Rebalance Preview Modal */}
      {rebalanceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                معاينة إعادة توزيع المهام المتأخرة
              </h3>
              <p className="text-sm text-[#53686E] dark:text-[#98ACB2]">
                سيتم توزيع المهام الفائتة بسلاسة على الأيام الدراسية المتاحة ضمن حدك اليومي (
                {preferences.dailyHours} ساعات/يوم).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm bg-[#F6F8F8] dark:bg-[#0F171A] rounded-xl p-4 tabular-nums">
              <div>
                <div className="text-xs text-[#687C82]">المهام المتأخرة</div>
                <div className="font-mono font-semibold text-[#0F1F24] dark:text-[#ECF2F2] mt-0.5">
                  {rebalanceModal.overdueCount} مهمة ({rebalanceModal.overdueHours} س)
                </div>
              </div>
              <div>
                <div className="text-xs text-[#687C82]">إجمالي المهام المعدّلة</div>
                <div className="font-mono font-semibold text-[#0F1F24] dark:text-[#ECF2F2] mt-0.5">
                  {rebalanceModal.affectedTasksCount} مهمة
                </div>
              </div>
              <div className="col-span-2 pt-2 border-t border-[#E2E8E7] dark:border-[#243439] text-xs text-[#53686E] dark:text-[#98ACB2]">
                النطاق الزمني للتوزيع: من{' '}
                <span className="font-mono text-[#0F1F24] dark:text-white">
                  {formatArabicDate(rebalanceModal.firstDate, false)}
                </span>{' '}
                حتى{' '}
                <span className="font-mono text-[#0F1F24] dark:text-white">
                  {formatArabicDate(rebalanceModal.lastDate, false)}
                </span>
              </div>
            </div>

            {rebalanceModal.unplacedCount > 0 && (
              <div className="p-3 rounded-lg bg-[#FDF2F2] dark:bg-[#331818] text-xs text-[#B91C1C] dark:text-[#F5B0B0]">
                تنبيه: يوجد {rebalanceModal.unplacedCount} مهمة تتجاوز السعة المتاحة قبل الامتحان،
                تم وضعها في اليوم الأخير قبل الامتحان — يُنصح بزيادة الساعات اليومية أو إلغاء بعض
                الكتل الاختيارية.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRebalanceModal(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] text-[#475B62] dark:text-[#A9BCC2] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmRebalance}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#0E6B6E] hover:bg-[#0B5659] rounded-lg cursor-pointer"
              >
                اعتماد إعادة التوزيع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
