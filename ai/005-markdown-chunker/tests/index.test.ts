import { describe, it, expect } from 'vitest';
import { splitByHeadings, splitContent, chunkMarkdown, slugify, buildIndex } from '../src/index';

const DOC = [
  'Intro line.',
  '',
  '# Guide',
  '',
  'Welcome text.',
  '',
  '## Install',
  '',
  'Run npm install.',
  '',
  '```bash',
  '# not a heading',
  'npm i',
  '```',
  '',
  '### On Windows',
  'Use WSL.',
  '',
  '## Usage ##',
  'Call it.',
  '',
  '# Appendix',
].join('\n');

describe('L1 · split by headings', () => {
  it('produces one section per heading with its content', () => {
    const s = splitByHeadings(DOC);
    expect(s.map((x) => x.heading)).toEqual([null, 'Guide', 'Install', 'On Windows', 'Usage', 'Appendix']);
    expect(s[1]).toEqual({ heading: 'Guide', level: 1, path: ['Guide'], content: 'Welcome text.' });
  });

  it('tracks the heading path through nested levels', () => {
    const s = splitByHeadings(DOC);
    expect(s[3]!.path).toEqual(['Guide', 'Install', 'On Windows']);
    expect(s[4]!.path).toEqual(['Guide', 'Usage']); // ### popped when ## arrives
    expect(s[5]!.path).toEqual(['Appendix']);
  });

  it('keeps a non-empty preamble and keeps headings with empty content', () => {
    const s = splitByHeadings(DOC);
    expect(s[0]).toEqual({ heading: null, level: 0, path: [], content: 'Intro line.' });
    expect(s[5]!.content).toBe('');
    expect(splitByHeadings('# Only')[0]!.heading).toBe('Only'); // no empty preamble
    expect(splitByHeadings('')).toEqual([]);
  });

  it('ignores # inside code fences and requires a space after #', () => {
    const s = splitByHeadings(DOC);
    expect(s[2]!.content).toContain('# not a heading');
    const t = splitByHeadings('#hashtag\n## C# tips ##\nbody');
    expect(t.map((x) => x.heading)).toEqual([null, 'C# tips']);
    expect(t[0]!.content).toBe('#hashtag');
  });
});

describe('L2 · size limit within sections', () => {
  it('packs paragraphs and splits an oversized one at spaces', () => {
    expect(splitContent('aaa bbb\n\nccc', 20)).toEqual(['aaa bbb\n\nccc']);
    expect(splitContent('aaa bbb\n\nccc', 9)).toEqual(['aaa bbb', 'ccc']);
    expect(splitContent('one two three four', 9)).toEqual(['one two', 'three', 'four']);
  });

  it('hard-cuts a single word longer than maxChars', () => {
    expect(splitContent('ccc\n\nddddddddddd', 9)).toEqual(['ccc', 'ddddddddd', 'dd']);
  });

  it('never crosses a section boundary, and numbers the parts', () => {
    const md = '# A\n\naaaa aaaa\n\nbbbb\n\n# B\n\ncc';
    const chunks = chunkMarkdown(md, { maxChars: 10 });
    expect(chunks.map((c) => [c.heading, c.text, c.part, c.totalParts])).toEqual([
      ['A', 'aaaa aaaa', 1, 2],
      ['A', 'bbbb', 2, 2],
      ['B', 'cc', 1, 1],
    ]);
  });

  it('sections with no content produce no chunks', () => {
    const chunks = chunkMarkdown(DOC, { maxChars: 1000 });
    expect(chunks.map((c) => c.heading)).toEqual([null, 'Guide', 'Install', 'On Windows', 'Usage']);
    expect(chunks.every((c) => c.text.length <= 1000)).toBe(true);
  });

  it('rejects a bad maxChars', () => {
    expect(() => chunkMarkdown(DOC, { maxChars: 0 })).toThrow(RangeError);
  });
});

describe('L3 · breadcrumbs, table of contents and anchors', () => {
  it('slugify follows GitHub style and keeps non-Latin letters', () => {
    expect(slugify('Hello, World!')).toBe('hello-world');
    expect(slugify('API v2.0 (beta)')).toBe('api-v20-beta');
    expect(slugify('नमस्ते दुनिया')).toBe('नमस्ते-दुनिया');
  });

  it('builds a table of contents with unique anchors', () => {
    const idx = buildIndex('# FAQ\n\nx\n\n## Setup\n\ny\n\n# FAQ\n\nz', { maxChars: 100 });
    expect(idx.toc).toEqual([
      { level: 1, text: 'FAQ', anchor: 'faq' },
      { level: 2, text: 'Setup', anchor: 'setup' },
      { level: 1, text: 'FAQ', anchor: 'faq-1' },
    ]);
  });

  it('title comes from the option, else the first h1, else Untitled', () => {
    expect(buildIndex(DOC, { maxChars: 100 }).title).toBe('Guide');
    expect(buildIndex(DOC, { maxChars: 100, title: 'Docs' }).title).toBe('Docs');
    expect(buildIndex('## Only h2\n\ntext', { maxChars: 100 }).title).toBe('Untitled');
  });

  it('every chunk carries a breadcrumb, an embed text and a link', () => {
    const idx = buildIndex(DOC, { maxChars: 1000, url: 'https://docs.example.com/guide' });
    const win = idx.chunks.find((c) => c.heading === 'On Windows')!;
    expect(win.breadcrumb).toBe('Guide > Install > On Windows'); // title not repeated
    expect(win.embedText).toBe('Guide > Install > On Windows\n\nUse WSL.');
    expect(win.anchor).toBe('on-windows');
    expect(win.link).toBe('https://docs.example.com/guide#on-windows');
    const pre = idx.chunks[0]!;
    expect([pre.breadcrumb, pre.anchor, pre.link]).toEqual(['Guide', '', 'https://docs.example.com/guide']);
  });

  it('prefixes the title when it is not the top of the path', () => {
    const idx = buildIndex(DOC, { maxChars: 1000, title: 'Docs' });
    expect(idx.chunks.find((c) => c.heading === 'Usage')!.breadcrumb).toBe('Docs > Guide > Usage');
  });
});
