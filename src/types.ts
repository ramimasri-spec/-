export type DepartmentId =
  | 'obgyn'
  | 'pediatrics'
  | 'internal'
  | 'surgery'
  | 'ent'
  | 'ophthalmology'
  | 'dermatology'
  | 'psychiatry';

export type TaskStatus = 'not_started' | 'in_progress' | 'completed' | 'needs_review';

export type StudySource = 'theory' | 'past_exams' | 'medboss' | 'review';

export type NavTab =
  | 'today'
  | 'annual'
  | 'schedule'
  | 'departments'
  | 'sources'
  | 'exams'
  | 'notebook'
  | 'analytics';

export type PlanBlockDepartment = DepartmentId | 'all';

export interface StudyPlanBlock {
  id: string;
  title: string;
  phase: 1 | 2 | 3 | 4;
  departmentId: PlanBlockDepartment;
  source: StudySource;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  enabled: boolean;
  selectedItemIds?: string[]; // Optional specific topic / MedBoss / pastExam IDs
  manualHours?: number; // Used for free review blocks or manual override
  notes?: string;
}

export interface DepartmentMeta {
  id: DepartmentId;
  name: string;
  shortName: string;
  examSharePercent: number;
  estimatedQuestions: number;
  colorHex: string;
  description: string;
  defaultHours: number;
  medbossBlocks: number;
}

export interface SyllabusTopic {
  id: string;
  departmentId: DepartmentId;
  title: string;
  subtopics: string;
  estimatedHours: number;
  priority: 'high' | 'medium' | 'standard';
  theoryDone: boolean;
  medbossDone: boolean;
  pastExamsDone: boolean;
  reviewCount: number;
  notes: string;
  lastStudiedAt?: string;
}

export interface PastExamSession {
  id: string;
  title: string;
  year: number;
  term: string;
  totalQuestions: number;
  solvedQuestions: number;
  correctCount: number | null;
  status: TaskStatus;
  solvedAt?: string;
  notes: string;
}

export interface MedBossModule {
  id: string;
  departmentId: DepartmentId;
  title: string;
  totalQuestions: number;
  solvedQuestions: number;
  correctCount: number;
  status: TaskStatus;
  lastPracticedAt?: string;
}

export interface ScheduledTask {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  departmentId: DepartmentId;
  topicId?: string;
  blockId?: string;
  source: StudySource;
  estimatedHours: number;
  completed: boolean;
  completedAt?: string;
  actualHours?: number;
  isCustom?: boolean;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  minutesStudied: number;
  questionsSolved: number;
  tasksCompleted: number;
  targetMinutes: number;
  note?: string;
}

export interface QuizQuestion {
  id: string;
  departmentId: DepartmentId;
  stem: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: 'أساسي' | 'متوسط' | 'سريري';
  reference: string;
}

export interface ExamAttempt {
  id: string;
  date: string; // ISO string
  mode: DepartmentId | 'mixed';
  totalQuestions: number;
  correctCount: number;
  durationSeconds: number;
  answers: Record<string, number>;
  questionIds: string[];
}

export interface StudyPreferences {
  studentName: string;
  examDate: string; // YYYY-MM-DD (default 2027-12-15)
  startDate: string; // YYYY-MM-DD
  dailyHours: number;
  dailyQuestionTarget: number;
  restDayOfWeek: number; // 0=Sun ... 5=Fri, 6=Sat, -1=none
  includeMedBoss: boolean;
  includePastExams: boolean;
  setupCompleted: boolean;
  darkMode: boolean;
}

export interface AppState {
  version: number;
  preferences: StudyPreferences;
  planBlocks: StudyPlanBlock[];
  topics: SyllabusTopic[];
  pastExams: PastExamSession[];
  medbossModules: MedBossModule[];
  schedule: ScheduledTask[];
  dailyLogs: Record<string, DailyLog>;
  examAttempts: ExamAttempt[];
  lastUpdated: string;
}
