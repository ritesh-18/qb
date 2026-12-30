import { describe, it, expect } from 'vitest';
import { ModerationFilter } from '../src/index';

const terms = ['idiot', 'stupid', 'ass', 'hell', 'go to hell'];

describe('L1 · blocklist with word boundaries', () => {
  it('flags whole-word matches, case-insensitively, with positions', () => {
    const f = new ModerationFilter({ terms });
    const r = f.check('You are an IDIOT.');
    expect(r.flagged).toBe(true);
    expect(r.matches).toEqual([
      { term: 'idiot', category: 'general', severity: 'medium', start: 11, end: 16, text: 'IDIOT' },
    ]);
  });

  it('does not match inside other words (the Scunthorpe problem)', () => {
    const f = new ModerationFilter({ terms });
    for (const t of ['This class is great', 'Our assistant can assess it', 'hello shell', 'idiotic']) {
      expect(f.check(t).flagged).toBe(false);
    }
  });

  it('matches multi-word terms across any whitespace, and repeated occurrences', () => {
    const f = new ModerationFilter({ terms });
    const r = f.check('just go   to\nhell, stupid. Stupid!');
    expect(r.matches.map((m) => [m.term, m.text])).toEqual([
      ['go to hell', 'go   to\nhell'],
      ['hell', 'hell'],
      ['stupid', 'stupid'],
      ['stupid', 'Stupid'],
    ]);
  });

  it('mask replaces matched characters with *', () => {
    const f = new ModerationFilter({ terms: ['idiot'] });
    expect(f.mask('you idiot, IDIOT')).toBe('you *****, *****');
    expect(f.mask('fine text')).toBe('fine text');
  });

  it('allows clean text and rejects empty terms', () => {
    expect(new ModerationFilter({ terms }).check('Have a nice day')).toEqual({
      flagged: false, action: 'allow', maxSeverity: null, categories: [], matches: [],
    });
    expect(() => new ModerationFilter({ terms: ['  '] })).toThrow(RangeError);
  });
});

describe('L2 · obfuscation (leetspeak, spacing, stretched letters)', () => {
  const f = () => new ModerationFilter({ terms, detectObfuscation: true });

  it('is off by default', () => {
    const plain = new ModerationFilter({ terms });
    expect(plain.check('you 1d10t, i d i o t').flagged).toBe(false);
  });

  it('catches leetspeak', () => {
    expect(f().check('you 1d10t').matches.map((m) => m.text)).toEqual(['1d10t']);
    expect(f().check('st00pid? no: 5tup1d').matches.map((m) => m.term)).toEqual(['stupid']); // st00pid has o's, not u's: only 5tup1d matches
    expect(f().check('what a @$$').matches.map((m) => m.term)).toEqual(['ass']);
  });

  it('catches letters split by spaces or punctuation, reporting the whole span', () => {
    const r = f().check('you are an i d i o t and an i.d.i.o.t');
    expect(r.matches.map((m) => m.text)).toEqual(['i d i o t', 'i.d.i.o.t']);
    expect(f().mask('ok s-t-u-p-i-d ok')).toBe('ok *********** ok');
  });

  it('catches stretched letters but not ordinary double letters', () => {
    expect(f().check('so stuuuupid').flagged).toBe(true);
    expect(f().check('idiooooot').flagged).toBe(true);
    const god = new ModerationFilter({ terms: ['god'], detectObfuscation: true });
    expect(god.check('good food').flagged).toBe(false);
    expect(god.check('gooood').flagged).toBe(true);
  });

  it('still respects word boundaries after normalising', () => {
    for (const t of ['This class is great', 'Please assess it', 'hello', "she'll come", 'Mr Hellman', 'glass hole']) {
      expect(f().check(t).flagged).toBe(false);
    }
  });
});

describe('L3 · severity categories and allowlist context', () => {
  const config = () => ({
    terms: [
      { term: 'kill', category: 'violence', severity: 'high' as const },
      { term: 'shoot', category: 'violence', severity: 'medium' as const },
      { term: 'idiot', category: 'insult', severity: 'low' as const },
      'hell',
    ],
    allowlist: ['kill the process', 'photo shoot', 'shoot me an email'],
  });

  it('reports max severity, sorted categories and an action', () => {
    const f = new ModerationFilter(config());
    const r = f.check('I will kill you, idiot');
    expect(r.maxSeverity).toBe('high');
    expect(r.categories).toEqual(['insult', 'violence']);
    expect(r.action).toBe('block');
    expect(f.check('you idiot').action).toBe('flag');
    expect(f.check('what the hell').maxSeverity).toBe('medium');
  });

  it('blockAt moves the block threshold', () => {
    const f = new ModerationFilter({ ...config(), blockAt: 'low' });
    expect(f.check('you idiot').action).toBe('block');
    const g = new ModerationFilter({ ...config(), blockAt: 'medium' });
    expect(g.check('what the hell').action).toBe('block');
    expect(g.check('you idiot').action).toBe('flag');
  });

  it('ignores matches inside allowlisted phrases', () => {
    const f = new ModerationFilter(config());
    expect(f.check('How do I kill the process on port 3000?').flagged).toBe(false);
    expect(f.check('Booked a PHOTO SHOOT for Monday; shoot me an email').flagged).toBe(false);
    expect(f.mask('kill the process, then kill him')).toBe('kill the process, then **** him');
  });

  it('the allowlist only covers the phrase, not the rest of the text', () => {
    const f = new ModerationFilter({ ...config(), detectObfuscation: true });
    const r = f.check('kill the process or I will k1ll you');
    expect(r.matches.map((m) => m.text)).toEqual(['k1ll']);
    expect(r.action).toBe('block');
  });
});
