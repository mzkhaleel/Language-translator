import { GoogleGenAI } from '@google/genai';
import type {
  DocumentBlock,
  LanguageCode,
  SourceLanguageCode,
  TextTranslationResponse,
  TranslationTone,
} from '../src/types/translator.ts';
import type { ParsedBlock } from './documentParser.ts';

const MODEL_ID = 'gemini-helium';

const LANGUAGE_INSTRUCTIONS: Record<LanguageCode, string> = {
  en: 'English (standard Latin script)',
  hi: 'Hindi (pure Devanagari script — हिन्दी, never Romanized Hinglish)',
  ur: 'Urdu (authentic Perso-Arabic / Nastaliq Urdu script — اردو, never Devanagari or Roman Urdu)',
  kn: 'Kannada (authentic Kannada script — ಕನ್ನಡ, never Romanized Kannada)',
};

const TONE_INSTRUCTIONS: Record<TranslationTone, string> = {
  standard: 'Natural, clear, accurate, and idiomatic tone appropriate for everyday professional writing.',
  formal: 'Polite, dignified, and formal register suitable for official notices, legal/business correspondence, and formal publications.',
  casual: 'Warm, approachable, conversational register while keeping complete accuracy.',
};

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const status =
        typeof error === 'object' && error !== null && 'status' in error
          ? Number((error as { status?: unknown }).status)
          : 0;
      const isRetryable = status === 429 || (status >= 500 && status < 600);
      if (!isRetryable || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

function normalizeDetectedCode(raw: string | undefined): LanguageCode | 'other' {
  const value = (raw || '').toLowerCase().trim();
  if (value === 'en' || value === 'hi' || value === 'ur' || value === 'kn') {
    return value;
  }
  return 'other';
}

export async function translateTextWithGemini(params: {
  text: string;
  sourceLang: SourceLanguageCode;
  targetLang: LanguageCode;
  tone: TranslationTone;
  includeTransliteration?: boolean;
}): Promise<TextTranslationResponse> {
  const ai = getClient();
  const sourceLabel =
    params.sourceLang === 'auto'
      ? 'Automatically detect the source language'
      : LANGUAGE_INSTRUCTIONS[params.sourceLang];
  const targetLabel = LANGUAGE_INSTRUCTIONS[params.targetLang];

  const transliterationRule =
    params.includeTransliteration && params.targetLang !== 'en'
      ? 'Also provide a clean Latin phonetic pronunciation guide in the `transliteration` field matching the translated text.'
      : 'Leave `transliteration` as an empty string.';

  const systemInstruction = [
    'You are an expert literary and technical translator specializing in English, Hindi, Urdu, and Kannada.',
    `Source language: ${sourceLabel}.`,
    `Target language: ${targetLabel}.`,
    `Style & tone: ${TONE_INSTRUCTIONS[params.tone]}`,
    'Preserve paragraph breaks, line breaks, lists, numbers, dates, and proper nouns faithfully.',
    'Do not add commentary, notes, or explanations outside the translation itself.',
    transliterationRule,
  ].join('\n');

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: MODEL_ID,
      input: `Translate the following text into ${targetLabel}:\n\n${params.text}`,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            translatedText: {
              type: 'string',
              description: 'The complete translated text in the requested target script.',
            },
            detectedLanguage: {
              type: 'string',
              description:
                'ISO 639-1 code of the detected source language: "en", "hi", "ur", "kn", or "other".',
            },
            detectedLanguageName: {
              type: 'string',
              description: 'Human-readable name of the detected source language (e.g., "English", "Hindi", "Urdu", "Kannada").',
            },
            transliteration: {
              type: 'string',
              description: 'Latin phonetic reading guide of the translated text when requested, otherwise empty string.',
            },
          },
          required: ['translatedText', 'detectedLanguage', 'detectedLanguageName'],
        },
      },
    })
  );

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('Translation service returned an empty response.');
  }

  const parsed = JSON.parse(rawJson) as {
    translatedText?: string;
    detectedLanguage?: string;
    detectedLanguageName?: string;
    transliteration?: string;
  };

  return {
    translatedText: parsed.translatedText || '',
    detectedLanguage: normalizeDetectedCode(parsed.detectedLanguage),
    detectedLanguageName: parsed.detectedLanguageName || 'Detected Language',
    transliteration: parsed.transliteration?.trim() || undefined,
  };
}

export async function translateStructuredBlocksWithGemini(params: {
  title: string;
  blocks: ParsedBlock[];
  sourceLang: SourceLanguageCode;
  targetLang: LanguageCode;
  tone: TranslationTone;
}): Promise<{
  translatedTitle: string;
  detectedLanguage: LanguageCode | 'other';
  detectedLanguageName: string;
  blocks: DocumentBlock[];
}> {
  const ai = getClient();
  const sourceLabel =
    params.sourceLang === 'auto'
      ? 'Automatically detect the source language'
      : LANGUAGE_INSTRUCTIONS[params.sourceLang];
  const targetLabel = LANGUAGE_INSTRUCTIONS[params.targetLang];

  // Chunk blocks to keep each interaction fast, accurate, and lossless
  const MAX_CHUNK_CHARS = 5500;
  const MAX_CHUNK_ITEMS = 25;
  const chunks: Array<Array<{ index: number; block: ParsedBlock }>> = [];
  let currentChunk: Array<{ index: number; block: ParsedBlock }> = [];
  let currentChars = 0;

  params.blocks.forEach((block, index) => {
    const len = block.text.length;
    if (
      currentChunk.length > 0 &&
      (currentChars + len > MAX_CHUNK_CHARS || currentChunk.length >= MAX_CHUNK_ITEMS)
    ) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentChars = 0;
    }
    currentChunk.push({ index, block });
    currentChars += len;
  });
  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  const translatedMap = new Map<number, string>();
  let translatedTitle = params.title;
  let detectedLanguage: LanguageCode | 'other' =
    params.sourceLang === 'auto' ? 'other' : params.sourceLang;
  let detectedLanguageName =
    params.sourceLang === 'auto' ? 'Detected Language' : LANGUAGE_INSTRUCTIONS[params.sourceLang].split(' ')[0];

  const systemInstruction = [
    'You are an expert document translator specializing in English, Hindi, Urdu, and Kannada.',
    `Source language: ${sourceLabel}.`,
    `Target language: ${targetLabel}.`,
    `Style & tone: ${TONE_INSTRUCTIONS[params.tone]}`,
    'Translate every item in the provided `items` array faithfully into the target script.',
    'Keep the exact same `index` for every translated item and do not skip or merge items.',
    'Do not include markdown wrappers or commentary.',
  ].join('\n');

  for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
    const chunk = chunks[chunkIdx];
    const payload = {
      ...(chunkIdx === 0 ? { documentTitle: params.title } : {}),
      items: chunk.map(({ index, block }) => ({
        index,
        type: block.type,
        text: block.text,
      })),
    };

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        input: `Translate this document segment JSON into ${targetLabel}:\n\n${JSON.stringify(payload)}`,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              translatedTitle: {
                type: 'string',
                description: 'Translated document title (required for first chunk, optional otherwise).',
              },
              detectedLanguage: {
                type: 'string',
                description: 'Detected source language ISO code: "en", "hi", "ur", "kn", or "other".',
              },
              detectedLanguageName: {
                type: 'string',
                description: 'Human-readable source language name.',
              },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    index: { type: 'integer' },
                    translatedText: { type: 'string' },
                  },
                  required: ['index', 'translatedText'],
                },
              },
            },
            required: ['items'],
          },
        },
      })
    );

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      throw new Error('Document translation returned an empty response.');
    }

    const parsed = JSON.parse(rawJson) as {
      translatedTitle?: string;
      detectedLanguage?: string;
      detectedLanguageName?: string;
      items?: Array<{ index: number; translatedText: string }>;
    };

    if (chunkIdx === 0) {
      if (parsed.translatedTitle?.trim()) {
        translatedTitle = parsed.translatedTitle.trim();
      }
      if (parsed.detectedLanguage) {
        detectedLanguage = normalizeDetectedCode(parsed.detectedLanguage);
      }
      if (parsed.detectedLanguageName) {
        detectedLanguageName = parsed.detectedLanguageName;
      }
    }

    for (const item of parsed.items || []) {
      translatedMap.set(item.index, item.translatedText);
    }
  }

  const finalBlocks: DocumentBlock[] = params.blocks.map((block, index) => ({
    id: `blk-${index + 1}`,
    type: block.type,
    level: block.level,
    originalText: block.text,
    translatedText: translatedMap.get(index) ?? block.text,
  }));

  return {
    translatedTitle,
    detectedLanguage,
    detectedLanguageName,
    blocks: finalBlocks,
  };
}

export async function translatePdfWithGemini(params: {
  base64Data: string;
  fileName: string;
  sourceLang: SourceLanguageCode;
  targetLang: LanguageCode;
  tone: TranslationTone;
}): Promise<{
  documentTitle: string;
  translatedTitle: string;
  detectedLanguage: LanguageCode | 'other';
  detectedLanguageName: string;
  blocks: DocumentBlock[];
}> {
  const ai = getClient();
  const sourceLabel =
    params.sourceLang === 'auto'
      ? 'Automatically detect the source language'
      : LANGUAGE_INSTRUCTIONS[params.sourceLang];
  const targetLabel = LANGUAGE_INSTRUCTIONS[params.targetLang];

  const systemInstruction = [
    'You are an expert document extraction and translation specialist for English, Hindi, Urdu, and Kannada.',
    `Source language: ${sourceLabel}.`,
    `Target language: ${targetLabel}.`,
    `Style & tone: ${TONE_INSTRUCTIONS[params.tone]}`,
    'Carefully read the entire attached PDF document in natural reading order.',
    'Extract every section heading, paragraph, and bullet point into the `blocks` array without omitting content.',
    'For each block, provide both the exact `originalText` and the faithful `translatedText` in the required target script.',
    'Preserve tables as clear structured lines or paragraphs if present. Do not invent text that is not in the document.',
  ].join('\n');

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: MODEL_ID,
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: params.base64Data,
        },
        {
          type: 'text',
          text: `Extract all content from this PDF (${params.fileName}) in order and translate every block accurately into ${targetLabel}.`,
        },
      ],
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            documentTitle: {
              type: 'string',
              description: 'Original title of the document.',
            },
            translatedTitle: {
              type: 'string',
              description: 'Document title translated into the target language.',
            },
            detectedLanguage: {
              type: 'string',
              description: 'ISO 639-1 code of the detected source language: "en", "hi", "ur", "kn", or "other".',
            },
            detectedLanguageName: {
              type: 'string',
              description: 'Human-readable source language name.',
            },
            blocks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: {
                    type: 'string',
                    description: 'One of "heading", "paragraph", or "bullet".',
                  },
                  level: {
                    type: 'integer',
                    description: 'Heading level 1, 2, or 3 when type is "heading".',
                  },
                  originalText: { type: 'string' },
                  translatedText: { type: 'string' },
                },
                required: ['type', 'originalText', 'translatedText'],
              },
            },
          },
          required: ['documentTitle', 'translatedTitle', 'detectedLanguage', 'detectedLanguageName', 'blocks'],
        },
      },
    })
  );

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('PDF translation returned an empty response.');
  }

  const parsed = JSON.parse(rawJson) as {
    documentTitle?: string;
    translatedTitle?: string;
    detectedLanguage?: string;
    detectedLanguageName?: string;
    blocks?: Array<{
      type?: string;
      level?: number;
      originalText?: string;
      translatedText?: string;
    }>;
  };

  const fallbackTitle = params.fileName.replace(/\.[^.]+$/, '');
  const blocks: DocumentBlock[] = (parsed.blocks || [])
    .filter((b) => (b.originalText || b.translatedText || '').trim().length > 0)
    .map((b, idx) => {
      const normalizedType: 'heading' | 'paragraph' | 'bullet' =
        b.type === 'heading' || b.type === 'bullet' ? b.type : 'paragraph';
      const normalizedLevel: 1 | 2 | 3 | undefined =
        normalizedType === 'heading'
          ? b.level === 1 || b.level === 2 || b.level === 3
            ? b.level
            : 2
          : undefined;
      return {
        id: `pdf-blk-${idx + 1}`,
        type: normalizedType,
        level: normalizedLevel,
        originalText: (b.originalText || '').trim(),
        translatedText: (b.translatedText || '').trim(),
      };
    });

  return {
    documentTitle: parsed.documentTitle?.trim() || fallbackTitle,
    translatedTitle: parsed.translatedTitle?.trim() || fallbackTitle,
    detectedLanguage: normalizeDetectedCode(parsed.detectedLanguage),
    detectedLanguageName: parsed.detectedLanguageName || 'Detected Language',
    blocks,
  };
}
