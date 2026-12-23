export type LanguageCode = 'en' | 'hi' | 'ur' | 'kn';
export type SourceLanguageCode = 'auto' | LanguageCode;
export type TranslationTone = 'standard' | 'formal' | 'casual';

export interface LanguageMeta {
  code: LanguageCode;
  name: string;
  nativeName: string;
  script: string;
  dir: 'ltr' | 'rtl';
  fontClass: string;
  fontFamily: string;
  docxFont: string;
  sampleLabel: string;
  sampleText: string;
}

export const LANGUAGES: Record<LanguageCode, LanguageMeta> = {
  en: {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    script: 'Latin',
    dir: 'ltr',
    fontClass: 'font-latin',
    fontFamily: '"DM Sans", system-ui, sans-serif',
    docxFont: 'Calibri',
    sampleLabel: 'English Memo',
    sampleText:
      'Dear Team,\n\nPlease review the quarterly community outreach plan before Friday afternoon. We have finalized the venue schedule, translated the public notices into local languages, and prepared printed handouts for all participants.\n\nWarm regards,\nOperations Desk',
  },
  hi: {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    script: 'Devanagari',
    dir: 'ltr',
    fontClass: 'font-hindi',
    fontFamily: '"Noto Sans Devanagari", sans-serif',
    docxFont: 'Nirmala UI',
    sampleLabel: 'हिन्दी सूचना',
    sampleText:
      'प्रिय नागरिकों,\n\nनगर पुस्तकालय में इस शनिवार सुबह दस बजे से निःशुल्क डिजिटल साक्षरता कार्यशाला आयोजित की जा रही है। इच्छुक प्रतिभागी अपने पहचान पत्र के साथ मुख्य सभागार में पंजीकरण करवा सकते हैं।\n\nधन्यवाद।',
  },
  ur: {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    script: 'Nastaliq',
    dir: 'rtl',
    fontClass: 'font-urdu',
    fontFamily: '"Noto Nastaliq Urdu", "Noto Sans Arabic", serif',
    docxFont: 'Noto Nastaliq Urdu',
    sampleLabel: 'اردو اعلان',
    sampleText:
      'معزز مہمانانِ گرامی،\n\nآپ کو اطلاع دی جاتی ہے کہ سالانہ ادبی و ثقافتی تقریب اس اتوار شام پانچ بجے مرکزی ہال میں منعقد ہوگی۔ تمام شرکاء سے گزارش ہے کہ وقتِ مقررہ پر تشریف لائیں۔\n\nشکریہ۔',
  },
  kn: {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    script: 'Kannada',
    dir: 'ltr',
    fontClass: 'font-kannada',
    fontFamily: '"Noto Sans Kannada", sans-serif',
    docxFont: 'Nirmala UI',
    sampleLabel: 'ಕನ್ನಡ ಪ್ರಕಟಣೆ',
    sampleText:
      'ಆತ್ಮೀಯ ನಾಗರಿಕರೇ,\n\nನಗರದ ಸಾರ್ವಜನಿಕ ಉದ್ಯಾನದಲ್ಲಿ ಈ ಭಾನುವಾರ ಬೆಳಿಗ್ಗೆ ಎಂಟು ಗಂಟೆಗೆ ಪರಿಸರ ಜಾಗೃತಿ ಹಾಗೂ ಸಸಿ ನೆಡುವ ಕಾರ್ಯಕ್ರಮವನ್ನು ಹಮ್ಮಿಕೊಳ್ಳಲಾಗಿದೆ. ಎಲ್ಲಾ ನಿವಾಸಿಗಳು ಕುಟುಂಬ ಸಮೇತ ಭಾಗವಹಿಸಿ ಸಹಕರಿಸಬೇಕಾಗಿ ವಿನಂತಿ.\n\nಧನ್ಯವಾದಗಳು.',
  },
};

export const LANGUAGE_LIST: LanguageMeta[] = [
  LANGUAGES.en,
  LANGUAGES.hi,
  LANGUAGES.ur,
  LANGUAGES.kn,
];

export const TONE_OPTIONS: Array<{ value: TranslationTone; label: string }> = [
  { value: 'standard', label: 'Standard' },
  { value: 'formal', label: 'Formal' },
  { value: 'casual', label: 'Casual' },
];

export interface DocumentBlock {
  id: string;
  type: 'heading' | 'paragraph' | 'bullet';
  level?: 1 | 2 | 3;
  originalText: string;
  translatedText: string;
}

export interface TextTranslationResponse {
  translatedText: string;
  detectedLanguage: LanguageCode | 'other';
  detectedLanguageName: string;
  transliteration?: string;
}

export interface DocumentTranslationResponse {
  fileName: string;
  documentTitle: string;
  translatedTitle: string;
  detectedSourceLanguage: LanguageCode | 'other';
  detectedSourceLanguageName: string;
  targetLang: LanguageCode;
  tone: TranslationTone;
  blocks: DocumentBlock[];
  stats: {
    blockCount: number;
    sourceWordCount: number;
    translatedWordCount: number;
  };
}

export interface HistoryEntry {
  id: string;
  kind: 'text' | 'document';
  timestamp: number;
  sourceLang: SourceLanguageCode;
  detectedLangName?: string;
  targetLang: LanguageCode;
  tone: TranslationTone;
  sourcePreview: string;
  translatedPreview: string;
  fullSource?: string;
  fullTranslated?: string;
  transliteration?: string;
  documentResult?: DocumentTranslationResponse;
}

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}
