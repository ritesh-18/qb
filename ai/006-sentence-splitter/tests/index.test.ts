import { describe, it, expect } from 'vitest';
import { splitSentences, SentenceSplitter } from '../src/index';

describe('L1 · split on . ! ?', () => {
  it('splits simple sentences and trims them', () => {
    expect(splitSentences('Hello world. How are you? I am fine!')).toEqual([
      'Hello world.', 'How are you?', 'I am fine!',
    ]);
  });

  it('keeps runs of terminators together', () => {
    expect(splitSentences('Really?! Yes... Okay.')).toEqual(['Really?!', 'Yes...', 'Okay.']);
  });

  it('keeps the last sentence even without a terminator', () => {
    expect(splitSentences('First one. And a fragment')).toEqual(['First one.', 'And a fragment']);
  });

  it('handles newlines and extra spaces, and empty input', () => {
    expect(splitSentences('  One.\n\nTwo.   Three.  ')).toEqual(['One.', 'Two.', 'Three.']);
    expect(splitSentences('')).toEqual([]);
    expect(splitSentences('   \n ')).toEqual([]);
  });
});

describe('L2 · abbreviations, decimals and quotes', () => {
  it('does not split after common abbreviations', () => {
    expect(splitSentences('Dr. Smith arrived. He was late.')).toEqual(['Dr. Smith arrived.', 'He was late.']);
    expect(splitSentences('I met Mr. Brown and Mrs. Green today.')).toHaveLength(1);
    expect(splitSentences('Use a tool, e.g. A hammer. Done.')).toEqual(['Use a tool, e.g. A hammer.', 'Done.']);
  });

  it('does not split inside numbers, URLs or initials', () => {
    expect(splitSentences('The price is 3.50 dollars. Buy now.')).toEqual(['The price is 3.50 dollars.', 'Buy now.']);
    expect(splitSentences('Visit example.com today. Thanks!')).toHaveLength(2);
    expect(splitSentences('J. K. Rowling wrote it. Then more.')).toEqual(['J. K. Rowling wrote it.', 'Then more.']);
  });

  it('keeps closing quotes and brackets with the sentence', () => {
    expect(splitSentences('He said "Stop." Then he left.')).toEqual(['He said "Stop."', 'Then he left.']);
    expect(splitSentences('(This is aside.) Back again.')).toEqual(['(This is aside.)', 'Back again.']);
  });

  it('does not split when the next word starts lowercase', () => {
    expect(splitSentences('Wait... what is that? A bird.')).toEqual(['Wait... what is that?', 'A bird.']);
  });

  it('accepts a custom abbreviation list (case-insensitive)', () => {
    const s = new SentenceSplitter({ abbreviations: ['Approx.'] });
    expect(s.split('It is approx. Ten miles. Go.')).toEqual(['It is approx. Ten miles.', 'Go.']);
    expect(s.split('Dr. Who. Yes.')).toEqual(['Dr.', 'Who.', 'Yes.']); // Dr. not in this list
    expect(splitSentences('It is approx. Ten miles.')).toHaveLength(2); // not in the default list
  });
});

describe('L3 · Hindi, CJK and offsets', () => {
  it('splits Hindi on the danda', () => {
    expect(splitSentences('मैं घर जा रहा हूँ। तुम कहाँ हो? ठीक है॥')).toEqual([
      'मैं घर जा रहा हूँ।', 'तुम कहाँ हो?', 'ठीक है॥',
    ]);
  });

  it('danda and CJK terminators split even without a following space', () => {
    expect(splitSentences('पहला।दूसरा।')).toEqual(['पहला।', 'दूसरा।']);
    expect(splitSentences('你好。今天天气很好！我们走吧？')).toEqual(['你好。', '今天天气很好！', '我们走吧？']);
  });

  it('handles mixed scripts in one text', () => {
    expect(splitSentences('Hello there. नमस्ते दोस्त। 你好。 Bye!')).toEqual([
      'Hello there.', 'नमस्ते दोस्त।', '你好。', 'Bye!',
    ]);
  });

  it('offsets point back into the original text', () => {
    const text = '  First one.  नमस्ते।\n"Quoted!" Last';
    const spans = new SentenceSplitter().splitWithOffsets(text);
    expect(spans.map((s) => s.text)).toEqual(['First one.', 'नमस्ते।', '"Quoted!"', 'Last']);
    for (const s of spans) expect(text.slice(s.start, s.end)).toBe(s.text);
    expect(spans[0]).toEqual({ text: 'First one.', start: 2, end: 12 });
  });

  it('offsets are correct after emoji (UTF-16 indexes)', () => {
    const text = 'Hi 👋. Bye.';
    const spans = new SentenceSplitter().splitWithOffsets(text);
    expect(spans[1]).toEqual({ text: 'Bye.', start: 7, end: 11 });
  });
});
