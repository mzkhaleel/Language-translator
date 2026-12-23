import type {
  DocumentBlock,
  DocumentTranslationResponse,
  LanguageCode,
  SourceLanguageCode,
  TextTranslationResponse,
  TranslationTone,
} from '../types/translator';

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // Fallback to HTTP status text
  }
  return `Request failed with status ${response.status}`;
}

export async function translateTextApi(params: {
  text: string;
  sourceLang: SourceLanguageCode;
  targetLang: LanguageCode;
  tone: TranslationTone;
  includeTransliteration?: boolean;
}): Promise<TextTranslationResponse> {
  const response = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return (await response.json()) as TextTranslationResponse;
}

export async function translateDocumentApi(params: {
  file: File;
  sourceLang: SourceLanguageCode;
  targetLang: LanguageCode;
  tone: TranslationTone;
}): Promise<DocumentTranslationResponse> {
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('sourceLang', params.sourceLang);
  formData.append('targetLang', params.targetLang);
  formData.append('tone', params.tone);

  const response = await fetch('/api/translate-document', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return (await response.json()) as DocumentTranslationResponse;
}

export async function downloadDocxApi(payload: {
  title: string;
  originalTitle?: string;
  sourceLanguageName?: string;
  sourceLang?: LanguageCode | 'other';
  targetLang: LanguageCode;
  bilingual?: boolean;
  blocks: DocumentBlock[];
}): Promise<Blob> {
  const response = await fetch('/api/export/docx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.blob();
}
