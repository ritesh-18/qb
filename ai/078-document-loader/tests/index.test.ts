import { describe, it, expect } from 'vitest';
import {
  normalizeText,
  loadText,
  parseFrontMatter,
  loadMarkdown,
  decodeEntities,
  htmlToText,
  loadHtml,
  loadPdfPages,
  pageAt,
} from '../src/index';

describe('L1 · plain text and markdown front matter', () => {
  it('normalizeText fixes line endings, trailing spaces and blank runs', () => {
    expect(normalizeText('  a  \r\nb\t\r\n\r\n\r\n\r\nc\rd  \n')).toBe('a\nb\n\nc\nd');
    expect(normalizeText('')).toBe('');
  });

  it('loadText returns a Doc', () => {
    expect(loadText('notes.txt', 'hello\r\nworld\n\n')).toEqual({
      id: 'notes.txt',
      text: 'hello\nworld',
      metadata: { type: 'text' },
    });
  });

  it('parses typed front matter values', () => {
    const md = [
      '---',
      'title: "GST Guide: 2024"',
      'version: 3',
      'rate: 18.5',
      'draft: false',
      'tags: [tax, india, "gst"]',
      'empty: []',
      '# a comment',
      'author: Priya',
      '---',
      'Body here.',
    ].join('\n');
    const { data, body } = parseFrontMatter(md);
    expect(data).toEqual({
      title: 'GST Guide: 2024',
      version: 3,
      rate: 18.5,
      draft: false,
      tags: ['tax', 'india', 'gst'],
      empty: [],
      author: 'Priya',
    });
    expect(body).toBe('Body here.');
  });

  it('loadMarkdown merges front matter and falls back to the first # heading for title', () => {
    const doc = loadMarkdown('a.md', '---\nlang: en\n---\n\n# Refund Policy\n\nWithin 30 days.\n');
    expect(doc.text).toBe('# Refund Policy\n\nWithin 30 days.');
    expect(doc.metadata).toEqual({ lang: 'en', type: 'markdown', title: 'Refund Policy' });
    expect(loadMarkdown('b.md', 'no front matter').metadata).toEqual({ type: 'markdown' });
  });

  it('rejects broken front matter', () => {
    expect(() => parseFrontMatter('---\ntitle: x\nno closing line')).toThrow(/front matter/);
    expect(() => parseFrontMatter('---\njust words\n---\nbody')).toThrow(/front matter/);
  });
});

describe('L2 · HTML to text', () => {
  it('decodes entities in a single pass', () => {
    expect(decodeEntities('a &amp; b &lt;c&gt; &quot;q&quot; &#39;s&#39; &#x20B9;5 &#8377;6')).toBe(
      `a & b <c> "q" 's' ₹5 ₹6`,
    );
    expect(decodeEntities('&amp;lt; stays &unknown;')).toBe('&lt; stays &unknown;');
  });

  it('drops scripts, styles, head and comments', () => {
    const html =
      '<html><head><title>T</title><style>p{color:red}</style></head><body><!-- hidden --><script>alert(1)</script><p>Visible</p></body></html>';
    expect(htmlToText(html)).toBe('Visible');
  });

  it('keeps headings as markdown and paragraphs on separate lines', () => {
    const html = `<h1>Pricing</h1>
      <p>Plans start
         at ₹499.</p><h3>Enterprise</h3><p>Contact&nbsp;sales.</p>`;
    expect(htmlToText(html)).toBe('# Pricing\n\nPlans start at ₹499.\n\n### Enterprise\n\nContact sales.');
  });

  it('keeps link targets, but not for anchors or bare URLs', () => {
    const html =
      '<p>See <a href="https://example.com/docs" class="x">the docs</a>, <a href="#top">back to top</a> and <a href="https://a.io">https://a.io</a>.</p>';
    expect(htmlToText(html)).toBe('See the docs (https://example.com/docs), back to top and https://a.io.');
  });

  it('turns list items and <br> into lines', () => {
    expect(htmlToText('<ul><li>One</li><li><b>Two</b></li></ul>Line<br/>break')).toBe('- One\n- Two\nLine\nbreak');
  });

  it('loadHtml reads the title into metadata', () => {
    const doc = loadHtml('page', '<html><head><title> Fees &amp; Charges </title></head><body><p>Hi</p></body></html>');
    expect(doc).toEqual({ id: 'page', text: 'Hi', metadata: { type: 'html', title: 'Fees & Charges' } });
  });
});

describe('L3 · PDF-like pages merged with page numbers', () => {
  const pages = [
    { pageNumber: 2, text: 'ACME Annual Report 2024\nRevenue grew in the second half.\nPage 2 of 3' },
    { pageNumber: 1, text: 'ACME Annual Report 2024\nIntroduction to our infor-\nmation systems.\nPage 1 of 3' },
    { pageNumber: 3, text: 'ACME Annual Report 2024\nOutlook is stable.\nPage 3 of 3' },
  ];

  it('sorts pages, removes repeated headers and footers, and fixes hyphenation', () => {
    const doc = loadPdfPages('report.pdf', pages);
    expect(doc.text).toBe(
      'Introduction to our information systems.\n\nRevenue grew in the second half.\n\nOutlook is stable.',
    );
    expect(doc.metadata).toEqual({ type: 'pdf', pageCount: 3 });
  });

  it('records the character span of each page', () => {
    const doc = loadPdfPages('report.pdf', pages);
    expect(doc.pageSpans.map((s) => s.page)).toEqual([1, 2, 3]);
    for (const s of doc.pageSpans) {
      expect(doc.text.slice(s.start, s.end)).toBe(
        ['', 'Introduction to our information systems.', 'Revenue grew in the second half.', 'Outlook is stable.'][s.page],
      );
    }
  });

  it('pageAt maps an offset back to its page, for citations', () => {
    const doc = loadPdfPages('report.pdf', pages);
    expect(pageAt(doc, 0)).toBe(1);
    expect(pageAt(doc, doc.text.indexOf('Revenue'))).toBe(2);
    expect(pageAt(doc, doc.text.indexOf('stable'))).toBe(3);
    expect(() => pageAt(doc, doc.text.length)).toThrow(RangeError);
  });

  it('keeps headers when there are fewer than 3 pages, or when they differ', () => {
    const two = loadPdfPages('x', [
      { pageNumber: 1, text: 'Header\nA' },
      { pageNumber: 2, text: 'Header\nB' },
    ]);
    expect(two.text).toBe('Header\nA\n\nHeader\nB');
    const differ = loadPdfPages('y', [
      { pageNumber: 1, text: 'Chapter 1\nA' },
      { pageNumber: 2, text: 'Intro\nB' },
      { pageNumber: 3, text: 'Chapter 3\nC' },
    ]);
    expect(differ.text.startsWith('Chapter 1')).toBe(true);
  });

  it('skips empty pages and validates input', () => {
    const doc = loadPdfPages('z', [
      { pageNumber: 1, text: 'One' },
      { pageNumber: 2, text: '   \n ' },
      { pageNumber: 3, text: 'Three' },
    ]);
    expect(doc.pageSpans.map((s) => s.page)).toEqual([1, 3]);
    expect(doc.metadata.pageCount).toBe(3);
    expect(() => loadPdfPages('e', [])).toThrow(/no pages/);
    expect(() => loadPdfPages('d', [{ pageNumber: 1, text: 'a' }, { pageNumber: 1, text: 'b' }])).toThrow(/duplicate page/);
  });
});
