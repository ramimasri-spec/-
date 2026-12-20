import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckSquare,
  ClipboardList,
  FileImage,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getTodayISO } from '../lib/date';
import {
  formatFileSize,
  loadNotebookState,
  saveNotebookState,
  type NotebookArtifact,
  type NotebookArtifactType,
  type NotebookChecklistData,
  type NotebookFlashcardsData,
  type NotebookMessage,
  type NotebookQuizData,
  type NotebookSource,
  type NotebookState,
  type NotebookSummaryData,
  type NotebookTutorMode,
} from '../lib/notebookStore';
import type { ScheduledTask } from '../types';
import { SafeMarkdown } from './SafeMarkdown';

interface NotebookStudioViewProps {
  onAddTaskToToday: (task: Omit<ScheduledTask, 'id' | 'completed'>) => void;
}

const ACCEPTED_EXTENSIONS = '.pdf,.txt,.md,.csv,.png,.jpg,.jpeg,.webp';
const MAX_FILE_BYTES = 6 * 1024 * 1024;
const MAX_ACTIVE_SOURCES = 6;

const STARTER_PROMPTS = [
  'ساعدني في فهم أهم الأفكار في هذه المصادر خطوة بخطوة',
  'اختبرني بسؤال سريري واحد على نمط الامتحان الوطني ولا تكشف الحل فوراً',
  'ما النقاط الامتحانية والفخاخ التي تتكرر في هذه الملفات؟',
  'اشرح لي الآلية السريرية الأساسية واطرح سؤالاً يتأكد من فهمي',
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, 'utf-8');
  });
}

function detectMime(file: File): { kind: 'text' | 'binary'; mimeType: string } | null {
  const nameLower = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();

  if (type === 'application/pdf' || nameLower.endsWith('.pdf')) {
    return { kind: 'binary', mimeType: 'application/pdf' };
  }
  if (type === 'image/png' || nameLower.endsWith('.png')) {
    return { kind: 'binary', mimeType: 'image/png' };
  }
  if (type === 'image/jpeg' || nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg')) {
    return { kind: 'binary', mimeType: 'image/jpeg' };
  }
  if (type === 'image/webp' || nameLower.endsWith('.webp')) {
    return { kind: 'binary', mimeType: 'image/webp' };
  }
  if (type === 'text/markdown' || nameLower.endsWith('.md')) {
    return { kind: 'text', mimeType: 'text/markdown' };
  }
  if (type === 'text/csv' || nameLower.endsWith('.csv')) {
    return { kind: 'text', mimeType: 'text/csv' };
  }
  if (type === 'text/plain' || nameLower.endsWith('.txt')) {
    return { kind: 'text', mimeType: 'text/plain' };
  }
  return null;
}

export function NotebookStudioView({ onAddTaskToToday }: NotebookStudioViewProps) {
  const [state, setState] = useState<NotebookState>({
    sources: [],
    messages: [],
    artifacts: [],
  });
  const [hydrated, setHydrated] = useState(false);

  const [mobilePane, setMobilePane] = useState<'sources' | 'chat' | 'studio'>('chat');
  const [mode, setMode] = useState<NotebookTutorMode>('socratic');
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Paste note form
  const [showPasteNote, setShowPasteNote] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  // Studio artifact generation
  const [generatingType, setGeneratingType] = useState<NotebookArtifactType | null>(null);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [quizSelections, setQuizSelections] = useState<Record<string, number>>({});
  const [quizHintOpen, setQuizHintOpen] = useState<Record<string, boolean>>({});
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Hydrate from IndexedDB once on mount
  useEffect(() => {
    let active = true;
    loadNotebookState().then((loaded) => {
      if (!active) return;
      setState(loaded);
      if (loaded.artifacts.length > 0) {
        setActiveArtifactId(loaded.artifacts[0].id);
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist to IndexedDB whenever state updates post-hydration
  useEffect(() => {
    if (!hydrated) return;
    void saveNotebookState(state);
  }, [state, hydrated]);

  // Scroll chat gently on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [state.messages.length, isAsking]);

  const activeSources = useMemo(
    () => state.sources.filter((s) => s.selected),
    [state.sources]
  );

  const activeArtifact = useMemo(
    () => state.artifacts.find((a) => a.id === activeArtifactId) || state.artifacts[0] || null,
    [state.artifacts, activeArtifactId]
  );

  const buildPayloadSources = () => {
    return activeSources.map((s) => ({
      id: s.id,
      name: s.name,
      mimeType: s.mimeType,
      kind: s.kind,
      textContent: s.textContent,
      base64Data: s.base64Data,
    }));
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    setErrorMsg(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const added: NotebookSource[] = [];
    for (const file of files) {
      const detected = detectMime(file);
      if (!detected) {
        setErrorMsg(`الملف "${file.name}" غير مدعوم. يُقبل PDF أو PNG/JPEG/WebP أو TXT/MD/CSV.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setErrorMsg(`حجم الملف "${file.name}" يتجاوز 6 ميجابايت.`);
        continue;
      }

      try {
        if (detected.kind === 'text') {
          const text = await readFileAsText(file);
          if (!text.trim()) {
            setErrorMsg(`الملف "${file.name}" فارغ.`);
            continue;
          }
          added.push({
            id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType: detected.mimeType,
            kind: 'text',
            sizeBytes: file.size,
            selected: true,
            addedAt: new Date().toISOString(),
            textContent: text.slice(0, 60000),
            previewText: text.trim().slice(0, 140),
          });
        } else {
          const base64Data = await readFileAsBase64(file);
          added.push({
            id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType: detected.mimeType,
            kind: 'binary',
            sizeBytes: file.size,
            selected: true,
            addedAt: new Date().toISOString(),
            base64Data,
          });
        }
      } catch {
        setErrorMsg(`تعذّرت قراءة الملف "${file.name}".`);
      }
    }

    if (added.length > 0) {
      setState((prev) => ({
        ...prev,
        sources: [...prev.sources, ...added],
      }));
    }
  };

  const handleAddPasteNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    const title = noteTitle.trim() || `ملاحظة دراسية ${state.sources.length + 1}`;
    const text = noteContent.trim().slice(0, 60000);
    const newSource: NotebookSource = {
      id: `note-${Date.now()}`,
      name: `${title}.txt`,
      mimeType: 'text/plain',
      kind: 'text',
      sizeBytes: new Blob([text]).size,
      selected: true,
      addedAt: new Date().toISOString(),
      textContent: text,
      previewText: text.slice(0, 140),
    };
    setState((prev) => ({ ...prev, sources: [...prev.sources, newSource] }));
    setNoteTitle('');
    setNoteContent('');
    setShowPasteNote(false);
    setErrorMsg(null);
  };

  const handleToggleSource = (id: string) => {
    setState((prev) => ({
      ...prev,
      sources: prev.sources.map((s) => (s.id === id ? { ...s, selected: !s.selected } : s)),
    }));
  };

  const handleDeleteSource = (id: string) => {
    setState((prev) => ({
      ...prev,
      sources: prev.sources.filter((s) => s.id !== id),
    }));
  };

  const sendQuestion = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isAsking) return;
    setErrorMsg(null);

    if (activeSources.length === 0) {
      setErrorMsg('يرجى رفع أو تفعيل مصدر واحد على الأقل من قائمة المصادر أولاً.');
      setMobilePane('sources');
      return;
    }
    if (activeSources.length > MAX_ACTIVE_SOURCES) {
      setErrorMsg(`يرجى تفعيل ${MAX_ACTIVE_SOURCES} مصادر كحد أقصى في السؤال الواحد.`);
      return;
    }

    const userMsg: NotebookMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      mode,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...state.messages, userMsg];
    setState((prev) => ({ ...prev, messages: nextHistory }));
    setQuestion('');
    setIsAsking(true);

    try {
      const resp = await fetch('/api/notebook/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          mode,
          sources: buildPayloadSources(),
          history: state.messages.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        answer?: string;
        citedSources?: string[];
        error?: string;
      };

      if (!resp.ok || !payload.answer) {
        setErrorMsg(payload.error || 'تعذّر الحصول على رد من المرشد الدراسي.');
        return;
      }

      const botMsg: NotebookMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: payload.answer,
        mode,
        citedSources: payload.citedSources || activeSources.map((s) => s.name),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, messages: [...prev.messages, botMsg] }));
    } catch {
      setErrorMsg('تعذّر الاتصال بالخادم. يرجى التأكد من تشغيل التطبيق والمحاولة مجدداً.');
    } finally {
      setIsAsking(false);
    }
  };

  const handleGenerateArtifact = async (type: NotebookArtifactType) => {
    setErrorMsg(null);
    if (activeSources.length === 0) {
      setErrorMsg('يرجى رفع أو تفعيل مصدر واحد على الأقل لتوليد أدوات المذاكرة.');
      setMobilePane('sources');
      return;
    }
    if (activeSources.length > MAX_ACTIVE_SOURCES) {
      setErrorMsg(`الحد الأقصى للمصادر المفعّلة هو ${MAX_ACTIVE_SOURCES} ملفات.`);
      return;
    }

    setGeneratingType(type);
    setMobilePane('studio');

    try {
      const resp = await fetch('/api/notebook/studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artifactType: type,
          sources: buildPayloadSources(),
          language: 'ar',
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        artifactType?: NotebookArtifactType;
        data?: NotebookArtifact['data'];
        sources?: string[];
        createdAt?: string;
        error?: string;
      };

      if (!resp.ok || !payload.data) {
        setErrorMsg(payload.error || 'تعذّر توليد المخرج الدراسي.');
        return;
      }

      const newArtifact: NotebookArtifact = {
        id: `art-${Date.now()}`,
        artifactType: type,
        data: payload.data,
        sources: payload.sources || activeSources.map((s) => s.name),
        createdAt: payload.createdAt || new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        artifacts: [newArtifact, ...prev.artifacts].slice(0, 12),
      }));
      setActiveArtifactId(newArtifact.id);
      setCardIndex(0);
      setCardFlipped(false);
      setQuizSelections({});
      setQuizHintOpen({});
    } catch {
      setErrorMsg('حدث خطأ في الاتصال بالخادم أثناء التوليد.');
    } finally {
      setGeneratingType(null);
    }
  };

  const handleDeleteArtifact = (id: string) => {
    setState((prev) => {
      const next = prev.artifacts.filter((a) => a.id !== id);
      if (activeArtifactId === id) {
        setActiveArtifactId(next[0]?.id || null);
      }
      return { ...prev, artifacts: next };
    });
  };

  const handleClearChat = () => {
    setState((prev) => ({ ...prev, messages: [] }));
    setErrorMsg(null);
  };

  const artifactLabel = (t: NotebookArtifactType) => {
    switch (t) {
      case 'summary':
        return 'ملخص مركّز';
      case 'quiz':
        return 'أسئلة تدريب';
      case 'flashcards':
        return 'بطاقات استذكار';
      case 'checklist':
        return 'خطة مراجعة';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="pb-5 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-[#53686E] dark:text-[#98ACB2]">
            مذاكرة موثقة بالمصادر · مستوحاة من NotebookLM
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
            استوديو المذاكرة المرشد
          </h1>
          <p className="text-sm text-[#53686E] dark:text-[#98ACB2]">
            ارفع ملفات محاضراتك أو صور الشرائح أو ملاحظاتك، واسأل ليقودك المرشد نحو الإجابة خطوة
            بخطوة بالاعتماد الحصري على مصادرَك.
          </p>
        </div>

        {/* Mobile pane switcher */}
        <div className="flex lg:hidden items-center p-1 bg-[#E9EFEF] dark:bg-[#1B282D] rounded-lg self-start">
          {(
            [
              { id: 'sources', label: `المصادر (${state.sources.length})` },
              { id: 'chat', label: 'المرشد' },
              { id: 'studio', label: 'الأدوات' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobilePane(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                mobilePane === tab.id
                  ? 'bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-white'
                  : 'text-[#53686E] dark:text-[#98ACB2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-[#FDF2F2] dark:bg-[#331818] border border-[#F1CACA] dark:border-[#6A2B2B] text-xs font-medium text-[#991B1B] dark:text-[#F5B0B0] flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="إغلاق التنبيه"
            className="shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main 3-Pane NotebookLM Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch min-h-[640px]">
        {/* ================= PANE 1: SOURCES ================= */}
        <section
          className={`lg:col-span-3 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl flex flex-col overflow-hidden ${
            mobilePane === 'sources' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="px-4 py-3.5 border-b border-[#E2E8E7] dark:border-[#243439] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                المصادر ({activeSources.length}/{state.sources.length})
              </h2>
              <p className="text-[11px] text-[#687C82] dark:text-[#82979E]">
                مفعّلة للسؤال الحالي
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPasteNote((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0B5659] dark:text-[#6ECACA] bg-[#EDF6F6] dark:bg-[#0E6B6E]/20 rounded-md hover:bg-[#DCEEEF] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>نص</span>
            </button>
          </div>

          <div className="p-4 space-y-3 flex-1 overflow-y-auto">
            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                if (e.dataTransfer.files?.length) {
                  void handleFilesSelected(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border border-dashed rounded-xl p-4 text-center space-y-1.5 transition-colors cursor-pointer ${
                isDraggingFile
                  ? 'border-[#0E6B6E] bg-[#EDF6F6] dark:bg-[#0E6B6E]/20'
                  : 'border-[#C9D6D6] dark:border-[#32464D] hover:border-[#0E6B6E]/60 bg-[#F9FAFA] dark:bg-[#0F171A]'
              }`}
            >
              <Upload className="w-5 h-5 mx-auto text-[#0E6B6E] dark:text-[#58C2C5]" />
              <div className="text-xs font-semibold text-[#0F1F24] dark:text-[#ECF2F2]">
                ارفع محاضرة أو شريحة
              </div>
              <div className="text-[11px] text-[#687C82] dark:text-[#82979E]">
                PDF · صور (PNG/JPG) · TXT/MD
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_EXTENSIONS}
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFilesSelected(e.target.files);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            {/* Paste Note Form */}
            {showPasteNote && (
              <form
                onSubmit={handleAddPasteNote}
                className="p-3 rounded-lg bg-[#F6F8F8] dark:bg-[#0F171A] border border-[#DCE5E5] dark:border-[#243439] space-y-2"
              >
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="عنوان الملاحظة (مثال: اليرقان الوليدي)"
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] focus:outline-none focus:border-[#0E6B6E]"
                />
                <textarea
                  rows={4}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="الصق هنا نصاً من المحاضرة أو شرح MedBoss..."
                  required
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#141E22] focus:outline-none focus:border-[#0E6B6E]"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasteNote(false)}
                    className="text-[11px] text-[#687C82] cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 text-[11px] font-semibold text-white bg-[#0E6B6E] rounded hover:bg-[#0B5659] cursor-pointer"
                  >
                    إضافة كمصدر
                  </button>
                </div>
              </form>
            )}

            {/* Sources List */}
            {state.sources.length === 0 ? (
              <p className="text-xs text-[#687C82] dark:text-[#82979E] text-center py-6 leading-relaxed">
                لا توجد مصادر بعد. ارفع ملفاً أو الصق ملاحظة ليبدأ المرشد بالإجابة منها.
              </p>
            ) : (
              <ul className="space-y-2">
                {state.sources.map((src) => {
                  const isImage = src.mimeType.startsWith('image/');
                  return (
                    <li
                      key={src.id}
                      className={`p-3 rounded-lg border transition-colors flex items-start gap-2.5 ${
                        src.selected
                          ? 'bg-[#EDF6F6]/60 dark:bg-[#0E6B6E]/15 border-[#0E6B6E]/35'
                          : 'bg-white dark:bg-[#0F171A] border-[#E2E8E7] dark:border-[#243439] opacity-70'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={src.selected}
                        onChange={() => handleToggleSource(src.id)}
                        aria-label={`تفعيل ${src.name}`}
                        className="mt-0.5 accent-[#0E6B6E] cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {isImage ? (
                            <FileImage className="w-3.5 h-3.5 text-[#1D5B79] shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-[#0E6B6E] shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-[#0F1F24] dark:text-[#ECF2F2] truncate">
                            {src.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#687C82] dark:text-[#82979E] font-mono tabular-nums mt-0.5">
                          {src.mimeType === 'application/pdf'
                            ? 'PDF'
                            : isImage
                            ? 'صورة'
                            : 'نص'}{' '}
                          · {formatFileSize(src.sizeBytes)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSource(src.id)}
                        aria-label={`حذف ${src.name}`}
                        className="p-1 text-[#8EA0A6] hover:text-[#B91C1C] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* ================= PANE 2: GUIDED SOCRATIC CHAT ================= */}
        <section
          className={`lg:col-span-5 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl flex flex-col overflow-hidden ${
            mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Mode Bar */}
          <div className="px-4 py-3 border-b border-[#E2E8E7] dark:border-[#243439] flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center p-0.5 bg-[#E9EFEF] dark:bg-[#1B282D] rounded-lg text-[11px]">
              {(
                [
                  { id: 'socratic', label: 'إرشاد خطوة بخطوة' },
                  { id: 'direct', label: 'إجابة موثّقة' },
                  { id: 'drill', label: 'تدريب سريري' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    mode === opt.id
                      ? 'bg-white dark:bg-[#0F171A] text-[#0F1F24] dark:text-white font-semibold'
                      : 'text-[#53686E] dark:text-[#98ACB2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {state.messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                className="text-[11px] text-[#687C82] hover:text-[#B91C1C] cursor-pointer whitespace-nowrap"
              >
                مسح المحادثة
              </button>
            )}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 p-5 space-y-5 overflow-y-auto max-h-[480px] lg:max-h-[540px]">
            {state.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-5 py-8">
                <div className="space-y-2 max-w-sm">
                  <MessageSquare className="w-7 h-7 mx-auto text-[#0E6B6E] dark:text-[#58C2C5]" />
                  <h3 className="font-display text-base font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                    {activeSources.length > 0
                      ? 'مصادرك جاهزة — كيف نبدأ؟'
                      : 'ارفع ملفاً لتبدأ المذاكرة الموجهة'}
                  </h3>
                  <p className="text-xs text-[#687C82] dark:text-[#82979E] leading-relaxed">
                    في نمط «إرشاد خطوة بخطوة»، لن يكشف المرشد الحل مباشرةً بل يقودك عبر تلميحات
                    وأسئلة سريرية قصيرة مستندة إلى ملفاتك.
                  </p>
                </div>

                {activeSources.length > 0 && (
                  <div className="w-full max-w-md grid grid-cols-1 gap-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendQuestion(prompt)}
                        className="text-right px-3.5 py-2.5 text-xs text-[#2A3F45] dark:text-[#C5D3D6] bg-[#F6F8F8] dark:bg-[#0F171A] border border-[#E2E8E7] dark:border-[#243439] hover:border-[#0E6B6E]/60 rounded-lg transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {state.messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-start' : 'items-stretch'}`}
                    >
                      {isUser ? (
                        <div className="max-w-[88%] px-4 py-2.5 rounded-xl bg-[#0E6B6E] text-white text-sm leading-relaxed">
                          {msg.text}
                        </div>
                      ) : (
                        <div className="bg-[#F6F8F8] dark:bg-[#0F171A] border border-[#E2E8E7] dark:border-[#243439] rounded-xl p-4 space-y-3">
                          <SafeMarkdown content={msg.text} />
                          <div className="pt-2 border-t border-[#E2E8E7] dark:border-[#243439] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#687C82] dark:text-[#82979E]">
                            <span className="truncate max-w-full">
                              المصادر:{' '}
                              {msg.citedSources?.slice(0, 3).join(' · ') || 'المصادر المفعّلة'}
                            </span>
                            {msg.mode === 'socratic' && (
                              <div className="flex items-center gap-3 shrink-0">
                                <button
                                  type="button"
                                  disabled={isAsking}
                                  onClick={() => void sendQuestion('أعطني تلميحاً إضافياً أبسط دون كشف الإجابة الكاملة.')}
                                  className="text-[#0E6B6E] dark:text-[#58C2C5] hover:underline cursor-pointer disabled:opacity-40"
                                >
                                  تلميح آخر
                                </button>
                                <button
                                  type="button"
                                  disabled={isAsking}
                                  onClick={() => void sendQuestion('اكشف الإجابة الكاملة الآن مع الشرح والتوثيق من المصدر.')}
                                  className="text-[#53686E] dark:text-[#A9BCC2] hover:underline cursor-pointer disabled:opacity-40"
                                >
                                  اكشف الإجابة
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {isAsking && (
                  <div className="flex items-center gap-2 text-xs text-[#687C82] dark:text-[#82979E] px-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0E6B6E]" />
                    <span>يراجع مصادرك لإعداد التوجيه المناسب...</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </>
            )}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(question);
            }}
            className="p-3.5 border-t border-[#E2E8E7] dark:border-[#243439] bg-white dark:bg-[#141E22] flex items-end gap-2"
          >
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendQuestion(question);
                }
              }}
              placeholder={
                activeSources.length > 0
                  ? 'اسأل عن فكرة في ملفاتك أو اكتب محاولتك للإجابة...'
                  : 'ارفع مصدراً أولاً للبدء بالأسئلة...'
              }
              className="flex-1 resize-none px-3.5 py-2 text-sm rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-[#F9FAFA] dark:bg-[#0F171A] focus:outline-none focus:border-[#0E6B6E]"
            />
            <button
              type="submit"
              disabled={isAsking || !question.trim()}
              aria-label="إرسال السؤال"
              className="p-2.5 rounded-lg bg-[#0E6B6E] hover:bg-[#0B5659] text-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4 rotate-180" />
            </button>
          </form>
        </section>

        {/* ================= PANE 3: STUDIO TOOLS ================= */}
        <section
          className={`lg:col-span-4 bg-white dark:bg-[#141E22] border border-[#E2E8E7] dark:border-[#243439] rounded-xl flex flex-col overflow-hidden ${
            mobilePane === 'studio' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="px-4 py-3.5 border-b border-[#E2E8E7] dark:border-[#243439]">
            <h2 className="font-display text-sm font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
              أدوات الاستوديو
            </h2>
            <p className="text-[11px] text-[#687C82] dark:text-[#82979E]">
              حوّل المصادر المفعّلة إلى أدوات مراجعة فورية
            </p>
          </div>

          <div className="p-4 space-y-4 flex-1 overflow-y-auto max-h-[600px]">
            {/* Action Grid */}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'summary', label: 'ملخص مركّز', icon: BookOpen },
                  { id: 'quiz', label: 'أسئلة تدريب', icon: CheckSquare },
                  { id: 'flashcards', label: 'بطاقات استذكار', icon: Layers },
                  { id: 'checklist', label: 'خطة مراجعة', icon: ClipboardList },
                ] as const
              ).map((tool) => {
                const Icon = tool.icon;
                const busy = generatingType === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    disabled={generatingType !== null}
                    onClick={() => void handleGenerateArtifact(tool.id)}
                    className="flex items-center gap-2 px-3 py-2.5 text-xs font-semibold rounded-lg border border-[#D4DDDD] dark:border-[#2E4046] bg-[#F9FAFA] dark:bg-[#0F171A] hover:border-[#0E6B6E]/60 hover:bg-[#EDF6F6]/60 dark:hover:bg-[#0E6B6E]/15 text-[#0F1F24] dark:text-[#ECF2F2] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#0E6B6E] shrink-0" />
                    ) : (
                      <Icon className="w-4 h-4 text-[#0E6B6E] dark:text-[#58C2C5] shrink-0" />
                    )}
                    <span className="truncate">{tool.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Saved Artifacts Selector */}
            {state.artifacts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#EDF1F1] dark:border-[#243439]">
                {state.artifacts.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => {
                      setActiveArtifactId(art.id);
                      setCardIndex(0);
                      setCardFlipped(false);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                      activeArtifact?.id === art.id
                        ? 'bg-[#0E6B6E] text-white border-[#0E6B6E]'
                        : 'bg-white dark:bg-[#0F171A] border-[#D4DDDD] dark:border-[#2E4046] text-[#53686E] dark:text-[#A9BCC2]'
                    }`}
                  >
                    {artifactLabel(art.artifactType)}
                  </button>
                ))}
              </div>
            )}

            {/* Active Artifact Viewer */}
            {!activeArtifact ? (
              <div className="py-10 text-center text-xs text-[#687C82] dark:text-[#82979E] leading-relaxed">
                اضغط على أي أداة أعلاه بعد تفعيل مصادرك لإنشاء ملخص امتحاني، اختبار تفاعلي، بطاقات
                استذكار، أو قائمة مهام قابلة للإضافة لخطة اليوم.
              </div>
            ) : (
              <div className="space-y-4 pt-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#0F1F24] dark:text-[#ECF2F2]">
                      {activeArtifact.data.title}
                    </h3>
                    <div className="text-[11px] text-[#687C82] dark:text-[#82979E] mt-0.5">
                      {activeArtifact.sources.slice(0, 2).join(' · ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteArtifact(activeArtifact.id)}
                    aria-label="حذف المخرج"
                    className="p-1 text-[#8EA0A6] hover:text-[#B91C1C] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* SUMMARY */}
                {activeArtifact.artifactType === 'summary' && (() => {
                  const data = activeArtifact.data as NotebookSummaryData;
                  return (
                    <div className="space-y-3 text-xs leading-relaxed">
                      <p className="text-[#354B52] dark:text-[#C5D3D6] bg-[#F6F8F8] dark:bg-[#0F171A] p-3 rounded-lg">
                        {data.overview}
                      </p>
                      <div className="space-y-2">
                        {data.keyPoints?.map((kp, i) => (
                          <div
                            key={i}
                            className="p-3 rounded-lg border border-[#E2E8E7] dark:border-[#243439] space-y-1"
                          >
                            <div className="font-semibold text-[#0F1F24] dark:text-white">
                              {kp.heading}
                            </div>
                            <div className="text-[#475B62] dark:text-[#B7C8CD]">{kp.detail}</div>
                            <div className="text-[11px] text-[#0E6B6E] dark:text-[#58C2C5]">
                              [{kp.source}]
                            </div>
                          </div>
                        ))}
                      </div>
                      {data.examTraps?.length > 0 && (
                        <div className="p-3 rounded-lg bg-[#FDF8F1] dark:bg-[#2B2114] border border-[#ECD6B5] dark:border-[#5E4521] space-y-1.5">
                          <div className="font-semibold text-[#8A530B] dark:text-[#F0C078]">
                            فخاخ امتحانية متكررة
                          </div>
                          <ul className="list-disc pr-4 space-y-1 text-[#5E3A08] dark:text-[#F2D9AE]">
                            {data.examTraps.map((trap, i) => (
                              <li key={i}>{trap}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* QUIZ */}
                {activeArtifact.artifactType === 'quiz' && (() => {
                  const data = activeArtifact.data as NotebookQuizData;
                  return (
                    <div className="space-y-3">
                      {data.questions?.map((q, qIdx) => {
                        const qKey = `${activeArtifact.id}-${qIdx}`;
                        const chosen = quizSelections[qKey];
                        const answered = chosen !== undefined;
                        const hintOpen = Boolean(quizHintOpen[qKey]);
                        return (
                          <div
                            key={qIdx}
                            className="p-3.5 rounded-lg border border-[#E2E8E7] dark:border-[#243439] space-y-2.5 text-xs"
                          >
                            <div className="font-semibold text-[#0F1F24] dark:text-[#ECF2F2] leading-relaxed">
                              <span className="font-mono text-[#687C82] ml-1.5">{qIdx + 1}.</span>
                              {q.stem}
                            </div>
                            <div className="space-y-1.5">
                              {q.options?.map((opt, oIdx) => {
                                const isRight = oIdx === q.correctIndex;
                                const isPicked = chosen === oIdx;
                                let cls =
                                  'border-[#D4DDDD] dark:border-[#2E4046] bg-white dark:bg-[#0F171A] hover:border-[#0E6B6E]/60';
                                if (answered) {
                                  if (isRight)
                                    cls =
                                      'border-[#15803D] bg-[#EEF7F1] dark:bg-[#143020] text-[#14532D] dark:text-[#A3E4B5]';
                                  else if (isPicked)
                                    cls =
                                      'border-[#B91C1C] bg-[#FDF2F2] dark:bg-[#331818] text-[#7F1D1D] dark:text-[#F5B0B0]';
                                }
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    onClick={() => {
                                      if (answered) return;
                                      setQuizSelections((prev) => ({ ...prev, [qKey]: oIdx }));
                                    }}
                                    className={`w-full text-right px-2.5 py-2 rounded-md border transition-colors cursor-pointer ${cls}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {!answered && q.hint && (
                              <button
                                type="button"
                                onClick={() =>
                                  setQuizHintOpen((prev) => ({ ...prev, [qKey]: !hintOpen }))
                                }
                                className="text-[11px] font-medium text-[#0E6B6E] dark:text-[#58C2C5] hover:underline cursor-pointer"
                              >
                                {hintOpen ? 'إخفاء التلميح' : 'أعطني تلميحاً'}
                              </button>
                            )}
                            {hintOpen && !answered && (
                              <div className="p-2 rounded bg-[#F6F8F8] dark:bg-[#0F171A] text-[11px] text-[#475B62] dark:text-[#A9BCC2]">
                                تلميح: {q.hint}
                              </div>
                            )}
                            {answered && (
                              <div className="p-2.5 rounded bg-[#F6F8F8] dark:bg-[#0F171A] text-[11px] space-y-1 leading-relaxed text-[#354B52] dark:text-[#C5D3D6]">
                                <div>{q.explanation}</div>
                                <div className="text-[#0E6B6E] dark:text-[#58C2C5]">[{q.source}]</div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* FLASHCARDS */}
                {activeArtifact.artifactType === 'flashcards' && (() => {
                  const data = activeArtifact.data as NotebookFlashcardsData;
                  const cards = data.cards || [];
                  const cur = cards[cardIndex];
                  if (!cur) return null;
                  return (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => setCardFlipped((f) => !f)}
                        className="w-full min-h-[180px] p-5 rounded-xl border border-[#DCE5E5] dark:border-[#2E4046] bg-[#F6F8F8] dark:bg-[#0F171A] flex flex-col items-center justify-center text-center gap-3 cursor-pointer transition-colors hover:border-[#0E6B6E]/60"
                      >
                        <div className="text-[11px] text-[#687C82] dark:text-[#82979E]">
                          {cardFlipped ? 'الإجابة' : 'السؤال (اضغط لقلب البطاقة)'}
                        </div>
                        <div className="text-sm font-semibold text-[#0F1F24] dark:text-white leading-relaxed">
                          {cardFlipped ? cur.back : cur.front}
                        </div>
                        <div className="text-[11px] text-[#0E6B6E] dark:text-[#58C2C5]">
                          [{cur.source}]
                        </div>
                      </button>
                      <div className="flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setCardIndex((i) => Math.max(0, i - 1));
                            setCardFlipped(false);
                          }}
                          disabled={cardIndex === 0}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#D4DDDD] dark:border-[#2E4046] disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>السابقة</span>
                        </button>
                        <span className="font-mono tabular-nums text-[#687C82]">
                          {cardIndex + 1} / {cards.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCardIndex((i) => Math.min(cards.length - 1, i + 1));
                            setCardFlipped(false);
                          }}
                          disabled={cardIndex >= cards.length - 1}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#D4DDDD] dark:border-[#2E4046] disabled:opacity-40 cursor-pointer"
                        >
                          <span>التالية</span>
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* CHECKLIST */}
                {activeArtifact.artifactType === 'checklist' && (() => {
                  const data = activeArtifact.data as NotebookChecklistData;
                  return (
                    <ul className="space-y-2 text-xs">
                      {data.items?.map((item, idx) => {
                        const key = `${activeArtifact.id}-chk-${idx}`;
                        const done = Boolean(checkedItems[key]);
                        return (
                          <li
                            key={idx}
                            className="p-3 rounded-lg border border-[#E2E8E7] dark:border-[#243439] space-y-2"
                          >
                            <label className="flex items-start gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={done}
                                onChange={() =>
                                  setCheckedItems((prev) => ({ ...prev, [key]: !done }))
                                }
                                className="mt-0.5 accent-[#0E6B6E]"
                              />
                              <div className="flex-1 min-w-0">
                                <div
                                  className={`font-semibold ${
                                    done
                                      ? 'line-through text-[#7B8E94]'
                                      : 'text-[#0F1F24] dark:text-[#ECF2F2]'
                                  }`}
                                >
                                  {item.task}
                                </div>
                                <div className="text-[#687C82] dark:text-[#82979E] mt-0.5">
                                  {item.focus} · [{item.source}]
                                </div>
                              </div>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                onAddTaskToToday({
                                  date: getTodayISO(),
                                  title: item.task,
                                  departmentId: 'internal',
                                  source: 'review',
                                  estimatedHours: 1,
                                  isCustom: true,
                                })
                              }
                              className="text-[11px] font-medium text-[#0E6B6E] dark:text-[#58C2C5] hover:underline cursor-pointer"
                            >
                              + إضافة لخطة اليوم
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
