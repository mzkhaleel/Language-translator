import mammoth from 'mammoth';

export interface ParsedBlock {
  type: 'heading' | 'paragraph' | 'bullet';
  level?: 1 | 2 | 3;
  text: string;
}

export interface ParsedDocument {
  title: string;
  blocks: ParsedBlock[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripTags(htmlFragment: string): string {
  const withLineBreaks = htmlFragment.replace(/<br\s*\/?>/gi, '\n');
  const withoutTags = withLineBreaks.replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(withoutTags)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function parseDocxBuffer(
  buffer: Buffer,
  fallbackTitle: string
): Promise<ParsedDocument> {
  const result = await mammoth.convertToHtml({ buffer });
  const html = result.value || '';

  const blocks: ParsedBlock[] = [];
  const blockRegex = /<(h[1-6]|p|li|tr)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const rawInner = match[2];

    // Skip table row wrapper if it contains nested <p> tags that will already be parsed;
    // otherwise flatten cells with tab/pipe separator.
    if (tag === 'tr') {
      if (/<p[\s>]/i.test(rawInner)) continue;
      const cells = Array.from(rawInner.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi))
        .map((m) => stripTags(m[1]))
        .filter(Boolean);
      const rowText = cells.join('  |  ').trim();
      if (rowText) {
        blocks.push({ type: 'paragraph', text: rowText });
      }
      continue;
    }

    const text = stripTags(rawInner);
    if (!text) continue;

    if (tag.startsWith('h')) {
      const rawLevel = Number.parseInt(tag.slice(1), 10);
      const level: 1 | 2 | 3 = rawLevel <= 1 ? 1 : rawLevel === 2 ? 2 : 3;
      blocks.push({ type: 'heading', level, text });
    } else if (tag === 'li') {
      blocks.push({ type: 'bullet', text });
    } else {
      blocks.push({ type: 'paragraph', text });
    }
  }

  // Fallback to raw text extraction if HTML structure was unusual
  if (blocks.length === 0) {
    const raw = await mammoth.extractRawText({ buffer });
    return parsePlainText(raw.value || '', fallbackTitle);
  }

  const firstHeading = blocks.find((b) => b.type === 'heading');
  const title = firstHeading ? firstHeading.text.slice(0, 120) : fallbackTitle;
  return { title, blocks };
}

export function parsePlainText(content: string, fallbackTitle: string): ParsedDocument {
  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    return { title: fallbackTitle, blocks: [] };
  }

  const chunks = normalized.split(/\n{2,}/);
  const blocks: ParsedBlock[] = [];

  for (const chunk of chunks) {
    const lines = chunk
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let paragraphBuffer: string[] = [];

    const flushParagraph = () => {
      if (paragraphBuffer.length > 0) {
        blocks.push({ type: 'paragraph', text: paragraphBuffer.join('\n') });
        paragraphBuffer = [];
      }
    };

    for (const line of lines) {
      const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
      const bulletMatch = line.match(/^[-*•▪◦]\s+(.+)$/);

      if (headingMatch) {
        flushParagraph();
        const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
        blocks.push({ type: 'heading', level, text: headingMatch[2].trim() });
      } else if (bulletMatch) {
        flushParagraph();
        blocks.push({ type: 'bullet', text: bulletMatch[1].trim() });
      } else {
        paragraphBuffer.push(line);
      }
    }

    flushParagraph();
  }

  const firstHeading = blocks.find((b) => b.type === 'heading');
  const title = firstHeading ? firstHeading.text.slice(0, 120) : fallbackTitle;
  return { title, blocks };
}
