export type NotebookTutorMode = 'socratic' | 'direct' | 'drill';

export type NotebookArtifactType = 'summary' | 'quiz' | 'flashcards' | 'checklist';

export interface NotebookSource {
  id: string;
  name: string;
  mimeType: string;
  kind: 'text' | 'binary';
  sizeBytes: number;
  selected: boolean;
  addedAt: string;
  textContent?: string;
  base64Data?: string;
  previewText?: string;
}

export interface NotebookMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: NotebookTutorMode;
  citedSources?: string[];
  createdAt: string;
}

export interface NotebookSummaryData {
  title: string;
  overview: string;
  keyPoints: Array<{ heading: string; detail: string; source: string }>;
  examTraps: string[];
}

export interface NotebookQuizData {
  title: string;
  questions: Array<{
    stem: string;
    options: string[];
    correctIndex: number;
    hint: string;
    explanation: string;
    source: string;
  }>;
}

export interface NotebookFlashcardsData {
  title: string;
  cards: Array<{ front: string; back: string; source: string }>;
}

export interface NotebookChecklistData {
  title: string;
  items: Array<{ task: string; focus: string; source: string }>;
}

export interface NotebookArtifact {
  id: string;
  artifactType: NotebookArtifactType;
  data:
    | NotebookSummaryData
    | NotebookQuizData
    | NotebookFlashcardsData
    | NotebookChecklistData;
  sources: string[];
  createdAt: string;
}

export interface NotebookState {
  sources: NotebookSource[];
  messages: NotebookMessage[];
  artifacts: NotebookArtifact[];
}

const DB_NAME = 'masar_watani_notebook_db';
const DB_VERSION = 1;
const STORE_NAME = 'notebook_state';
const STATE_KEY = 'default_notebook';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadNotebookState(): Promise<NotebookState> {
  const empty: NotebookState = { sources: [], messages: [], artifacts: [] };
  if (typeof window === 'undefined' || !window.indexedDB) {
    return empty;
  }
  try {
    const db = await openDB();
    return await new Promise<NotebookState>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => {
        const res = req.result as Partial<NotebookState> | undefined;
        resolve({
          sources: Array.isArray(res?.sources) ? res.sources : [],
          messages: Array.isArray(res?.messages) ? res.messages : [],
          artifacts: Array.isArray(res?.artifacts) ? res.artifacts : [],
        });
      };
      req.onerror = () => resolve(empty);
    });
  } catch {
    return empty;
  }
}

export async function saveNotebookState(state: NotebookState): Promise<void> {
  if (typeof window === 'undefined' || !window.indexedDB) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage errors gracefully
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
