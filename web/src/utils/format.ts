import type { Camp, Stance } from '../types/brief';

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateTimeCN(iso: string): string {
  if (!iso) return '未知时间';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function getCampMeta(camp: Camp): {
  label: string;
  accentVar: string;
  softVar: string;
} {
  if (camp === 'wall_street') {
    return { label: '华尔街', accentVar: 'var(--accent-ws)', softVar: 'var(--accent-ws-soft)' };
  }
  if (camp === 'china_official') {
    return { label: '央视/权威', accentVar: 'var(--accent-cn)', softVar: 'var(--accent-cn-soft)' };
  }
  if (camp === 'mining_global') {
    return { label: '全球矿山', accentVar: 'var(--accent-ws)', softVar: 'var(--accent-ws-soft)' };
  }
  if (camp === 'mining_china') {
    return { label: '中国矿山', accentVar: 'var(--accent-cn)', softVar: 'var(--accent-cn-soft)' };
  }
  return { label: '个人研报', accentVar: 'var(--accent-personal)', softVar: 'var(--accent-personal-soft)' };
}

export function getStanceLabel(stance: Stance): string {
  const map: Record<Stance, string> = {
    bullish: '偏积极',
    cautious: '提示风险',
    policy: '官方/政策',
    neutral: '中性跟踪',
  };
  return map[stance] ?? '中性跟踪';
}

export type MarkdownBlock =
  | { type: 'h2' | 'h3' | 'h4' | 'quote' | 'li' | 'p'; text: string }
  | { type: 'image'; alt: string; src: string }
  | { type: 'table'; headers: string[]; rows: string[][] };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

/** Lightweight, XSS-safe Markdown block parser for curated special reports (headings, lists, quotes, images, tables). */
export function parseSimpleMarkdown(md: string): MarkdownBlock[] {
  const lines = md.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.startsWith('# ')) continue;

    // Markdown image on its own line (only allow safe local ./images/ or https:// URLs)
    const imgMatch = /^!\[([^\]]*)\]\((\.\/images\/[^)\s]+|https?:\/\/[^)\s]+)\)$/.exec(line);
    if (imgMatch) {
      blocks.push({ type: 'image', alt: imgMatch[1].trim() || '结构化示意图', src: imgMatch[2].trim() });
      continue;
    }

    // Markdown pipe table (header + separator + data rows)
    if (
      line.startsWith('|') &&
      i + 1 < lines.length &&
      lines[i + 1].trim().startsWith('|') &&
      isTableSeparator(lines[i + 1].trim())
    ) {
      const headers = splitTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i].trim()));
        i += 1;
      }
      i -= 1;
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    if (line.startsWith('## ')) {
      blocks.push({ type: 'h2', text: line.slice(3).trim() });
    } else if (line.startsWith('### ')) {
      blocks.push({ type: 'h3', text: line.slice(4).trim() });
    } else if (line.startsWith('#### ')) {
      blocks.push({ type: 'h4', text: line.slice(5).trim() });
    } else if (line.startsWith('> ')) {
      blocks.push({ type: 'quote', text: line.slice(2).trim() });
    } else if (line.startsWith('- ') || /^\d+\.\s+/.test(line)) {
      blocks.push({ type: 'li', text: line.replace(/^(-|\d+\.)\s+/, '').trim() });
    } else {
      blocks.push({ type: 'p', text: line });
    }
  }
  return blocks;
}
