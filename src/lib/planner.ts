import { DEPARTMENT_MAP } from '../data/syllabus';
import type {
  DepartmentId,
  MedBossModule,
  PastExamSession,
  ScheduledTask,
  StudyPlanBlock,
  StudyPreferences,
  StudySource,
  SyllabusTopic,
} from '../types';
import { addDays, diffDays, getDayOfWeek } from './date';

interface QueueItem {
  title: string;
  departmentId: DepartmentId;
  topicId?: string;
  blockId?: string;
  source: StudySource;
  estimatedHours: number;
}

export interface RebalancePreview {
  overdueCount: number;
  overdueHours: number;
  affectedTasksCount: number;
  firstDate: string;
  lastDate: string;
  unplacedCount: number;
  nextSchedule: ScheduledTask[];
}

export interface BlockCapacityInfo {
  studyDays: number;
  availableHours: number;
  requiredHours: number;
  status: 'comfortable' | 'balanced' | 'tight' | 'invalid';
  utilizationPercent: number;
}

export function getStudyDatesBetween(
  startISO: string,
  endISO: string,
  restDayOfWeek: number
): string[] {
  if (endISO < startISO) return [];
  const span = diffDays(startISO, endISO);
  const dates: string[] = [];
  for (let i = 0; i <= span; i++) {
    const iso = addDays(startISO, i);
    if (restDayOfWeek >= 0 && getDayOfWeek(iso) === restDayOfWeek) continue;
    dates.push(iso);
  }
  return dates;
}

export function getAvailableHoursBetween(
  startISO: string,
  endISO: string,
  preferences: StudyPreferences
): { studyDays: number; availableHours: number } {
  const days = getStudyDatesBetween(startISO, endISO, preferences.restDayOfWeek);
  return {
    studyDays: days.length,
    availableHours: +(days.length * Math.max(1, preferences.dailyHours)).toFixed(1),
  };
}

export function getPhaseLabel(phase: StudyPlanBlock['phase']): string {
  switch (phase) {
    case 1:
      return 'المرحلة 1 · التأسيس النظري';
    case 2:
      return 'المرحلة 2 · بنك MedBoss';
    case 3:
      return 'المرحلة 3 · الدورات السابقة';
    case 4:
      return 'المرحلة 4 · المراجعة المكثفة';
  }
}

export function getSourceLabel(source: StudySource): string {
  switch (source) {
    case 'theory':
      return 'دراسة نظرية';
    case 'medboss':
      return 'MedBoss';
    case 'past_exams':
      return 'دورات سابقة';
    case 'review':
      return 'مراجعة واختبار';
  }
}

/**
 * Computes required hours for a block from its linked topics, MedBoss modules, or past exams.
 */
export function estimateBlockHours(
  block: StudyPlanBlock,
  topics: SyllabusTopic[],
  pastExams: PastExamSession[],
  medbossModules: MedBossModule[]
): number {
  if (typeof block.manualHours === 'number' && block.manualHours > 0) {
    return block.manualHours;
  }

  const filterIds = block.selectedItemIds && block.selectedItemIds.length > 0
    ? new Set(block.selectedItemIds)
    : null;

  if (block.source === 'theory') {
    const items = topics.filter((t) => {
      const deptMatch = block.departmentId === 'all' || t.departmentId === block.departmentId;
      const idMatch = !filterIds || filterIds.has(t.id);
      return deptMatch && idMatch && !t.theoryDone;
    });
    return items.reduce((acc, t) => acc + t.estimatedHours, 0);
  }

  if (block.source === 'medboss') {
    const items = medbossModules.filter((m) => {
      const deptMatch = block.departmentId === 'all' || m.departmentId === block.departmentId;
      const idMatch = !filterIds || filterIds.has(m.id);
      return deptMatch && idMatch && m.status !== 'completed';
    });
    // ~70 questions per 2.5h session
    return items.reduce((acc, m) => acc + Math.max(2, Math.round((m.totalQuestions / 70) * 2) / 2), 0);
  }

  if (block.source === 'past_exams') {
    const items = pastExams.filter((p) => {
      const idMatch = !filterIds || filterIds.has(p.id);
      return idMatch && p.status !== 'completed';
    });
    return items.length * 4;
  }

  // Review blocks default proportional to day span if no manual hours set
  return 24;
}

export function evaluateBlockCapacity(
  block: StudyPlanBlock,
  preferences: StudyPreferences,
  topics: SyllabusTopic[],
  pastExams: PastExamSession[],
  medbossModules: MedBossModule[]
): BlockCapacityInfo {
  if (!block.startDate || !block.endDate || block.endDate < block.startDate) {
    return {
      studyDays: 0,
      availableHours: 0,
      requiredHours: 0,
      status: 'invalid',
      utilizationPercent: 0,
    };
  }
  const { studyDays, availableHours } = getAvailableHoursBetween(
    block.startDate,
    block.endDate,
    preferences
  );
  const requiredHours = estimateBlockHours(block, topics, pastExams, medbossModules);
  const utilizationPercent =
    availableHours > 0 ? Math.round((requiredHours / availableHours) * 100) : 999;

  let status: BlockCapacityInfo['status'] = 'balanced';
  if (utilizationPercent > 105) status = 'tight';
  else if (utilizationPercent < 55) status = 'comfortable';

  return {
    studyDays,
    availableHours,
    requiredHours,
    status,
    utilizationPercent,
  };
}

/**
 * Generates sequential annual StudyPlanBlocks covering the full span from startDate to examDate.
 * Phase 1: Foundational theory for each department sequentially
 * Phase 2: MedBoss question banks sequentially (if enabled)
 * Phase 3: Syrian National Past Exams 2018-2026 (if enabled)
 * Phase 4: Comprehensive final review & mock exam sprint
 */
export function generateDefaultPlanBlocks(
  preferences: StudyPreferences,
  topics: SyllabusTopic[],
  pastExams: PastExamSession[],
  medbossModules: MedBossModule[]
): StudyPlanBlock[] {
  const start = preferences.startDate;
  const endLimit = addDays(preferences.examDate, -1) > start ? addDays(preferences.examDate, -1) : preferences.examDate;
  const totalDays = Math.max(14, diffDays(start, endLimit));

  // Build weighted blueprints for sequential allocation
  const rawDefs: Array<{
    title: string;
    phase: StudyPlanBlock['phase'];
    departmentId: StudyPlanBlock['departmentId'];
    source: StudySource;
    weight: number;
    manualHours?: number;
  }> = [
    // Phase 1: Theory (Sequential by high-yield departments)
    { title: 'النسائية والتوليد — نظري', phase: 1, departmentId: 'obgyn', source: 'theory', weight: 10 },
    { title: 'طب الأطفال — نظري', phase: 1, departmentId: 'pediatrics', source: 'theory', weight: 10 },
    { title: 'الأمراض الداخلية — نظري', phase: 1, departmentId: 'internal', source: 'theory', weight: 19 },
    { title: 'الجراحة العامة والتخصصية — نظري', phase: 1, departmentId: 'surgery', source: 'theory', weight: 13 },
    { title: 'الأذنية والأنفية والحنجرية — نظري', phase: 1, departmentId: 'ent', source: 'theory', weight: 4 },
    { title: 'طب العيون وجراحتها — نظري', phase: 1, departmentId: 'ophthalmology', source: 'theory', weight: 4 },
    { title: 'الجلدية والتناسلية — نظري', phase: 1, departmentId: 'dermatology', source: 'theory', weight: 4 },
    { title: 'النفسية والوقائي والشرعي — نظري', phase: 1, departmentId: 'psychiatry', source: 'theory', weight: 4 },
  ];

  if (preferences.includeMedBoss) {
    rawDefs.push(
      { title: 'MedBoss — النسائية والتوليد', phase: 2, departmentId: 'obgyn', source: 'medboss', weight: 5 },
      { title: 'MedBoss — طب الأطفال', phase: 2, departmentId: 'pediatrics', source: 'medboss', weight: 5 },
      { title: 'MedBoss — الأمراض الداخلية', phase: 2, departmentId: 'internal', source: 'medboss', weight: 10 },
      { title: 'MedBoss — الجراحة', phase: 2, departmentId: 'surgery', source: 'medboss', weight: 6 },
      { title: 'MedBoss — الأقسام الصغرى', phase: 2, departmentId: 'ent', source: 'medboss', weight: 4 }
    );
  }

  if (preferences.includePastExams) {
    rawDefs.push({
      title: 'الدورات السابقة للامتحان الوطني (2018–2026)',
      phase: 3,
      departmentId: 'all',
      source: 'past_exams',
      weight: 14,
    });
  }

  rawDefs.push({
    title: 'المراجعة المكثفة والمحاكاة الشاملة',
    phase: 4,
    departmentId: 'all',
    source: 'review',
    weight: 16,
    manualHours: Math.max(20, Math.round(totalDays * 0.14 * preferences.dailyHours)),
  });

  // Compute exact sequential date spans filling start -> endLimit
  const totalWeight = rawDefs.reduce((a, b) => a + b.weight, 0);
  const blocks: StudyPlanBlock[] = [];
  let cursor = start;

  rawDefs.forEach((def, idx) => {
    const isLast = idx === rawDefs.length - 1;
    const allocatedDays = isLast
      ? Math.max(1, diffDays(cursor, endLimit))
      : Math.max(2, Math.round((def.weight / totalWeight) * totalDays));

    let blockEnd = isLast ? endLimit : addDays(cursor, allocatedDays - 1);
    if (blockEnd > endLimit) blockEnd = endLimit;
    if (blockEnd < cursor) blockEnd = cursor;

    // Special case: "MedBoss — الأقسام الصغرى" selects all minor dept MedBoss modules
    let selectedItemIds: string[] | undefined;
    let deptId: StudyPlanBlock['departmentId'] = def.departmentId;
    if (def.title === 'MedBoss — الأقسام الصغرى') {
      deptId = 'all';
      selectedItemIds = medbossModules
        .filter((m) => ['ent', 'ophthalmology', 'dermatology', 'psychiatry'].includes(m.departmentId))
        .map((m) => m.id);
    }

    const block: StudyPlanBlock = {
      id: `blk-${idx + 1}`,
      title: def.title,
      phase: def.phase,
      departmentId: deptId,
      source: def.source,
      startDate: cursor,
      endDate: blockEnd,
      enabled: true,
      selectedItemIds,
      manualHours: def.manualHours,
    };

    // Keep computed hours realistic for review
    if (def.source === 'review') {
      const cap = getAvailableHoursBetween(cursor, blockEnd, preferences).availableHours;
      block.manualHours = Math.max(10, Math.round(cap * 0.85));
    }

    blocks.push(block);

    const nextStart = addDays(blockEnd, 1);
    cursor = nextStart <= endLimit ? nextStart : endLimit;
  });

  // Reference topics/pastExams lengths to satisfy strict callers if needed
  void topics;
  void pastExams;

  return blocks;
}

function buildQueueForBlock(
  block: StudyPlanBlock,
  preferences: StudyPreferences,
  topics: SyllabusTopic[],
  pastExams: PastExamSession[],
  medbossModules: MedBossModule[]
): QueueItem[] {
  const queue: QueueItem[] = [];
  const filterIds =
    block.selectedItemIds && block.selectedItemIds.length > 0
      ? new Set(block.selectedItemIds)
      : null;
  const fallbackDept: DepartmentId =
    block.departmentId === 'all' ? 'internal' : block.departmentId;
  const chunkHours = Math.max(2, Math.min(3, Math.round(preferences.dailyHours / 2)));

  if (block.source === 'theory') {
    const items = topics.filter((t) => {
      const deptMatch = block.departmentId === 'all' || t.departmentId === block.departmentId;
      const idMatch = !filterIds || filterIds.has(t.id);
      return deptMatch && idMatch && !t.theoryDone;
    });
    for (const topic of items) {
      const parts = Math.max(1, Math.ceil(topic.estimatedHours / chunkHours));
      for (let p = 1; p <= parts; p++) {
        queue.push({
          title: parts > 1 ? `${topic.title} (${p}/${parts})` : topic.title,
          departmentId: topic.departmentId,
          topicId: topic.id,
          blockId: block.id,
          source: 'theory',
          estimatedHours:
            p === parts
              ? Math.max(1, +(topic.estimatedHours - chunkHours * (parts - 1)).toFixed(1))
              : chunkHours,
        });
      }
    }
    return queue;
  }

  if (block.source === 'medboss') {
    const mods = medbossModules.filter((m) => {
      const deptMatch = block.departmentId === 'all' || m.departmentId === block.departmentId;
      const idMatch = !filterIds || filterIds.has(m.id);
      return deptMatch && idMatch && m.status !== 'completed';
    });
    for (const m of mods) {
      const est = Math.max(2, Math.round((m.totalQuestions / 70) * 2) / 2);
      const parts = Math.max(1, Math.ceil(est / 3));
      for (let p = 1; p <= parts; p++) {
        queue.push({
          title: parts > 1 ? `MedBoss: ${m.title} (${p}/${parts})` : `حل بنك أسئلة: ${m.title}`,
          departmentId: m.departmentId,
          blockId: block.id,
          source: 'medboss',
          estimatedHours: +(est / parts).toFixed(1),
        });
      }
    }
    return queue;
  }

  if (block.source === 'past_exams') {
    const exams = pastExams
      .filter((p) => {
        const idMatch = !filterIds || filterIds.has(p.id);
        return idMatch && p.status !== 'completed';
      })
      .sort((a, b) => a.year - b.year);
    for (const pe of exams) {
      queue.push({
        title: `حل ومراجعة ${pe.title} (${pe.totalQuestions} سؤال)`,
        departmentId: fallbackDept,
        blockId: block.id,
        source: 'past_exams',
        estimatedHours: 4,
      });
    }
    return queue;
  }

  // Review block — generate rotating high-yield revision & mock exam tasks
  const totalReviewHours =
    typeof block.manualHours === 'number' && block.manualHours > 0
      ? block.manualHours
      : Math.max(12, getAvailableHoursBetween(block.startDate, block.endDate, preferences).availableHours * 0.85);

  const cycle: Array<{ title: string; departmentId: DepartmentId; hours: number }> =
    block.departmentId === 'all'
      ? [
          { title: 'مراجعة شاملة — النسائية والتوليد', departmentId: 'obgyn', hours: 3 },
          { title: 'مراجعة شاملة — طب الأطفال', departmentId: 'pediatrics', hours: 3 },
          { title: 'مراجعة شاملة — الأمراض الداخلية (1/2)', departmentId: 'internal', hours: 3 },
          { title: 'مراجعة شاملة — الأمراض الداخلية (2/2)', departmentId: 'internal', hours: 3 },
          { title: 'مراجعة شاملة — الجراحة', departmentId: 'surgery', hours: 3 },
          { title: 'مراجعة سريعة — الأذنية والعينية', departmentId: 'ent', hours: 2 },
          { title: 'مراجعة سريعة — الجلدية والنفسية والوقائي', departmentId: 'dermatology', hours: 2 },
          { title: 'اختبار تجريبي شامل وتحليل الأخطاء', departmentId: 'internal', hours: 3 },
        ]
      : [
          {
            title: `مراجعة مركّزة وأخطاء — ${DEPARTMENT_MAP[block.departmentId]?.shortName || ''}`,
            departmentId: block.departmentId,
            hours: 2.5,
          },
          {
            title: `اختبار تجريبي — ${DEPARTMENT_MAP[block.departmentId]?.shortName || ''}`,
            departmentId: block.departmentId,
            hours: 2,
          },
        ];

  let acc = 0;
  let idx = 0;
  while (acc < totalReviewHours && idx < 400) {
    const item = cycle[idx % cycle.length];
    const hrs = Math.min(item.hours, Math.max(1, +(totalReviewHours - acc).toFixed(1)));
    queue.push({
      title: item.title,
      departmentId: item.departmentId,
      blockId: block.id,
      source: 'review',
      estimatedHours: hrs,
    });
    acc += hrs;
    idx++;
  }
  return queue;
}

/**
 * Generates daily tasks strictly aligned to each enabled StudyPlanBlock's [startDate, endDate] range.
 * Preserves completed tasks and user-added custom tasks.
 */
export function generateScheduleFromBlocks(
  preferences: StudyPreferences,
  blocks: StudyPlanBlock[],
  topics: SyllabusTopic[],
  pastExams: PastExamSession[],
  medbossModules: MedBossModule[],
  existingTasks: ScheduledTask[] = []
): ScheduledTask[] {
  const preserved = existingTasks.filter((t) => t.completed || t.isCustom);
  const usedHoursByDate: Record<string, number> = {};
  for (const t of preserved) {
    usedHoursByDate[t.date] = (usedHoursByDate[t.date] || 0) + t.estimatedHours;
  }

  const orderedBlocks = [...blocks]
    .filter((b) => b.enabled && b.startDate <= b.endDate)
    .sort((a, b) => (a.startDate === b.startDate ? a.phase - b.phase : a.startDate.localeCompare(b.startDate)));

  const generated: ScheduledTask[] = [];
  const capPerDay = Math.max(2, preferences.dailyHours);
  let counter = 1;

  for (const block of orderedBlocks) {
    const dates = getStudyDatesBetween(
      block.startDate,
      block.endDate,
      preferences.restDayOfWeek
    );
    if (dates.length === 0) continue;

    const queue = buildQueueForBlock(block, preferences, topics, pastExams, medbossModules);
    if (queue.length === 0) continue;

    // Distribute queue evenly across block dates respecting daily cap where possible
    let dateIdx = 0;
    for (const item of queue) {
      let targetDate = dates[dateIdx];
      let attempts = 0;

      // Advance to a day with available capacity inside the block
      while (
        attempts < dates.length &&
        (usedHoursByDate[targetDate] || 0) > 0 &&
        (usedHoursByDate[targetDate] || 0) + item.estimatedHours > capPerDay + 0.5
      ) {
        dateIdx = Math.min(dates.length - 1, dateIdx + 1);
        targetDate = dates[dateIdx];
        attempts++;
        if (dateIdx === dates.length - 1) break;
      }

      generated.push({
        id: `task-${block.id}-${counter++}`,
        date: targetDate,
        title: item.title,
        departmentId: item.departmentId,
        topicId: item.topicId,
        blockId: block.id,
        source: item.source,
        estimatedHours: item.estimatedHours,
        completed: false,
      });

      usedHoursByDate[targetDate] = (usedHoursByDate[targetDate] || 0) + item.estimatedHours;
      if ((usedHoursByDate[targetDate] || 0) >= capPerDay && dateIdx < dates.length - 1) {
        dateIdx++;
      }
    }
  }

  return [...preserved, ...generated].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Legacy wrapper used by SetupWizard initial generation.
 */
export function generateStudySchedule(
  preferences: StudyPreferences,
  topics: SyllabusTopic[],
  pastExams: PastExamSession[],
  medbossModules: MedBossModule[]
): ScheduledTask[] {
  const blocks = generateDefaultPlanBlocks(preferences, topics, pastExams, medbossModules);
  return generateScheduleFromBlocks(preferences, blocks, topics, pastExams, medbossModules, []);
}

/**
 * Smart automatic redistribution of overdue unfinished tasks across remaining study days
 * up to examDate without exceeding dailyHours capacity or touching completed/custom tasks.
 */
export function previewRebalanceOverdue(
  schedule: ScheduledTask[],
  preferences: StudyPreferences,
  todayISO: string
): RebalancePreview {
  const endLimit =
    addDays(preferences.examDate, -1) >= todayISO
      ? addDays(preferences.examDate, -1)
      : preferences.examDate;

  const studyDates = getStudyDatesBetween(todayISO, endLimit, preferences.restDayOfWeek);
  const lockedTasks = schedule.filter((t) => t.completed || t.isCustom);
  const overdueTasks = schedule
    .filter((t) => !t.completed && !t.isCustom && t.date < todayISO)
    .sort((a, b) => a.date.localeCompare(b.date));
  const futureTasks = schedule
    .filter((t) => !t.completed && !t.isCustom && t.date >= todayISO)
    .sort((a, b) => a.date.localeCompare(b.date));

  const overdueHours = +overdueTasks.reduce((a, t) => a + t.estimatedHours, 0).toFixed(1);

  if (overdueTasks.length === 0 || studyDates.length === 0) {
    return {
      overdueCount: overdueTasks.length,
      overdueHours,
      affectedTasksCount: 0,
      firstDate: todayISO,
      lastDate: todayISO,
      unplacedCount: overdueTasks.length,
      nextSchedule: schedule,
    };
  }

  const usedHoursByDate: Record<string, number> = {};
  for (const t of lockedTasks) {
    if (t.date >= todayISO) {
      usedHoursByDate[t.date] = (usedHoursByDate[t.date] || 0) + t.estimatedHours;
    }
  }

  // Merge overdue ahead of future tasks while keeping original chronological order
  const queue = [...overdueTasks, ...futureTasks];
  const cap = Math.max(2, preferences.dailyHours);
  let dateIdx = 0;
  let movedCount = 0;
  let unplacedCount = 0;
  let firstMoved = '';
  let lastMoved = '';
  const redistributed: ScheduledTask[] = [];

  for (const task of queue) {
    while (
      dateIdx < studyDates.length &&
      (usedHoursByDate[studyDates[dateIdx]] || 0) > 0 &&
      (usedHoursByDate[studyDates[dateIdx]] || 0) + task.estimatedHours > cap + 0.5
    ) {
      dateIdx++;
    }

    if (dateIdx >= studyDates.length) {
      // Place on the last available day before exam so no task is ever silently dropped
      unplacedCount++;
      const fallback = studyDates[studyDates.length - 1];
      if (fallback !== task.date) movedCount++;
      lastMoved = fallback;
      if (!firstMoved) firstMoved = fallback;
      redistributed.push({ ...task, date: fallback });
      continue;
    }

    const assignedDate = studyDates[dateIdx];
    usedHoursByDate[assignedDate] = (usedHoursByDate[assignedDate] || 0) + task.estimatedHours;

    if (assignedDate !== task.date) {
      movedCount++;
      if (!firstMoved) firstMoved = assignedDate;
      lastMoved = assignedDate;
    }
    redistributed.push({ ...task, date: assignedDate });

    if ((usedHoursByDate[assignedDate] || 0) >= cap) {
      dateIdx++;
    }
  }

  return {
    overdueCount: overdueTasks.length,
    overdueHours,
    affectedTasksCount: movedCount,
    firstDate: firstMoved || todayISO,
    lastDate: lastMoved || todayISO,
    unplacedCount,
    nextSchedule: [...lockedTasks, ...redistributed].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function getActiveBlocksForDate(
  blocks: StudyPlanBlock[],
  dateISO: string
): StudyPlanBlock[] {
  return blocks
    .filter((b) => b.enabled && b.startDate <= dateISO && b.endDate >= dateISO)
    .sort((a, b) => a.phase - b.phase);
}

export function getPhaseInfo(todayISO: string, startISO: string, examISO: string) {
  const total = Math.max(1, diffDays(startISO, examISO));
  const elapsed = Math.max(0, Math.min(total, diffDays(startISO, todayISO)));
  const ratio = elapsed / total;

  if (ratio < 0.55) {
    return {
      index: 1,
      name: 'المرحلة الأولى: التأسيس النظري',
      description: 'إنهاء المحاضرات الأساسية لكل قسم ضمن الموعد المحدد له.',
      percentInPhase: Math.round((ratio / 0.55) * 100),
    };
  }
  if (ratio < 0.85) {
    return {
      index: 2,
      name: 'المرحلة الثانية: MedBoss والدورات السابقة',
      description: 'حل بنوك الأسئلة ودورات الامتحان الوطني وتحليل الأفكار المتكررة.',
      percentInPhase: Math.round(((ratio - 0.55) / 0.3) * 100),
    };
  }
  return {
    index: 3,
    name: 'المرحلة الثالثة: المراجعة المكثفة والاختبارات',
    description: 'تثبيت النقاط الذهبية والأخطاء الشائعة مع محاكاة كاملة للامتحان.',
    percentInPhase: Math.round(((ratio - 0.85) / 0.15) * 100),
  };
}
