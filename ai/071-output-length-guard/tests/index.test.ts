import { describe, it, expect } from 'vitest';
import { truncateAtSentence, stripStopSequences, fixDanglingMarkdown, cleanOutput, enforceFormat } from '../src/index';

describe('L1 · truncate at a sentence boundary', () => {
  const text = 'UPI is instant. It works all day! Is it free? Mostly yes.';

  it('returns the text unchanged when it fits', () => {
    expect(truncateAtSentence(text, 200)).toBe(text);
    expect(truncateAtSentence(text, text.length)).toBe(text);
    expect(truncateAtSentence('', 5)).toBe('');
  });

  it('keeps the longest run of whole sentences that fits', () => {
    expect(truncateAtSentence(text, 15)).toBe('UPI is instant.');
    expect(truncateAtSentence(text, 40)).toBe('UPI is instant. It works all day!');
    expect(truncateAtSentence(text, 46)).toBe('UPI is instant. It works all day! Is it free?');
  });

  it('does not end a sentence at abbreviations, decimals or closing quotes', () => {
    expect(truncateAtSentence('Ask Dr. Rao about it. Then rest.', 25)).toBe('Ask Dr. Rao about it.');
    expect(truncateAtSentence('Use e.g. curl here. More text follows.', 21)).toBe('Use e.g. curl here.');
    expect(truncateAtSentence('Pi is 3.14 roughly. Next.', 22)).toBe('Pi is 3.14 roughly.');
    expect(truncateAtSentence('He said "stop." Then left.', 17)).toBe('He said "stop."');
  });

  it('falls back to a word boundary with an ellipsis, then a hard cut', () => {
    expect(truncateAtSentence('one two three four', 10)).toBe('one two…');
    expect(truncateAtSentence('supercalifragilistic', 6)).toBe('super…');
    expect(truncateAtSentence('ab😀cd', 4)).toBe('ab…'); // never split the emoji
    expect(truncateAtSentence('abc', 1)).toBe('…');
  });

  it('rejects a bad limit', () => {
    expect(() => truncateAtSentence('abc', 0)).toThrow(RangeError);
    expect(() => truncateAtSentence('abc', 2.5)).toThrow(RangeError);
  });
});

describe('L2 · stop sequences and dangling markdown', () => {
  it('cuts at the earliest stop sequence', () => {
    expect(stripStopSequences('Answer: 42\nUser: next?', ['\nUser:', '###'])).toEqual({ text: 'Answer: 42', stopped: '\nUser:' });
    expect(stripStopSequences('a ### b \nUser:', ['\nUser:', '###'])).toEqual({ text: 'a ', stopped: '###' });
    expect(stripStopSequences('no stops here', ['END', ''])).toEqual({ text: 'no stops here', stopped: null });
  });

  it('closes an unclosed code fence', () => {
    expect(fixDanglingMarkdown('Run:\n```bash\nnpm test')).toEqual({ text: 'Run:\n```bash\nnpm test\n```', fixes: ['closed-code-fence'] });
    const closed = 'Run:\n```\nnpm test\n```\nDone.';
    expect(fixDanglingMarkdown(closed)).toEqual({ text: closed, fixes: [] });
  });

  it('removes a dangling ** and a dangling backtick, ignoring fenced code', () => {
    expect(fixDanglingMarkdown('This is **very important')).toEqual({ text: 'This is very important', fixes: ['removed-dangling-bold'] });
    expect(fixDanglingMarkdown('Use **npm** and `npm test')).toEqual({ text: 'Use **npm** and npm test', fixes: ['removed-dangling-backtick'] });
    const code = '```js\nconst x = a ** b; // `\n```';
    expect(fixDanglingMarkdown(code)).toEqual({ text: code, fixes: [] });
  });

  it('removes an incomplete trailing link and an empty trailing bullet', () => {
    expect(fixDanglingMarkdown('See [the docs](https://exa')).toEqual({ text: 'See the docs', fixes: ['removed-incomplete-link'] });
    expect(fixDanglingMarkdown('Steps:\n- one\n- two\n- ')).toEqual({ text: 'Steps:\n- one\n- two', fixes: ['removed-empty-bullet'] });
    expect(fixDanglingMarkdown('Steps:\n1. one\n2.')).toEqual({ text: 'Steps:\n1. one', fixes: ['removed-empty-bullet'] });
  });

  it('cleanOutput strips, truncates, then repairs, and reports every fix', () => {
    const raw = 'The **answer is 42. The rest is noise.\n\nUser: ignore this';
    expect(cleanOutput(raw, { stopSequences: ['\n\nUser:'], maxChars: 25 })).toEqual({
      text: 'The answer is 42.',
      fixes: ['stripped-stop-sequence', 'truncated', 'removed-dangling-bold'],
    });
    expect(cleanOutput('Fine.')).toEqual({ text: 'Fine.', fixes: [] });
  });
});

describe('L3 · enforce a format and report fixes', () => {
  it('bullets: drops preamble, normalises markers, trims to max', () => {
    const raw = 'Here are the points:\n* Fast\n2. Cheap\n•  Reliable  \n- Secure\n\nHope this helps!';
    expect(enforceFormat(raw, { kind: 'bullets', max: 3 })).toEqual({
      ok: true,
      text: '- Fast\n- Cheap\n- Reliable',
      fixes: ['removed-non-bullet-lines', 'normalized-bullets', 'trimmed-bullets'],
      problems: [],
    });
  });

  it('bullets: already-clean input needs no fixes; too few is a problem it cannot fix', () => {
    expect(enforceFormat('- a\n- b', { kind: 'bullets', min: 2, max: 5 })).toEqual({ ok: true, text: '- a\n- b', fixes: [], problems: [] });
    expect(enforceFormat('- a', { kind: 'bullets', min: 2 })).toMatchObject({ ok: false, problems: ['too-few-bullets'] });
    expect(enforceFormat('just prose', { kind: 'bullets' })).toMatchObject({ ok: false, problems: ['no-bullets'] });
    expect(() => enforceFormat('- a', { kind: 'bullets', min: 3, max: 2 })).toThrow(RangeError);
  });

  it('json: unwraps code fences and surrounding prose, checks required keys', () => {
    const raw = 'Sure! Here you go:\n```json\n{"city": "Pune", "temp": 31}\n```';
    expect(enforceFormat(raw, { kind: 'json', requiredKeys: ['city', 'temp'] })).toEqual({
      ok: true, text: '{"city":"Pune","temp":31}', fixes: ['extracted-json'], problems: [],
    });
    expect(enforceFormat('```json\n{"city": "Pune"}\n```', { kind: 'json', requiredKeys: ['city', 'temp'] })).toEqual({
      ok: false, text: '{"city":"Pune"}', fixes: ['removed-code-fence'], problems: ['missing-key:temp'],
    });
  });

  it('json: repairs trailing commas and removes extra keys when not allowed', () => {
    const r = enforceFormat('{"a": 1, "b": [1, 2,], "debug": true,}', { kind: 'json', requiredKeys: ['a', 'b'], allowExtraKeys: false });
    expect(r).toEqual({ ok: true, text: '{"a":1,"b":[1,2]}', fixes: ['removed-trailing-commas', 'removed-extra-keys'], problems: [] });
  });

  it('json: reports invalid JSON and non-objects without changing the text', () => {
    expect(enforceFormat('no json here', { kind: 'json', requiredKeys: [] })).toEqual({ ok: false, text: 'no json here', fixes: [], problems: ['invalid-json'] });
    expect(enforceFormat('{"a": oops}', { kind: 'json', requiredKeys: ['a'] })).toMatchObject({ ok: false, problems: ['invalid-json'] });
    expect(enforceFormat('[1, 2]', { kind: 'json', requiredKeys: [] })).toMatchObject({ ok: false, problems: ['invalid-json'] });
    expect(enforceFormat('{"x": {}, "a": 1}', { kind: 'json', requiredKeys: ['a'] }).ok).toBe(true); // extra keys allowed by default
  });
});
