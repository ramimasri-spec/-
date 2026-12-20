import { INITIAL_MEDBOSS_MODULES, INITIAL_PAST_EXAMS } from '../data/pastExams';
import { INITIAL_TOPICS } from '../data/syllabus';
import type { AppState, StudyPreferences } from '../types';
import { getTodayISO } from './date';
import { generateDefaultPlanBlocks, generateScheduleFromBlocks } from './planner';

const STORAGE_KEY = 'masar_watani_state_v1';
export const DEFAULT_EXAM_DATE = '2027-12-15';

export function createDefaultPreferences(): StudyPreferences {
  return {
    studentName: '',
    examDate: DEFAULT_EXAM_DATE,
    startDate: getTodayISO(),
    dailyHours: 6,
    dailyQuestionTarget: 40,
    restDayOfWeek: 5, // Friday
    includeMedBoss: true,
    includePastExams: true,
    setupCompleted: false,
    darkMode: false,
  };
}

export function createInitialState(): AppState {
  const preferences = createDefaultPreferences();
  const topics = INITIAL_TOPICS;
  const pastExams = INITIAL_PAST_EXAMS;
  const medbossModules = INITIAL_MEDBOSS_MODULES;
  const planBlocks = generateDefaultPlanBlocks(preferences, topics, pastExams, medbossModules);
  const schedule = generateScheduleFromBlocks(
    preferences,
    planBlocks,
    topics,
    pastExams,
    medbossModules,
    []
  );

  return {
    version: 2,
    preferences,
    planBlocks,
    topics,
    pastExams,
    medbossModules,
    schedule,
    dailyLogs: {},
    examAttempts: [],
    lastUpdated: new Date().toISOString(),
  };
}

function hydrateState(parsed: Partial<AppState>): AppState {
  const preferences = { ...createDefaultPreferences(), ...parsed.preferences };
  const topics = Array.isArray(parsed.topics) ? parsed.topics : INITIAL_TOPICS;
  const pastExams = Array.isArray(parsed.pastExams) ? parsed.pastExams : INITIAL_PAST_EXAMS;
  const medbossModules = Array.isArray(parsed.medbossModules)
    ? parsed.medbossModules
    : INITIAL_MEDBOSS_MODULES;

  // Seamless migration for users who started on v1 before planBlocks existed
  const planBlocks =
    Array.isArray(parsed.planBlocks) && parsed.planBlocks.length > 0
      ? parsed.planBlocks
      : generateDefaultPlanBlocks(preferences, topics, pastExams, medbossModules);

  const schedule = Array.isArray(parsed.schedule)
    ? parsed.schedule
    : generateScheduleFromBlocks(preferences, planBlocks, topics, pastExams, medbossModules, []);

  return {
    version: 2,
    preferences,
    planBlocks,
    topics,
    pastExams,
    medbossModules,
    schedule,
    dailyLogs: parsed.dailyLogs && typeof parsed.dailyLogs === 'object' ? parsed.dailyLogs : {},
    examAttempts: Array.isArray(parsed.examAttempts) ? parsed.examAttempts : [],
    lastUpdated: parsed.lastUpdated || new Date().toISOString(),
  };
}

export function loadState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialState();
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || !parsed.preferences || !Array.isArray(parsed.topics)) {
      return createInitialState();
    }
    return hydrateState(parsed);
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...state, lastUpdated: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota issues safely
  }
}

export function exportBackupJSON(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `masar-watani-backup-${getTodayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupJSON(text: string): AppState | null {
  try {
    const parsed = JSON.parse(text) as Partial<AppState>;
    if (!parsed || !parsed.preferences || !Array.isArray(parsed.topics)) {
      return null;
    }
    return hydrateState(parsed);
  } catch {
    return null;
  }
}
