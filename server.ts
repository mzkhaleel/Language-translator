import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { countWords } from './src/types/translator.ts';
import type {
  DocumentBlock,
  DocumentTranslationResponse,
  LanguageCode,
  SourceLanguageCode,
  TranslationTone,
} from './src/types/translator.ts';
import { parseDocxBuffer, parsePlainText } from './server/documentParser.ts';
import {
  translatePdfWithGemini,
  translateStructuredBlocksWithGemini,
  translateTextWithGemini,
} from './server/gemini.ts';
import { generateDocxBuffer } from './server/docxGenerator.ts';

const VALID_TARGET_LANGS = new Set<LanguageCode>(['en', 'hi', 'ur', 'kn']);
const VALID_SOURCE_LANGS = new Set<SourceLanguageCode>(['auto', 'en', 'hi', 'ur', 'kn']);
const VALID_TONES = new Set<TranslationTone>(['standard', 'formal', 'casual']);

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt', '.md']);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_TEXT_CHARS = 50000;
const MAX_EXPORT_BLOCKS = 2000;

function isTargetLang(value: unknown): value is LanguageCode {
  return typeof value === 'string' && VALID_TARGET_LANGS.has(value as LanguageCode);
}

function isSourceLang(value: unknown): value is SourceLanguageCode {
  return typeof value === 'string' && VALID_SOURCE_LANGS.has(value as SourceLanguageCode);
}

function isTone(value: unknown): value is TranslationTone {
  return typeof value === 'string' && VALID_TONES.has(value as TranslationTone);
}

function sanitizeDownloadName(base: string): string {
  const cleaned = base
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned || 'translated-document';
}

function formatApiError(err: unknown): { status: number; message: string } {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return { status: 413, message: 'File exceeds the 10 MB upload limit.' };
    }
    return { status: 400, message: err.message };
  }

  const rawMessage = err instanceof Error ? err.message : 'Unexpected server error';
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : 500;

  if (status === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message:
        'Translation API access was denied. Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Translation quota limit reached. Please wait a moment and try again, or check your API key tier in Settings > Secrets.',
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Unsupported file format. Please upload a PDF, DOCX, TXT, or MD file.'));
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/translate', async (req, res) => {
    try {
      const { text, sourceLang = 'auto', targetLang, tone = 'standard', includeTransliteration = false } =
        req.body ?? {};

      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Please enter text to translate.' });
        return;
      }
      if (text.length > MAX_TEXT_CHARS) {
        res.status(400).json({
          error: `Text is too long. Maximum length for direct text translation is ${MAX_TEXT_CHARS.toLocaleString()} characters.`,
        });
        return;
      }
      if (!isSourceLang(sourceLang)) {
        res.status(400).json({ error: 'Invalid source language selection.' });
        return;
      }
      if (!isTargetLang(targetLang)) {
        res.status(400).json({ error: 'Invalid target language selection.' });
        return;
      }
      if (!isTone(tone)) {
        res.status(400).json({ error: 'Invalid tone selection.' });
        return;
      }

      const result = await translateTextWithGemini({
        text: text.trim(),
        sourceLang,
        targetLang,
        tone,
        includeTransliteration: Boolean(includeTransliteration),
      });

      res.json(result);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/translate-document', (req, res) => {
    upload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        const { status, message } = formatApiError(uploadErr);
        res.status(status).json({ error: message });
        return;
      }

      try {
        const file = req.file;
        if (!file || !file.buffer?.length) {
          res.status(400).json({ error: 'Please upload a non-empty document file.' });
          return;
        }

        const sourceLang = req.body?.sourceLang || 'auto';
        const targetLang = req.body?.targetLang;
        const tone = req.body?.tone || 'standard';

        if (!isSourceLang(sourceLang)) {
          res.status(400).json({ error: 'Invalid source language selection.' });
          return;
        }
        if (!isTargetLang(targetLang)) {
          res.status(400).json({ error: 'Invalid target language selection.' });
          return;
        }
        if (!isTone(tone)) {
          res.status(400).json({ error: 'Invalid tone selection.' });
          return;
        }

        const ext = path.extname(file.originalname || '').toLowerCase();
        const fallbackTitle = path.basename(file.originalname || 'Document', ext);

        let documentTitle = fallbackTitle;
        let translatedTitle = fallbackTitle;
        let detectedSourceLanguage: LanguageCode | 'other' =
          sourceLang === 'auto' ? 'other' : sourceLang;
        let detectedSourceLanguageName = 'Detected Language';
        let blocks: DocumentBlock[] = [];

        if (ext === '.pdf') {
          const base64Data = file.buffer.toString('base64');
          const pdfResult = await translatePdfWithGemini({
            base64Data,
            fileName: file.originalname,
            sourceLang,
            targetLang,
            tone,
          });
          documentTitle = pdfResult.documentTitle;
          translatedTitle = pdfResult.translatedTitle;
          detectedSourceLanguage = pdfResult.detectedLanguage;
          detectedSourceLanguageName = pdfResult.detectedLanguageName;
          blocks = pdfResult.blocks;
        } else {
          const parsed =
            ext === '.docx'
              ? await parseDocxBuffer(file.buffer, fallbackTitle)
              : parsePlainText(file.buffer.toString('utf-8'), fallbackTitle);

          if (parsed.blocks.length === 0) {
            res.status(400).json({
              error: 'No readable text content was found in this document.',
            });
            return;
          }

          documentTitle = parsed.title;
          const translated = await translateStructuredBlocksWithGemini({
            title: parsed.title,
            blocks: parsed.blocks,
            sourceLang,
            targetLang,
            tone,
          });
          translatedTitle = translated.translatedTitle;
          detectedSourceLanguage = translated.detectedLanguage;
          detectedSourceLanguageName = translated.detectedLanguageName;
          blocks = translated.blocks;
        }

        if (blocks.length === 0) {
          res.status(422).json({
            error: 'Could not extract translatable text blocks from this document.',
          });
          return;
        }

        const sourceWordCount = blocks.reduce((acc, b) => acc + countWords(b.originalText), 0);
        const translatedWordCount = blocks.reduce((acc, b) => acc + countWords(b.translatedText), 0);

        const responsePayload: DocumentTranslationResponse = {
          fileName: file.originalname,
          documentTitle,
          translatedTitle,
          detectedSourceLanguage,
          detectedSourceLanguageName,
          targetLang,
          tone,
          blocks,
          stats: {
            blockCount: blocks.length,
            sourceWordCount,
            translatedWordCount,
          },
        };

        res.json(responsePayload);
      } catch (err) {
        const { status, message } = formatApiError(err);
        res.status(status).json({ error: message });
      }
    });
  });

  app.post('/api/export/docx', async (req, res) => {
    try {
      const {
        title,
        originalTitle,
        sourceLanguageName,
        sourceLang,
        targetLang,
        bilingual = false,
        blocks,
      } = req.body ?? {};

      if (!isTargetLang(targetLang)) {
        res.status(400).json({ error: 'Invalid target language for export.' });
        return;
      }
      if (!Array.isArray(blocks) || blocks.length === 0 || blocks.length > MAX_EXPORT_BLOCKS) {
        res.status(400).json({ error: 'Document has no valid blocks to export.' });
        return;
      }

      const validatedBlocks: DocumentBlock[] = blocks
        .filter(
          (b): b is DocumentBlock =>
            typeof b === 'object' &&
            b !== null &&
            typeof b.translatedText === 'string' &&
            typeof b.originalText === 'string'
        )
        .map((b, idx) => ({
          id: typeof b.id === 'string' ? b.id : `blk-${idx + 1}`,
          type: b.type === 'heading' || b.type === 'bullet' ? b.type : 'paragraph',
          level: b.level === 1 || b.level === 2 || b.level === 3 ? b.level : undefined,
          originalText: b.originalText,
          translatedText: b.translatedText,
        }));

      if (validatedBlocks.length === 0) {
        res.status(400).json({ error: 'Document has no valid blocks to export.' });
        return;
      }

      const buffer = await generateDocxBuffer({
        title: typeof title === 'string' && title.trim() ? title.trim() : 'Translated Document',
        originalTitle: typeof originalTitle === 'string' ? originalTitle : undefined,
        sourceLanguageName:
          typeof sourceLanguageName === 'string' ? sourceLanguageName : undefined,
        sourceLang: isTargetLang(sourceLang) ? sourceLang : 'other',
        targetLang,
        bilingual: Boolean(bilingual),
        blocks: validatedBlocks,
      });

      const downloadBase = sanitizeDownloadName(
        typeof originalTitle === 'string' && originalTitle.trim()
          ? originalTitle
          : typeof title === 'string'
            ? title
            : 'translated-document'
      );
      const filename = `${downloadBase}-${targetLang}.docx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`BhashaDesk server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
