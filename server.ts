import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_BINARY_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const ALLOWED_TEXT_MIMES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
]);

const MAX_SOURCES = 6;
const MAX_BASE64_LENGTH = 8 * 1024 * 1024; // ~6MB raw binary
const MAX_TEXT_LENGTH = 60000;
const MAX_QUESTION_LENGTH = 2500;
const MAX_HISTORY_ITEMS = 16;

interface IncomingSource {
  id?: unknown;
  name?: unknown;
  mimeType?: unknown;
  kind?: unknown; // 'text' | 'binary'
  textContent?: unknown;
  base64Data?: unknown;
}

interface IncomingMessage {
  role?: unknown;
  text?: unknown;
}

type ValidSource =
  | { name: string; kind: 'text'; mimeType: string; textContent: string }
  | { name: string; kind: 'binary'; mimeType: string; base64Data: string };

function sanitizeSources(raw: unknown): { ok: true; sources: ValidSource[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'قائمة المصادر غير صالحة.' };
  }
  if (raw.length === 0) {
    return { ok: false, error: 'يرجى رفع أو تفعيل مصدر واحد على الأقل قبل طرح السؤال.' };
  }
  if (raw.length > MAX_SOURCES) {
    return { ok: false, error: `الحد الأقصى للمصادر المفعّلة في الطلب الواحد هو ${MAX_SOURCES} ملفات.` };
  }

  const sources: ValidSource[] = [];
  for (const item of raw as IncomingSource[]) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'أحد المصادر المرفوعة غير صالح.' };
    }
    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 140) : 'ملف دراسي';
    const mimeType = typeof item.mimeType === 'string' ? item.mimeType.trim().toLowerCase() : '';
    const kind = item.kind;

    if (kind === 'text') {
      if (mimeType && !ALLOWED_TEXT_MIMES.has(mimeType)) {
        return { ok: false, error: `نوع الملف النصي غير مدعوم (${name}).` };
      }
      if (typeof item.textContent !== 'string' || !item.textContent.trim()) {
        return { ok: false, error: `المصدر النصي (${name}) فارغ.` };
      }
      sources.push({
        name,
        kind: 'text',
        mimeType: mimeType || 'text/plain',
        textContent: item.textContent.slice(0, MAX_TEXT_LENGTH),
      });
    } else if (kind === 'binary') {
      if (!ALLOWED_BINARY_MIMES.has(mimeType)) {
        return { ok: false, error: `نوع الملف (${name}) غير مدعوم. يُقبل PDF أو PNG أو JPEG أو WebP أو TXT/MD.` };
      }
      if (typeof item.base64Data !== 'string' || !item.base64Data.trim()) {
        return { ok: false, error: `محتوى الملف (${name}) غير صالح.` };
      }
      if (item.base64Data.length > MAX_BASE64_LENGTH) {
        return { ok: false, error: `حجم الملف (${name}) يتجاوز الحد المسموح (6 ميجابايت للملف).` };
      }
      sources.push({
        name,
        kind: 'binary',
        mimeType,
        base64Data: item.base64Data,
      });
    } else {
      return { ok: false, error: `تنسيق المصدر (${name}) غير معروف.` };
    }
  }

  return { ok: true, sources };
}

function buildSourceContentBlocks(sources: ValidSource[]): Array<Record<string, string>> {
  const blocks: Array<Record<string, string>> = [];
  for (const src of sources) {
    if (src.kind === 'text') {
      blocks.push({
        type: 'text',
        text: `=== المصدر: ${src.name} ===\n${src.textContent}\n=== نهاية المصدر: ${src.name} ===`,
      });
    } else if (src.mimeType === 'application/pdf') {
      blocks.push({
        type: 'text',
        text: `=== المصدر (ملف PDF): ${src.name} ===`,
      });
      blocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: src.base64Data,
      });
    } else {
      blocks.push({
        type: 'text',
        text: `=== المصدر (صورة / شريحة): ${src.name} ===`,
      });
      blocks.push({
        type: 'image',
        mime_type: src.mimeType,
        data: src.base64Data,
      });
    }
  }
  return blocks;
}

function formatHistoryText(raw: unknown): string {
  if (!Array.isArray(raw) || raw.length === 0) return '';
  const trimmed = (raw as IncomingMessage[]).slice(-MAX_HISTORY_ITEMS);
  const lines: string[] = [];
  for (const m of trimmed) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.text !== 'string') continue;
    const label = m.role === 'user' ? 'الطالب' : 'المرشد';
    lines.push(`${label}: ${m.text.slice(0, 3000)}`);
  }
  return lines.length > 0 ? `=== سجل المحادثة السابق ===\n${lines.join('\n\n')}\n=== نهاية السجل ===` : '';
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('api key')) {
    return {
      status: 401,
      message: 'تعذّر التحقق من مفتاح Gemini API. يرجى التحقق منه في لوحة Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'تم تجاوز حصة الطلبات مؤقتاً. يرجى المحاولة بعد قليل.',
    };
  }
  return {
    status: 500,
    message: 'حدث خطأ أثناء التواصل مع خدمة الذكاء الاصطناعي. يرجى المحاولة مجدداً.',
  };
}

function getTutorInstruction(mode: string): string {
  const groundingRule =
    'اعتمد فقط وحصرياً على المصادر المرفوعة أدناه. عند الاستشهاد بمعلومة اذكر اسم الملف بين قوسين مربعين مثل [اسم الملف]. إذا لم تكن المعلومة موجودة في المصادر المرفوعة فاذكر ذلك بوضوح ولا تخترع معلومات من خارج الملفات. أجب دائماً بنفس اللغة التي كتب بها الطالب (العربية أو الإنجليزية).';

  if (mode === 'direct') {
    return [
      'أنت مساعد مذاكرة طبي دقيق وموثق، مستوحى من أسلوب NotebookLM للتحضير للامتحان الوطني السوري للطب.',
      groundingRule,
      'قدّم إجابة سريرية منظمة ومباشرة ومختصرة باستخدام نقاط واضحة، مع توثيق كل نقطة باسم المصدر.',
      'اختم بسطر واحد يقترح خطوة مراجعة أو سؤال متابعة مفيد.',
    ].join('\n');
  }

  if (mode === 'drill') {
    return [
      'أنت مدرب اختبارات سريرية مستوحى من أسلوب NotebookLM للامتحان الوطني السوري للطب.',
      groundingRule,
      'اطرح على الطالب سؤالاً سريرياً واحداً فقط أو قيّم إجابته الأخيرة بدقة، واشرح لماذا الإجابة صحيحة أو خاطئة اعتماداً على الملفات المرفوعة، ثم انتقل لسؤال تدريبي تالٍ عند طلبه.',
      'لا تسرق محاولة الطالب: عند طرح سؤال جديد انتظر إجابته قبل كشف الحل.',
    ].join('\n');
  }

  // Default: Socratic Guided Learning
  return [
    'أنت مرشد مذاكرة سقراطي ذكي مستوحى من NotebookLM يساعد طلاب الطب على الوصول إلى الإجابة بأنفسهم.',
    groundingRule,
    'القاعدة الذهبية: لا تعطِ الإجابة النهائية المباشرة فوراً إذا كان الطالب يسأل لفهم مفهوم أو حل سؤال! بدلاً من ذلك:',
    '1. لخّص النقطة المرتبطة في المصدر كتلميح مركز (مع ذكر [اسم الملف]).',
    '2. وجّه الطالب بخطوة تفكير سريرية واحدة أو سؤال إرشادي قصير يقوده للاستنتاج الصحيح.',
    '3. إذا أرسل الطالب محاولته، أثنِ على الصواب وصحّح الخطأ بلطف ثم أرشده للخطوة التالية أو ثبّت الإجابة الكاملة بعد أن يبذل محاولة أو يطلب "اكشف الإجابة".',
    'اجعل أسلوبك هادئاً، واضحاً، ومختصراً ومناسباً للمذاكرة الطويلة.',
  ].join('\n');
}

const app = express();
app.use(express.json({ limit: '25mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// NotebookLM-style Guided Q&A endpoint
app.post('/api/notebook/ask', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'مفتاح GEMINI_API_KEY غير مهيأ على الخادم. يرجى إعداده في لوحة Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      question?: unknown;
      mode?: unknown;
      sources?: unknown;
      history?: unknown;
    };

    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) {
      res.status(400).json({ error: 'يرجى كتابة سؤالك أولاً.' });
      return;
    }
    if (question.length > MAX_QUESTION_LENGTH) {
      res.status(400).json({ error: `السؤال طويل جداً (الحد الأقصى ${MAX_QUESTION_LENGTH} حرف).` });
      return;
    }

    const mode =
      body?.mode === 'direct' || body?.mode === 'drill' || body?.mode === 'socratic'
        ? body.mode
        : 'socratic';

    const validated = sanitizeSources(body?.sources);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const historyText = formatHistoryText(body?.history);
    const inputBlocks: Array<Record<string, string>> = [
      ...buildSourceContentBlocks(validated.sources),
    ];

    if (historyText) {
      inputBlocks.push({ type: 'text', text: historyText });
    }

    inputBlocks.push({
      type: 'text',
      text: `سؤال أو رسالة الطالب الحالية:\n${question}`,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputBlocks as never,
      system_instruction: getTutorInstruction(mode),
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'لم يُرجع النموذج نصاً للإجابة. حاول إعادة صياغة السؤال.' });
      return;
    }

    res.json({
      answer,
      mode,
      citedSources: validated.sources.map((s) => s.name),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// NotebookLM-style Studio artifact generator
app.post('/api/notebook/studio', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'مفتاح GEMINI_API_KEY غير مهيأ على الخادم. يرجى إعداده في لوحة Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      artifactType?: unknown;
      sources?: unknown;
      language?: unknown;
    };

    const artifactType =
      body?.artifactType === 'summary' ||
      body?.artifactType === 'quiz' ||
      body?.artifactType === 'flashcards' ||
      body?.artifactType === 'checklist'
        ? body.artifactType
        : '';

    if (!artifactType) {
      res.status(400).json({ error: 'نوع الأداة المطلوبة غير صالح.' });
      return;
    }

    const validated = sanitizeSources(body?.sources);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const langHint = body?.language === 'en' ? 'Respond in English.' : 'أجب باللغة العربية الطبية الواضحة.';
    const sourceBlocks = buildSourceContentBlocks(validated.sources);

    let promptText = '';
    let schema: Record<string, unknown> = {};

    if (artifactType === 'summary') {
      promptText = `أنشئ ملخصاً امتحانياً مركزاً وعالي المردود من المصادر المرفوعة فقط. قسّمه إلى نقاط رئيسية مع ذكر اسم الملف لكل فكرة. ${langHint}`;
      schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          overview: { type: 'string' },
          keyPoints: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                heading: { type: 'string' },
                detail: { type: 'string' },
                source: { type: 'string' },
              },
              required: ['heading', 'detail', 'source'],
            },
          },
          examTraps: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['title', 'overview', 'keyPoints', 'examTraps'],
      };
    } else if (artifactType === 'quiz') {
      promptText = `استخرج 5 أسئلة اختيار من متعدد (MCQ) بأسلوب سريري مستندة حصرياً إلى المصادر المرفوعة مع 4 خيارات وتفسير وتوثيق اسم الملف لكل سؤال. ${langHint}`;
      schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                stem: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                hint: { type: 'string' },
                explanation: { type: 'string' },
                source: { type: 'string' },
              },
              required: ['stem', 'options', 'correctIndex', 'hint', 'explanation', 'source'],
            },
          },
        },
        required: ['title', 'questions'],
      };
    } else if (artifactType === 'flashcards') {
      promptText = `أنشئ 6 بطاقات استذكار (Flashcards) مركزة من المصادر المرفوعة فقط، بحيث يكون الوجه الأمامي سؤالاً أو مصطلحاً أو علامة سريرية، والخلفي إجابة موجزة ودقيقة مع اسم المصدر. ${langHint}`;
      schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          cards: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                front: { type: 'string' },
                back: { type: 'string' },
                source: { type: 'string' },
              },
              required: ['front', 'back', 'source'],
            },
          },
        },
        required: ['title', 'cards'],
      };
    } else {
      promptText = `استخرج خطة مراجعة عملية (5 إلى 8 مهام دراسية مركزة) من المصادر المرفوعة فقط تساعد الطالب على تثبيت المادة. ${langHint}`;
      schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                task: { type: 'string' },
                focus: { type: 'string' },
                source: { type: 'string' },
              },
              required: ['task', 'focus', 'source'],
            },
          },
        },
        required: ['title', 'items'],
      };
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        ...sourceBlocks,
        { type: 'text', text: promptText },
      ] as never,
      system_instruction:
        'أنت محرك تلخيص وتدريب طبي موثق يعتمد حصرياً على المصادر المرفوعة دون أي معلومات خارجية. أعد النتيجة كـ JSON مطابق تماماً للمخطط المطلوب.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      } as never,
      store: false,
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'تعذّر توليد المخرج الدراسي. يرجى المحاولة مرة أخرى.' });
      return;
    }

    const data = JSON.parse(jsonText) as Record<string, unknown>;
    res.json({
      artifactType,
      data,
      sources: validated.sources.map((s) => s.name),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
