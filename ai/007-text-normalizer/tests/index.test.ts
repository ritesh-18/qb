import { describe, it, expect } from 'vitest';
import { normalizeLine, normalizeText, stripBoilerplate, jaccard, dedupeLines, normalizeDocument } from '../src/index';

describe('L1 · trim, collapse whitespace, NFKC', () => {
  it('collapses spaces, tabs and non-breaking spaces into one space', () => {
    expect(normalizeText('Hello\u00A0\u00A0world\t\t!')).toBe('Hello world !');
    expect(normalizeLine('   padded   ')).toBe('padded');
  });

  it('applies NFKC: fullwidth, ligatures and combining accents', () => {
    expect(normalizeText('ＡＢＣ１２３')).toBe('ABC123');
    expect(normalizeText('ﬁle')).toBe('file');
    expect(normalizeText('e\u0301')).toBe('é');
    expect(normalizeText('e\u0301').length).toBe(1);
  });

  it('normalizes line endings, trims lines and keeps at most one blank line', () => {
    expect(normalizeText('a\r\nb\rc')).toBe('a\nb\nc');
    expect(normalizeText('  x  \n  y  ')).toBe('x\ny');
    expect(normalizeText('a\n\n\n\n b')).toBe('a\n\nb');
    expect(normalizeText('a\n   \n\t\nb')).toBe('a\n\nb'); // whitespace-only lines count as blank
  });

  it('removes zero-width spaces but keeps ZWJ and ZWNJ', () => {
    expect(normalizeText('ze\u200Bro\uFEFF')).toBe('zero');
    expect(normalizeText('क\u200Cष')).toBe('क\u200Cष'); // ZWNJ changes how Hindi renders
    expect(normalizeText('👨\u200D💻')).toBe('👨\u200D💻'); // ZWJ joins emoji
  });

  it('empty and whitespace-only text becomes empty', () => {
    expect(normalizeText('')).toBe('');
    expect(normalizeText(' \n\t\n ')).toBe('');
  });
});

describe('L2 · strip repeated headers and footers', () => {
  const pages = [
    'ACME Corp Confidential\nIntro text one.\nMore text.\nPage 1 of 3',
    'ACME Corp Confidential\nSecond page body.\nPage 2 of 3',
    'ACME Corp Confidential\nThird page body.\nPage 3 of 3',
  ];

  it('removes lines repeated at the top or bottom of most pages', () => {
    expect(stripBoilerplate(pages)).toEqual(['Intro text one.\nMore text.', 'Second page body.', 'Third page body.']);
  });

  it('treats numbers as wildcards so page numbers match', () => {
    const out = stripBoilerplate(['Body A\nPage 9 of 120', 'Body B\nPage 10 of 120'], { edgeLines: 1 });
    expect(out).toEqual(['Body A', 'Body B']);
  });

  it('keeps a repeated line when it is in the middle of a page', () => {
    const p = [
      'Header\na\nb\nHeader\nc\nd\nFooter',
      'Header\ne\nf\ng\nFooter',
    ];
    expect(stripBoilerplate(p, { edgeLines: 1 })).toEqual(['a\nb\nHeader\nc\nd', 'e\nf\ng']);
  });

  it('needs the line on at least minFraction of pages, and at least two pages', () => {
    const p = ['Only here\nalpha', 'x\nbeta', 'y\ngamma'];
    expect(stripBoilerplate(p, { edgeLines: 1 })).toEqual(p);
    expect(stripBoilerplate(['Header\nsolo'])).toEqual(['Header\nsolo']);
    const q = ['H\na', 'H\nb', 'x\nc', 'y\nd'];
    expect(stripBoilerplate(q, { edgeLines: 1, minFraction: 0.75 })).toEqual(q); // 2 of 4 < 75%
    expect(stripBoilerplate(q, { edgeLines: 1, minFraction: 0.5 })[0]).toBe('a');
  });

  it('validates options', () => {
    expect(() => stripBoilerplate(pages, { edgeLines: 0 })).toThrow(RangeError);
    expect(() => stripBoilerplate(pages, { minFraction: 0 })).toThrow(RangeError);
  });
});

describe('L3 · near-duplicate lines and code blocks', () => {
  it('jaccard similarity of sets', () => {
    expect(jaccard(new Set(['a', 'b']), new Set(['b', 'c']))).toBeCloseTo(1 / 3);
    expect(jaccard(new Set(), new Set())).toBe(1);
  });

  it('drops exact and near-duplicate lines, keeping the first', () => {
    const text = 'The quick brown fox jumps.\nThe quick brown fox jumps!\nSomething else entirely here.\nthe quick brown fox jumps.';
    expect(dedupeLines(text)).toBe('The quick brown fox jumps.\nSomething else entirely here.');
  });

  it('keeps short lines and blank lines even when repeated', () => {
    expect(dedupeLines('OK\n\nOK\n\nYes')).toBe('OK\n\nOK\n\nYes');
  });

  it('never touches lines inside code fences', () => {
    const text = 'console.log("hello world");\n```js\nconsole.log("hello world");\nconsole.log("hello world");\n```';
    expect(dedupeLines(text)).toBe(text);
  });

  it('a lower threshold removes looser matches', () => {
    const text = 'Refund policy for orders in India\nRefund policy for orders in Nepal';
    expect(dedupeLines(text).split('\n')).toHaveLength(2);
    expect(dedupeLines(text, { threshold: 0.6 }).split('\n')).toHaveLength(1);
  });

  it('normalizeDocument runs the whole pipeline and preserves code exactly', () => {
    const pages = [
      'ACME Docs\nIntroduction\u00A0\u00A0to the   payments API.\n```py\ndef f():\n    return  1\n```\nPage 1',
      'ACME Docs\nIntroduction to the payments API!\n\n\n\nThe end of the document.\nPage 2',
    ];
    expect(normalizeDocument(pages)).toBe(
      'Introduction to the payments API.\n```py\ndef f():\n    return  1\n```\n\nThe end of the document.',
    );
  });
});
