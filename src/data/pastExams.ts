import type { MedBossModule, PastExamSession } from '../types';

export const INITIAL_PAST_EXAMS: PastExamSession[] = [
  { id: 'pe-2026-sep', title: 'دورة أيلول 2026', year: 2026, term: 'أيلول', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2026-may', title: 'دورة أيار 2026', year: 2026, term: 'أيار', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2025-oct', title: 'دورة تشرين الأول 2025', year: 2025, term: 'تشرين الأول', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2025-apr', title: 'دورة نيسان 2025', year: 2025, term: 'نيسان', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2024-oct', title: 'دورة تشرين الأول 2024', year: 2024, term: 'تشرين الأول', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2024-may', title: 'دورة أيار 2024', year: 2024, term: 'أيار', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2023-nov', title: 'دورة تشرين الثاني 2023', year: 2023, term: 'تشرين الثاني', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2023-may', title: 'دورة أيار 2023', year: 2023, term: 'أيار', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2022-oct', title: 'دورة تشرين الأول 2022', year: 2022, term: 'تشرين الأول', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2022-may', title: 'دورة أيار 2022', year: 2022, term: 'أيار', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2021-oct', title: 'دورة تشرين الأول 2021', year: 2021, term: 'تشرين الأول', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2021-may', title: 'دورة أيار 2021', year: 2021, term: 'أيار', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2020-oct', title: 'دورة تشرين الأول 2020', year: 2020, term: 'تشرين الأول', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2019-oct', title: 'دورة تشرين الأول 2019', year: 2019, term: 'تشرين الأول', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2019-mar', title: 'دورة آذار 2019', year: 2019, term: 'آذار', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
  { id: 'pe-2018-oct', title: 'دورة تشرين الأول 2018', year: 2018, term: 'تشرين الأول', totalQuestions: 240, solvedQuestions: 0, correctCount: null, status: 'not_started', notes: '' },
];

export const INITIAL_MEDBOSS_MODULES: MedBossModule[] = [
  // الداخلية
  { id: 'mb-int-cardio', departmentId: 'internal', title: 'MedBoss القلبية والأوعية', totalQuestions: 220, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-int-pulm', departmentId: 'internal', title: 'MedBoss الصدرية', totalQuestions: 180, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-int-gi', departmentId: 'internal', title: 'MedBoss الهضمية والكبد', totalQuestions: 190, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-int-nephro', departmentId: 'internal', title: 'MedBoss الكلوية والشوارد', totalQuestions: 150, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-int-endo', departmentId: 'internal', title: 'MedBoss الغدد الصم', totalQuestions: 170, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-int-heme', departmentId: 'internal', title: 'MedBoss الدم والأورام', totalQuestions: 140, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-int-neuro', departmentId: 'internal', title: 'MedBoss العصبية', totalQuestions: 175, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-int-id', departmentId: 'internal', title: 'MedBoss الخمجية والمفاصل', totalQuestions: 165, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  // الجراحة
  { id: 'mb-sur-gen', departmentId: 'surgery', title: 'MedBoss البطن الحاد والجراحة العامة', totalQuestions: 210, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-sur-hpb', departmentId: 'surgery', title: 'MedBoss الكبد والمرارة والثدي والدرق', totalQuestions: 180, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-sur-trauma', departmentId: 'surgery', title: 'MedBoss الصدرية والأوعية والرضوض', totalQuestions: 150, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-sur-uro', departmentId: 'surgery', title: 'MedBoss البولية والعظمية والعصبية', totalQuestions: 200, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  // الأطفال
  { id: 'mb-ped-neo', departmentId: 'pediatrics', title: 'MedBoss حديثو الولادة واللقاحات', totalQuestions: 190, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-ped-inf', departmentId: 'pediatrics', title: 'MedBoss الخمجيات والطفح والتنفسية', totalQuestions: 200, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-ped-sys', departmentId: 'pediatrics', title: 'MedBoss الهضمية والقلبية والكلوية والدم', totalQuestions: 210, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  // النسائية
  { id: 'mb-obg-obs', departmentId: 'obgyn', title: 'MedBoss التوليد والنزوف وارتفاع التوتر', totalQuestions: 220, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-obg-gyn', departmentId: 'obgyn', title: 'MedBoss النسائية والأورام والهرمونية', totalQuestions: 210, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  // الصغرى
  { id: 'mb-ent-all', departmentId: 'ent', title: 'MedBoss الأذنية والأنفية والحنجرية', totalQuestions: 140, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-oph-all', departmentId: 'ophthalmology', title: 'MedBoss العينية الشامل', totalQuestions: 130, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-der-all', departmentId: 'dermatology', title: 'MedBoss الجلدية والتناسلية', totalQuestions: 140, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
  { id: 'mb-psy-all', departmentId: 'psychiatry', title: 'MedBoss النفسية والوبائيات والأخلاقيات', totalQuestions: 150, solvedQuestions: 0, correctCount: 0, status: 'not_started' },
];
