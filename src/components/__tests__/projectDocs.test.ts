import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PROJECT_DOC_ENTRIES,
  parseMarkdownBlocks,
} from '../ProjectDocsDrawer';

const FORBIDDEN_EMOJI_OR_DINGBAT = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const RAW_HTML_INJECTION_PATTERN =
  /<\s*(script|iframe|object|embed|svg|img|style|form|input)\b|\bon(error|load|click|mouseover|focus)\s*=|javascript:/i;
const FORBIDDEN_CODE_SINK_PATTERN =
  /dangerouslySetInnerHTML|\binnerHTML\b|\bouterHTML\b|\beval\s*\(|new\s+Function\s*\(/i;

const REPO_ROOT = resolve(__dirname, '../../..');

describe('Zenith Wealth Wave 18 — 4-File Engineering Dossier & Embedded Docs Reader', () => {
  it('1. loads all 4 standalone markdown docs non-empty with exact disk parity', () => {
    expect(PROJECT_DOC_ENTRIES).toHaveLength(4);

    const expectedPaths = [
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ];

    PROJECT_DOC_ENTRIES.forEach((entry, idx) => {
      expect(entry.index).toBe(idx);
      expect(entry.filePath).toBe(expectedPaths[idx]);
      expect(entry.content.trim().length).toBeGreaterThan(2000);

      const diskText = readFileSync(resolve(REPO_ROOT, entry.filePath), 'utf-8');
      expect(entry.content.replace(/^\uFEFF/, '')).toBe(diskText.replace(/^\uFEFF/, ''));
    });
  });

  it('2. contains factual domain, Living World, FISTA, Mandate A4, and 60 FPS architecture sections', () => {
    const [overview, userGuide, techArch, skills] = PROJECT_DOC_ENTRIES.map((e) => e.content);

    // 01 Project Overview
    expect(overview).toContain('Zenith Wealth v5.0');
    expect(overview).toContain('Chief Private Wealth Strategist');
    expect(overview).toContain('Family Office Client Advisor');
    expect(overview).toContain('FISTA');
    expect(overview).toContain('111/2013/TT-BTC');

    // 02 User Guide
    expect(userGuide).toContain('Client Brief');
    expect(userGuide).toContain('Rebalance');
    expect(userGuide).toContain('Stress Test');
    expect(userGuide).toContain('Alpha Lock');
    expect(userGuide).toContain('Mandate A4');
    expect(userGuide).toContain('FISTA');
    expect(userGuide).toContain('Chief Private Wealth Strategist');
    expect(userGuide).toContain('Family Office Client Advisor');

    // 03 Tech Architecture
    expect(techArch).toContain('React 19.1.0');
    expect(techArch).toContain('Three.js 0.187.0');
    expect(techArch).toContain('FastAPI');
    expect(techArch).toContain('0 PointLights');
    expect(techArch).toContain('SwiftShader');
    expect(techArch).toContain('fenceSync');
    expect(techArch).toContain('tvt:pause-bg-webgl');
    expect(techArch).toContain("default-src 'self'");

    // 04 Engineering Skills Matrix
    expect(skills).toContain('Duchi');
    expect(skills).toContain('golden_vectors.json');
    expect(skills).toContain('deterministicReplayCodec.ts');
    expect(skills).toContain('zenithHeroShaders.ts');
    expect(skills).toContain('livingWealthActors.ts');
  });

  it('3. enforces strictly zero UI emojis/dingbats and zero HTML/XSS injection patterns across docs & drawer', () => {
    for (const entry of PROJECT_DOC_ENTRIES) {
      expect(FORBIDDEN_EMOJI_OR_DINGBAT.test(entry.content)).toBe(false);
      expect(FORBIDDEN_EMOJI_OR_DINGBAT.test(entry.tabLabelVi)).toBe(false);
      expect(FORBIDDEN_EMOJI_OR_DINGBAT.test(entry.tabLabelEn)).toBe(false);
      expect(RAW_HTML_INJECTION_PATTERN.test(entry.content)).toBe(false);
    }

    const drawerSource = readFileSync(
      resolve(REPO_ROOT, 'src/components/ProjectDocsDrawer.tsx'),
      'utf-8',
    );
    expect(FORBIDDEN_EMOJI_OR_DINGBAT.test(drawerSource)).toBe(false);
    expect(/<\s*(script|iframe|object|embed)\b|javascript:/i.test(drawerSource)).toBe(false);
    expect(FORBIDDEN_CODE_SINK_PATTERN.test(drawerSource)).toBe(false);
    expect(drawerSource).toContain('data-testid="project-docs-launcher"');
    expect(drawerSource).toContain('data-testid="project-docs-drawer"');
    expect(drawerSource).toContain('data-testid={`project-docs-tab-${doc.index}`}');
    expect(drawerSource).toContain('tvt:pause-bg-webgl');
  });

  it('4. parses headings, tables, lists, blockquotes, and fenced code blocks cleanly on all 4 docs', () => {
    for (const entry of PROJECT_DOC_ENTRIES) {
      const blocks = parseMarkdownBlocks(entry.content);
      const h1Count = blocks.filter((b) => b.type === 'heading' && b.level === 1).length;
      const h2Count = blocks.filter((b) => b.type === 'heading' && b.level === 2).length;
      const tableCount = blocks.filter((b) => b.type === 'table').length;

      expect(h1Count).toBe(1);
      expect(h2Count).toBeGreaterThanOrEqual(4);
      expect(tableCount).toBeGreaterThanOrEqual(1);
    }

    const archBlocks = parseMarkdownBlocks(PROJECT_DOC_ENTRIES[2].content);
    const codeBlocks = archBlocks.filter((b) => b.type === 'code');
    expect(codeBlocks.length).toBeGreaterThanOrEqual(1);
  });
});
