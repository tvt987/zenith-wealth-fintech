import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchDoc from '../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../docs/04-engineering-skills.md?raw';
import { CheckIcon, CloseIcon, CopyIcon, FileTextIcon } from './Icons';

export interface ProjectDocEntry {
  readonly id: string;
  readonly index: number;
  readonly code: string;
  readonly filePath: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly subtitleVi: string;
  readonly subtitleEn: string;
  readonly content: string;
}

export const PROJECT_DOC_ENTRIES: readonly ProjectDocEntry[] = [
  {
    id: 'project-overview',
    index: 0,
    code: '01',
    filePath: 'docs/01-project-overview.md',
    tabLabelVi: '01 Tổng Quan',
    tabLabelEn: '01 Overview',
    subtitleVi: 'Tổng quan dự án, bài toán gia sản & nhân vật Living World 3D',
    subtitleEn: 'Project overview, HNW domain problem & Living World 3D actors',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    index: 1,
    code: '02',
    filePath: 'docs/02-user-guide.md',
    tabLabelVi: '02 Hướng Dẫn',
    tabLabelEn: '02 User Guide',
    subtitleVi: 'Điều khiển 3D, 4 pha Living Advisory, FISTA & Ủy thác A4',
    subtitleEn: '3D controls, 4 Living Advisory phases, FISTA & Mandate A4',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    index: 2,
    code: '03',
    filePath: 'docs/03-tech-architecture.md',
    tabLabelVi: '03 Công Nghệ',
    tabLabelEn: '03 Architecture',
    subtitleVi: 'Stack TS/Python FastAPI, WebGL2 60 FPS SwiftShader & Strict CSP',
    subtitleEn: 'TS/Python FastAPI stack, 60 FPS SwiftShader WebGL2 & Strict CSP',
    content: techArchDoc,
  },
  {
    id: 'engineering-skills',
    index: 3,
    code: '04',
    filePath: 'docs/04-engineering-skills.md',
    tabLabelVi: '04 Kỹ Năng',
    tabLabelEn: '04 Skills Matrix',
    subtitleVi: 'Ma trận năng lực Solution Architect & Principal Full-Stack',
    subtitleEn: 'Solution Architect & Principal Full-Stack skills matrix',
    content: skillsDoc,
  },
] as const;

export type MarkdownBlock =
  | { readonly type: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly text: string; readonly id: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'blockquote'; readonly lines: readonly string[] }
  | { readonly type: 'code'; readonly lang: string; readonly code: string }
  | { readonly type: 'hr' }
  | { readonly type: 'list'; readonly ordered: boolean; readonly items: readonly string[] }
  | {
      readonly type: 'table';
      readonly headers: readonly string[];
      readonly alignments: readonly ('left' | 'center' | 'right')[];
      readonly rows: readonly (readonly string[])[];
    };

function stripBomAndNormalize(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
}

function slugifyHeading(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `doc-sec-${idx}-${base || 'section'}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseTableAlignments(line: string): ('left' | 'center' | 'right')[] {
  return splitTableRow(line).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

export function parseMarkdownBlocks(rawMarkdown: string): MarkdownBlock[] {
  const lines = stripBomAndNormalize(rawMarkdown).split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '') {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```([a-zA-Z0-9_+-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      headingCounter += 1;
      blocks.push({
        type: 'heading',
        level,
        text,
        id: slugifyHeading(text, headingCounter),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // GFM Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      const alignments = parseTableAlignments(lines[i + 1]);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim();
        if (!rowTrimmed || !rowTrimmed.includes('|')) break;
        rows.push(splitTableRow(rowTrimmed));
        i += 1;
      }
      blocks.push({ type: 'table', headers, alignments, rows });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i];
        const curTrim = cur.trim();
        if (/^[-*]\s+/.test(curTrim)) {
          items.push(curTrim.replace(/^[-*]\s+/, ''));
          i += 1;
        } else if (cur.startsWith('  ') && curTrim !== '' && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${curTrim}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i];
        const curTrim = cur.trim();
        if (/^\d+\.\s+/.test(curTrim)) {
          items.push(curTrim.replace(/^\d+\.\s+/, ''));
          i += 1;
        } else if (cur.startsWith('  ') && curTrim !== '' && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${curTrim}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const curTrim = lines[i].trim();
      if (
        curTrim === '' ||
        /^```/.test(curTrim) ||
        /^#{1,4}\s+/.test(curTrim) ||
        curTrim.startsWith('>') ||
        /^(-{3,}|\*{3,})$/.test(curTrim) ||
        /^[-*]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        (curTrim.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return blocks;
}

function formatJumpLabel(headingText: string): string {
  const withoutParens = headingText.replace(/\s*\([^)]*\)\s*$/g, '').trim();
  const clean = withoutParens.split('—')[0].trim();
  if (clean.length <= 36) return clean;
  const words = clean.split(/\s+/);
  let out = '';
  for (const w of words) {
    if ((out ? `${out} ${w}` : w).length > 34) break;
    out = out ? `${out} ${w}` : w;
  }
  return out || clean.slice(0, 34);
}

function isSafeHref(url: string): boolean {
  return /^https?:\/\//i.test(url) || url.startsWith('#');
}

/**
 * Pure React JSX inline Markdown renderer:
 * Supports inline `code`, **bold**, *italic*, and safe [label](https://...) links.
 * Strictly pure JSX nodes — zero raw HTML injection or dynamic script execution.
 */
function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokIdx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-t${tokIdx}`;
    tokIdx += 1;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="font-mono-tabular rounded border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-1.5 py-0.5 text-[0.84em] font-semibold text-[var(--zw-forest)] dark:text-[var(--zw-gold)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--zw-ink)]">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-[var(--zw-ink)]">
          {renderInlineMarkdown(token.slice(1, -1), `${key}-i`)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const label = linkMatch[1];
        const href = linkMatch[2].trim();
        if (isSafeHref(href)) {
          const isExternal = /^https?:\/\//i.test(href);
          nodes.push(
            <a
              key={key}
              href={href}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className="font-medium text-[var(--zw-forest)] underline decoration-[var(--zw-gold)] underline-offset-2 hover:text-[var(--zw-gold)] dark:text-[var(--zw-emerald)]"
            >
              {label}
            </a>,
          );
        } else {
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export interface ProjectDocsDrawerProps {
  locale?: 'en' | 'vi';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideLauncher?: boolean;
}

export default function ProjectDocsDrawer({
  locale = 'en',
  open: controlledOpen,
  onOpenChange,
  hideLauncher = false,
}: ProjectDocsDrawerProps) {
  const isVi = locale === 'vi';
  const [internalOpen, setInternalOpen] = useState(false);
  const [activeTabIndex, setActiveTabIndex] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );

  // Dispatch tvt:pause-bg-webgl so background WebGL uses 0% GPU while reading docs
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: isOpen } }),
    );
    return () => {
      if (isOpen) {
        window.dispatchEvent(
          new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }),
        );
      }
    };
  }, [isOpen]);

  // Escape key closes drawer
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setOpen]);

  const activeDoc = PROJECT_DOC_ENTRIES[activeTabIndex] ?? PROJECT_DOC_ENTRIES[0];

  const blocks = useMemo(() => parseMarkdownBlocks(activeDoc.content), [activeDoc.content]);

  const sectionAnchors = useMemo(
    () =>
      blocks.filter(
        (b): b is Extract<MarkdownBlock, { type: 'heading' }> =>
          b.type === 'heading' && b.level === 2,
      ),
    [blocks],
  );

  const docStats = useMemo(() => {
    const clean = stripBomAndNormalize(activeDoc.content);
    const lines = clean.split('\n').length;
    const words = clean.trim().split(/\s+/).filter(Boolean).length;
    return { lines, words };
  }, [activeDoc.content]);

  const handleSelectTab = (idx: number) => {
    setActiveTabIndex(idx);
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTop = 0;
    }
  };

  const handleJumpSection = (headingId: string) => {
    const el = document.getElementById(headingId);
    if (el) {
      el.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(stripBomAndNormalize(activeDoc.content));
        setCopiedId(activeDoc.id);
        window.setTimeout(() => {
          setCopiedId((prev) => (prev === activeDoc.id ? null : prev));
        }, 2000);
      }
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const isCopied = copiedId === activeDoc.id;

  return (
    <>
      {!hideLauncher && (
        <button
          type="button"
          data-testid="project-docs-launcher"
          onClick={() => setOpen(true)}
          aria-label={isVi ? 'Mở Tài Liệu Kỹ Thuật Dự Án' : 'Open Project Documentation Dossier'}
          className="no-print fixed bottom-4 right-4 z-40 inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--zw-gold)] bg-[var(--zw-surface)] px-3.5 py-2 text-xs font-bold text-[var(--zw-ink)] shadow-lg transition-colors hover:bg-[var(--zw-forest)] hover:text-[var(--zw-forest-ink)]"
        >
          <FileTextIcon className="h-4 w-4 shrink-0 text-[var(--zw-gold)]" />
          <span>{isVi ? 'Tài Liệu Dự Án' : 'Docs & Tech'}</span>
        </button>
      )}

      {isOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOpen(false);
            }
          }}
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#090D0C]/78 p-2.5 sm:p-5"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              isVi ? 'Hồ Sơ Tài Liệu Kỹ Thuật Zenith Wealth' : 'Zenith Wealth Engineering Dossier'
            }
            data-testid="project-docs-drawer"
            className="zw-card flex h-[min(88vh,840px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] shadow-2xl"
          >
            {/* Top Dossier Masthead */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="font-mono-tabular flex items-center gap-2 text-[10px] font-bold tracking-[0.14em] text-[var(--zw-gold)]">
                  <FileTextIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>ZENITH WEALTH v5.0 // ENGINEERING DOSSIER</span>
                </div>
                <h2 className="font-editorial mt-0.5 truncate text-lg font-bold text-[var(--zw-ink)] sm:text-xl">
                  {isVi ? activeDoc.subtitleVi : activeDoc.subtitleEn}
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="font-mono-tabular inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 text-[11px] font-bold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
                >
                  {isCopied ? (
                    <CheckIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-emerald)]" />
                  ) : (
                    <CopyIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-gold)]" />
                  )}
                  <span>
                    {isCopied
                      ? isVi
                        ? 'Đã Chép .md'
                        : 'Copied .md'
                      : isVi
                        ? 'Chép Markdown'
                        : 'Copy Markdown'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={isVi ? 'Đóng Tài Liệu' : 'Close Documentation'}
                  className="font-mono-tabular inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 text-[11px] font-bold text-[var(--zw-ink-muted)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-ink)]"
                >
                  <CloseIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>ESC</span>
                </button>
              </div>
            </div>

            {/* 4 Standalone Document Switcher Tabs */}
            <div
              role="tablist"
              aria-label={isVi ? '4 Tài Liệu Chuyên Đề' : '4 Standalone Documentation Files'}
              className="flex flex-wrap items-center gap-1.5 border-b border-[var(--zw-border)] bg-[var(--zw-surface)] px-4 py-2.5 sm:px-5"
            >
              {PROJECT_DOC_ENTRIES.map((doc) => {
                const active = doc.index === activeTabIndex;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`project-docs-tab-${doc.index}`}
                    onClick={() => handleSelectTab(doc.index)}
                    className={`font-mono-tabular cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                      active
                        ? 'border-[var(--zw-gold)] bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                        : 'border-[var(--zw-border)] bg-[var(--zw-bg)] text-[var(--zw-ink-muted)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-ink)]'
                    }`}
                  >
                    {isVi ? doc.tabLabelVi : doc.tabLabelEn}
                  </button>
                );
              })}
            </div>

            {/* Quick Section Jump Rail */}
            {sectionAnchors.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--zw-border)] bg-[var(--zw-bg)] px-4 py-2 sm:px-5">
                <span className="font-mono-tabular mr-1 text-[10px] font-bold tracking-wider uppercase text-[var(--zw-ink-muted)]">
                  {isVi ? 'Mục Nhanh:' : 'Jump:'}
                </span>
                {sectionAnchors.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => handleJumpSection(sec.id)}
                    className="cursor-pointer rounded-md border border-[var(--zw-border)] bg-[var(--zw-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--zw-ink-muted)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-ink)]"
                  >
                    {formatJumpLabel(sec.text)}
                  </button>
                ))}
              </div>
            )}

            {/* Pure React JSX Markdown Document Body */}
            <div
              ref={contentScrollRef}
              className="scroll-contain flex-1 overflow-y-auto bg-[var(--zw-surface)] px-4 py-5 sm:px-7 sm:py-6"
            >
              <article className="mx-auto max-w-4xl space-y-4 text-[13.5px] leading-relaxed text-[var(--zw-ink)]">
                {blocks.map((block, bIdx) => {
                  const key = `${activeDoc.id}-b${bIdx}`;
                  if (block.type === 'heading') {
                    if (block.level === 1) {
                      return (
                        <h1
                          key={key}
                          id={block.id}
                          className="font-editorial border-b border-[var(--zw-gold)]/50 pb-2.5 text-2xl font-bold text-[var(--zw-ink)] sm:text-[28px]"
                        >
                          {renderInlineMarkdown(block.text, key)}
                        </h1>
                      );
                    }
                    if (block.level === 2) {
                      return (
                        <h2
                          key={key}
                          id={block.id}
                          className="font-editorial mt-6 border-b border-[var(--zw-border)] pb-1.5 text-xl font-bold text-[var(--zw-forest)] dark:text-[var(--zw-gold)]"
                        >
                          {renderInlineMarkdown(block.text, key)}
                        </h2>
                      );
                    }
                    if (block.level === 3) {
                      return (
                        <h3
                          key={key}
                          id={block.id}
                          className="mt-4 text-sm font-bold tracking-tight text-[var(--zw-ink)] sm:text-[15px]"
                        >
                          {renderInlineMarkdown(block.text, key)}
                        </h3>
                      );
                    }
                    return (
                      <h4
                        key={key}
                        id={block.id}
                        className="mt-3 text-xs font-bold tracking-wider uppercase text-[var(--zw-gold)]"
                      >
                        {renderInlineMarkdown(block.text, key)}
                      </h4>
                    );
                  }

                  if (block.type === 'paragraph') {
                    return (
                      <p key={key} className="text-[var(--zw-ink)]">
                        {renderInlineMarkdown(block.text, key)}
                      </p>
                    );
                  }

                  if (block.type === 'blockquote') {
                    return (
                      <blockquote
                        key={key}
                        className="space-y-1 rounded-r-xl border-l-3 border-[var(--zw-gold)] bg-[var(--zw-gold-soft)]/55 px-4 py-2.5 text-xs leading-relaxed text-[var(--zw-ink)]"
                      >
                        {block.lines.map((ql, qIdx) => (
                          <p key={`${key}-q${qIdx}`} className="m-0">
                            {renderInlineMarkdown(ql, `${key}-q${qIdx}`)}
                          </p>
                        ))}
                      </blockquote>
                    );
                  }

                  if (block.type === 'hr') {
                    return <hr key={key} className="my-5 border-[var(--zw-border)]" />;
                  }

                  if (block.type === 'code') {
                    return (
                      <div
                        key={key}
                        className="overflow-hidden rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-bg)]"
                      >
                        <div className="flex items-center justify-between border-b border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-3 py-1 font-mono-tabular text-[10px] font-bold uppercase tracking-wider text-[var(--zw-ink-muted)]">
                          <span>{block.lang}</span>
                          <span>ZENITH ARCHITECTURE</span>
                        </div>
                        <pre className="m-0 overflow-x-auto p-3.5 font-mono-tabular text-[11.5px] leading-snug text-[var(--zw-ink)]">
                          <code>{block.code}</code>
                        </pre>
                      </div>
                    );
                  }

                  if (block.type === 'list') {
                    const ListTag = block.ordered ? 'ol' : 'ul';
                    return (
                      <ListTag
                        key={key}
                        className={`space-y-1.5 pl-5 text-[var(--zw-ink)] ${
                          block.ordered ? 'list-decimal' : 'list-disc'
                        }`}
                      >
                        {block.items.map((item, lIdx) => (
                          <li key={`${key}-l${lIdx}`} className="pl-0.5">
                            {renderInlineMarkdown(item, `${key}-l${lIdx}`)}
                          </li>
                        ))}
                      </ListTag>
                    );
                  }

                  if (block.type === 'table') {
                    return (
                      <div
                        key={key}
                        className="overflow-x-auto rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-bg)]"
                      >
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[var(--zw-border-strong)] bg-[var(--zw-surface-elevated)]">
                              {block.headers.map((header, hIdx) => {
                                const align = block.alignments[hIdx] ?? 'left';
                                const alignCls =
                                  align === 'right'
                                    ? 'text-right'
                                    : align === 'center'
                                      ? 'text-center'
                                      : 'text-left';
                                return (
                                  <th
                                    key={`${key}-h${hIdx}`}
                                    className={`px-3 py-2 font-mono-tabular text-[11px] font-bold text-[var(--zw-ink)] ${alignCls}`}
                                  >
                                    {renderInlineMarkdown(header, `${key}-h${hIdx}`)}
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody>
                            {block.rows.map((row, rIdx) => (
                              <tr
                                key={`${key}-r${rIdx}`}
                                className="border-b border-[var(--zw-border)] last:border-b-0 odd:bg-[var(--zw-surface)] even:bg-[var(--zw-bg)]"
                              >
                                {block.headers.map((_, cIdx) => {
                                  const cell = row[cIdx] ?? '';
                                  const align = block.alignments[cIdx] ?? 'left';
                                  const alignCls =
                                    align === 'right'
                                      ? 'text-right'
                                      : align === 'center'
                                        ? 'text-center'
                                        : 'text-left';
                                  return (
                                    <td
                                      key={`${key}-r${rIdx}-c${cIdx}`}
                                      className={`px-3 py-2 align-top text-[var(--zw-ink)] ${alignCls}`}
                                    >
                                      {renderInlineMarkdown(cell, `${key}-r${rIdx}-c${cIdx}`)}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  return null;
                })}
              </article>
            </div>

            {/* Bottom Dossier Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-4 py-2 font-mono-tabular text-[10.5px] text-[var(--zw-ink-muted)] sm:px-5">
              <div className="flex items-center gap-3">
                <span className="font-bold text-[var(--zw-ink)]">{activeDoc.filePath}</span>
                <span>{`${docStats.lines} lines · ${docStats.words} words`}</span>
              </div>
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--zw-emerald)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--zw-emerald)]" />
                <span>
                  {isVi
                    ? 'WebGL 3D Tạm Dừng (0% GPU)'
                    : 'Background WebGL Paused (0% GPU)'}
                </span>
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
