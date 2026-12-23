import { jsPDF } from 'jspdf';
import { domToPng } from 'modern-screenshot';
import { LANGUAGES } from '../types/translator';
import type { DocumentBlock, LanguageCode } from '../types/translator';
import { downloadDocxApi } from './api';

export interface ExportDocumentInput {
  title: string;
  originalTitle?: string;
  sourceLanguageName?: string;
  sourceLang?: LanguageCode | 'other';
  targetLang: LanguageCode;
  bilingual?: boolean;
  blocks: DocumentBlock[];
}

function sanitizeFileSlug(raw: string): string {
  const cleaned = raw
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return cleaned || 'translated-document';
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildTextExportPayload(params: {
  sourceText: string;
  translatedText: string;
  sourceLang?: LanguageCode | 'other';
  sourceLanguageName?: string;
  targetLang: LanguageCode;
  bilingual?: boolean;
}): ExportDocumentInput {
  const sourceParas = params.sourceText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const targetParas = params.translatedText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const count = Math.max(sourceParas.length, targetParas.length, 1);
  const blocks: DocumentBlock[] = [];
  for (let i = 0; i < count; i++) {
    blocks.push({
      id: `txt-${i + 1}`,
      type: 'paragraph',
      originalText: sourceParas[i] || '',
      translatedText: targetParas[i] || '',
    });
  }

  return {
    title: `Translation (${LANGUAGES[params.targetLang].name})`,
    originalTitle: 'translation',
    sourceLang: params.sourceLang,
    sourceLanguageName: params.sourceLanguageName,
    targetLang: params.targetLang,
    bilingual: params.bilingual,
    blocks,
  };
}

export async function exportDocumentToDocx(input: ExportDocumentInput): Promise<void> {
  const blob = await downloadDocxApi(input);
  const slug = sanitizeFileSlug(input.originalTitle || input.title);
  triggerBlobDownload(blob, `${slug}-${input.targetLang}.docx`);
}

function createStyledBlockElement(
  block: DocumentBlock,
  input: ExportDocumentInput
): HTMLDivElement {
  const targetMeta = LANGUAGES[input.targetLang];
  const isTargetRtl = targetMeta.dir === 'rtl';
  const sourceMeta =
    input.sourceLang && input.sourceLang !== 'other' ? LANGUAGES[input.sourceLang] : undefined;
  const isSourceRtl = sourceMeta?.dir === 'rtl';

  const wrapper = document.createElement('div');
  wrapper.style.marginBottom = block.type === 'heading' ? '12px' : '14px';
  wrapper.style.width = '100%';
  wrapper.style.boxSizing = 'border-box';

  if (input.bilingual && block.originalText.trim()) {
    const origEl = document.createElement('div');
    origEl.dir = isSourceRtl ? 'rtl' : 'ltr';
    origEl.style.fontFamily = sourceMeta?.fontFamily || '"DM Sans", sans-serif';
    origEl.style.fontSize = isSourceRtl ? '13px' : '12px';
    origEl.style.lineHeight = isSourceRtl ? '2.0' : '1.55';
    origEl.style.color = '#64748b';
    origEl.style.marginBottom = '4px';
    origEl.style.whiteSpace = 'pre-wrap';
    origEl.style.wordBreak = 'break-word';
    origEl.textContent = block.originalText;
    wrapper.appendChild(origEl);
  }

  const targetEl = document.createElement('div');
  targetEl.dir = isTargetRtl ? 'rtl' : 'ltr';
  targetEl.style.fontFamily = targetMeta.fontFamily;
  targetEl.style.color = block.type === 'heading' ? '#0f172a' : '#1e293b';
  targetEl.style.whiteSpace = 'pre-wrap';
  targetEl.style.wordBreak = 'break-word';

  if (block.type === 'heading') {
    const fontSize =
      block.level === 1 ? (isTargetRtl ? 22 : 21) : block.level === 3 ? (isTargetRtl ? 16 : 15) : isTargetRtl ? 19 : 17;
    targetEl.style.fontSize = `${fontSize}px`;
    targetEl.style.fontWeight = '700';
    targetEl.style.lineHeight = isTargetRtl ? '2.05' : '1.45';
    targetEl.style.marginTop = '8px';
    targetEl.textContent = block.translatedText;
  } else if (block.type === 'bullet') {
    targetEl.style.fontSize = isTargetRtl ? '15px' : '14px';
    targetEl.style.lineHeight = isTargetRtl ? '2.2' : '1.7';
    targetEl.style.display = 'flex';
    targetEl.style.gap = '10px';
    targetEl.style.alignItems = 'flex-start';

    const bulletMark = document.createElement('span');
    bulletMark.textContent = '•';
    bulletMark.style.color = '#475569';
    bulletMark.style.flexShrink = '0';

    const bulletText = document.createElement('span');
    bulletText.textContent = block.translatedText;
    bulletText.style.flex = '1';

    targetEl.appendChild(bulletMark);
    targetEl.appendChild(bulletText);
  } else {
    targetEl.style.fontSize = isTargetRtl ? '15px' : '14px';
    targetEl.style.lineHeight = isTargetRtl ? '2.25' : '1.72';
    targetEl.textContent = block.translatedText;
  }

  wrapper.appendChild(targetEl);
  return wrapper;
}

function splitLongBlocks(blocks: DocumentBlock[]): DocumentBlock[] {
  const result: DocumentBlock[] = [];
  for (const block of blocks) {
    if (block.type === 'paragraph' && block.translatedText.length > 1400) {
      const parts = block.translatedText.split(/\n+/).filter(Boolean);
      const origParts = block.originalText.split(/\n+/).filter(Boolean);
      if (parts.length > 1) {
        parts.forEach((part, idx) => {
          result.push({
            id: `${block.id}-${idx}`,
            type: 'paragraph',
            originalText: origParts[idx] || '',
            translatedText: part,
          });
        });
        continue;
      }
    }
    result.push(block);
  }
  return result;
}

export async function exportDocumentToPdf(input: ExportDocumentInput): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const PAGE_WIDTH = 794; // A4 @ 96 DPI
  const PAGE_HEIGHT = 1123;
  const PAD_X = 64;
  const PAD_TOP = 60;
  const PAD_BOTTOM = 68;
  const CONTENT_WIDTH = PAGE_WIDTH - PAD_X * 2;
  const MAX_CONTENT_HEIGHT = PAGE_HEIGHT - PAD_TOP - PAD_BOTTOM - 28;

  const targetMeta = LANGUAGES[input.targetLang];
  const isTargetRtl = targetMeta.dir === 'rtl';

  const stage = document.createElement('div');
  stage.style.position = 'fixed';
  stage.style.left = '-12000px';
  stage.style.top = '0';
  stage.style.width = `${PAGE_WIDTH}px`;
  stage.style.background = '#ffffff';
  stage.style.zIndex = '-1';
  document.body.appendChild(stage);

  try {
    // 1. Build title header node for Page 1
    const headerEl = document.createElement('div');
    headerEl.style.width = `${CONTENT_WIDTH}px`;
    headerEl.style.paddingBottom = '18px';
    headerEl.style.marginBottom = '22px';
    headerEl.style.borderBottom = '1px solid #cbd5e1';
    headerEl.style.boxSizing = 'border-box';

    const titleEl = document.createElement('div');
    titleEl.dir = isTargetRtl ? 'rtl' : 'ltr';
    titleEl.style.fontFamily = targetMeta.fontFamily;
    titleEl.style.fontSize = isTargetRtl ? '24px' : '23px';
    titleEl.style.fontWeight = '700';
    titleEl.style.lineHeight = isTargetRtl ? '2.0' : '1.35';
    titleEl.style.color = '#0f172a';
    titleEl.style.marginBottom = '8px';
    titleEl.textContent = input.title || 'Translated Document';

    const metaEl = document.createElement('div');
    metaEl.style.fontFamily = '"DM Sans", sans-serif';
    metaEl.style.fontSize = '11px';
    metaEl.style.color = '#64748b';
    metaEl.style.textAlign = isTargetRtl ? 'right' : 'left';
    const metaParts = [
      input.sourceLanguageName ? `${input.sourceLanguageName} → ${targetMeta.name}` : targetMeta.name,
      input.bilingual ? 'Bilingual Edition' : 'Translated Edition',
      new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
    ];
    metaEl.textContent = metaParts.join('  ·  ');

    headerEl.appendChild(titleEl);
    headerEl.appendChild(metaEl);

    // 2. Measure header + all blocks in a scratch column of exact content width
    const measureHost = document.createElement('div');
    measureHost.style.width = `${CONTENT_WIDTH}px`;
    measureHost.style.boxSizing = 'border-box';
    stage.appendChild(measureHost);

    measureHost.appendChild(headerEl);
    const headerHeight = headerEl.getBoundingClientRect().height + 22;

    const preparedBlocks = splitLongBlocks(input.blocks);
    const measured: Array<{ node: HTMLDivElement; height: number }> = [];

    for (const block of preparedBlocks) {
      if (!block.translatedText.trim() && !block.originalText.trim()) continue;
      const node = createStyledBlockElement(block, input);
      measureHost.appendChild(node);
      const rect = node.getBoundingClientRect();
      measured.push({ node, height: rect.height + 14 });
    }

    // 3. Paginate into A4 page arrays
    const pagesContent: Array<HTMLElement[]> = [];
    let currentItems: HTMLElement[] = [headerEl];
    let currentHeight = headerHeight;

    for (const item of measured) {
      if (currentItems.length > 0 && currentHeight + item.height > MAX_CONTENT_HEIGHT) {
        pagesContent.push(currentItems);
        currentItems = [item.node];
        currentHeight = item.height;
      } else {
        currentItems.push(item.node);
        currentHeight += item.height;
      }
    }
    if (currentItems.length > 0) {
      pagesContent.push(currentItems);
    }

    // Clear measurement host
    stage.innerHTML = '';

    // 4. Render each A4 page cleanly and add to jsPDF
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const totalPages = pagesContent.length;

    for (let i = 0; i < totalPages; i++) {
      const pageEl = document.createElement('div');
      pageEl.style.width = `${PAGE_WIDTH}px`;
      pageEl.style.height = `${PAGE_HEIGHT}px`;
      pageEl.style.backgroundColor = '#ffffff';
      pageEl.style.padding = `${PAD_TOP}px ${PAD_X}px ${PAD_BOTTOM}px ${PAD_X}px`;
      pageEl.style.boxSizing = 'border-box';
      pageEl.style.position = 'relative';
      pageEl.style.display = 'flex';
      pageEl.style.flexDirection = 'column';
      pageEl.style.overflow = 'hidden';

      const bodyWrap = document.createElement('div');
      bodyWrap.style.flex = '1';
      bodyWrap.style.width = '100%';
      for (const el of pagesContent[i]) {
        bodyWrap.appendChild(el);
      }
      pageEl.appendChild(bodyWrap);

      const footer = document.createElement('div');
      footer.style.position = 'absolute';
      footer.style.bottom = '28px';
      footer.style.left = `${PAD_X}px`;
      footer.style.right = `${PAD_X}px`;
      footer.style.display = 'flex';
      footer.style.justifyContent = 'space-between';
      footer.style.alignItems = 'center';
      footer.style.borderTop = '1px solid #e2e8f0';
      footer.style.paddingTop = '10px';
      footer.style.fontFamily = '"DM Sans", sans-serif';
      footer.style.fontSize = '10px';
      footer.style.color = '#94a3b8';

      const leftFoot = document.createElement('span');
      leftFoot.textContent = 'BhashaDesk';
      const rightFoot = document.createElement('span');
      rightFoot.textContent = `Page ${i + 1} of ${totalPages}`;

      footer.appendChild(leftFoot);
      footer.appendChild(rightFoot);
      pageEl.appendChild(footer);

      stage.appendChild(pageEl);

      const pngDataUrl = await domToPng(pageEl, {
        scale: 2,
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        backgroundColor: '#ffffff',
      });

      if (i > 0) {
        pdf.addPage('a4', 'portrait');
      }
      pdf.addImage(pngDataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');

      stage.removeChild(pageEl);
    }

    const slug = sanitizeFileSlug(input.originalTitle || input.title);
    pdf.save(`${slug}-${input.targetLang}.pdf`);
  } finally {
    if (stage.parentNode) {
      stage.parentNode.removeChild(stage);
    }
  }
}
