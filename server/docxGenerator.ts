import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  TextRun,
} from 'docx';
import { LANGUAGES } from '../src/types/translator.ts';
import type { DocumentBlock, LanguageCode } from '../src/types/translator.ts';

export interface DocxExportPayload {
  title: string;
  originalTitle?: string;
  sourceLanguageName?: string;
  sourceLang?: LanguageCode | 'other';
  targetLang: LanguageCode;
  bilingual?: boolean;
  blocks: DocumentBlock[];
}

function getHeadingLevel(level?: 1 | 2 | 3) {
  if (level === 1) return HeadingLevel.HEADING_1;
  if (level === 3) return HeadingLevel.HEADING_3;
  return HeadingLevel.HEADING_2;
}

function makeTextRuns(
  text: string,
  options: {
    font: string;
    size: number;
    bold?: boolean;
    italics?: boolean;
    color?: string;
    rtl?: boolean;
  }
): TextRun[] {
  const lines = text.split('\n');
  const runs: TextRun[] = [];
  lines.forEach((line, index) => {
    runs.push(
      new TextRun({
        text: line,
        font: options.font,
        size: options.size,
        bold: options.bold,
        italics: options.italics,
        color: options.color,
        rightToLeft: options.rtl,
        break: index > 0 ? 1 : undefined,
      })
    );
  });
  return runs;
}

export async function generateDocxBuffer(payload: DocxExportPayload): Promise<Buffer> {
  const targetMeta = LANGUAGES[payload.targetLang];
  const isTargetRtl = targetMeta.dir === 'rtl';
  const sourceMeta =
    payload.sourceLang && payload.sourceLang !== 'other'
      ? LANGUAGES[payload.sourceLang]
      : undefined;
  const isSourceRtl = sourceMeta?.dir === 'rtl';

  const children: Paragraph[] = [];

  // Document Title
  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      bidirectional: isTargetRtl,
      alignment: isTargetRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: 140 },
      children: makeTextRuns(payload.title || 'Translated Document', {
        font: targetMeta.docxFont,
        size: 36,
        bold: true,
        color: '0F172A',
        rtl: isTargetRtl,
      }),
    })
  );

  // Subtle metadata subtitle line
  const subtitleParts = [
    payload.sourceLanguageName ? `${payload.sourceLanguageName} → ${targetMeta.name}` : targetMeta.name,
    payload.bilingual ? 'Bilingual Edition' : 'Translated Edition',
    new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
  ];

  children.push(
    new Paragraph({
      alignment: isTargetRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: 280 },
      border: {
        bottom: {
          color: 'CBD5E1',
          space: 10,
          style: BorderStyle.SINGLE,
          size: 6,
        },
      },
      children: [
        new TextRun({
          text: subtitleParts.join('  ·  '),
          font: 'Calibri',
          size: 19,
          color: '64748B',
        }),
      ],
    })
  );

  for (const block of payload.blocks) {
    const translated = (block.translatedText || '').trim();
    const original = (block.originalText || '').trim();
    if (!translated && !original) continue;

    if (payload.bilingual && original) {
      children.push(
        new Paragraph({
          bidirectional: isSourceRtl,
          alignment: isSourceRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { before: 140, after: 60 },
          children: makeTextRuns(original, {
            font: sourceMeta?.docxFont || 'Calibri',
            size: 20,
            italics: true,
            color: '64748B',
            rtl: isSourceRtl,
          }),
        })
      );
    }

    if (block.type === 'heading') {
      const size = block.level === 1 ? 30 : block.level === 3 ? 24 : 26;
      children.push(
        new Paragraph({
          heading: getHeadingLevel(block.level),
          bidirectional: isTargetRtl,
          alignment: isTargetRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { before: payload.bilingual ? 40 : 260, after: 110 },
          children: makeTextRuns(translated, {
            font: targetMeta.docxFont,
            size,
            bold: true,
            color: '0F172A',
            rtl: isTargetRtl,
          }),
        })
      );
    } else if (block.type === 'bullet') {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          bidirectional: isTargetRtl,
          alignment: isTargetRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { before: 40, after: 100, line: isTargetRtl ? 360 : 276 },
          children: makeTextRuns(translated, {
            font: targetMeta.docxFont,
            size: isTargetRtl ? 24 : 22,
            color: '1E293B',
            rtl: isTargetRtl,
          }),
        })
      );
    } else {
      children.push(
        new Paragraph({
          bidirectional: isTargetRtl,
          alignment: isTargetRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { before: 40, after: 160, line: isTargetRtl ? 380 : 288 },
          children: makeTextRuns(translated, {
            font: targetMeta.docxFont,
            size: isTargetRtl ? 24 : 22,
            color: '1E293B',
            rtl: isTargetRtl,
          }),
        })
      );
    }
  }

  const doc = new Document({
    creator: 'BhashaDesk',
    title: payload.title || 'Translated Document',
    description: `Translated into ${targetMeta.name}`,
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440,
              right: 1440,
              bottom: 1440,
              left: 1440,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Page ',
                    font: 'Calibri',
                    size: 18,
                    color: '94A3B8',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: 'Calibri',
                    size: 18,
                    color: '94A3B8',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
