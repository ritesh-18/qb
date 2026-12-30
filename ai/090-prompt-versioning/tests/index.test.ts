import { describe, it, expect, beforeEach } from 'vitest';
import { PromptRegistry, NotFoundError } from '../src/index';

let t: number;
let reg: PromptRegistry;
beforeEach(() => {
  t = 100;
  reg = new PromptRegistry({ now: () => t++ });
});

describe('L1 · store versions, get latest, render', () => {
  it('register creates numbered versions and extracts variables', () => {
    const v1 = reg.register('summarise', 'Summarise {{doc}} in {{ words }} words. Cite {{doc}}.', 'first');
    expect(v1).toEqual({
      name: 'summarise', version: 1, template: 'Summarise {{doc}} in {{ words }} words. Cite {{doc}}.',
      variables: ['doc', 'words'], createdAt: 100, note: 'first',
    });
    const v2 = reg.register('summarise', 'Summarise {{doc}}.');
    expect(v2.version).toBe(2);
    expect(reg.get('summarise').version).toBe(2);
    expect(reg.get('summarise', 1).template).toContain('words');
    expect(reg.list('summarise').map((v) => v.version)).toEqual([1, 2]);
  });

  it('registering the same template as the latest does not create a version', () => {
    reg.register('p', 'A');
    const again = reg.register('p', 'A');
    expect(again.version).toBe(1);
    expect(reg.list('p')).toHaveLength(1);
    reg.register('p', 'B');
    expect(reg.register('p', 'A').version).toBe(3); // same as an older version: still a new version
  });

  it('render fills variables in one pass and ignores extras', () => {
    reg.register('greet', 'Hi {{name}}, you have {{n}} items.');
    expect(reg.render('greet', { name: 'Asha', n: 3, extra: 'x' })).toBe('Hi Asha, you have 3 items.');
    expect(reg.render('greet', { name: '{{n}}', n: 1 })).toBe('Hi {{n}}, you have 1 items.');
  });

  it('render throws when a variable is missing', () => {
    reg.register('greet', 'Hi {{name}} {{city}}');
    expect(() => reg.render('greet', { name: 'A' })).toThrow(/missing variable: city/);
  });

  it('unknown prompts and versions throw NotFoundError; empty inputs throw', () => {
    expect(() => reg.get('nope')).toThrow(NotFoundError);
    reg.register('p', 'x');
    expect(() => reg.get('p', 9)).toThrow(NotFoundError);
    expect(() => reg.register(' ', 'x')).toThrow(/name/);
    expect(() => reg.register('p', '  ')).toThrow(/template/);
  });

  it('returned versions are copies', () => {
    reg.register('p', '{{a}}');
    reg.get('p').variables.push('hacked');
    expect(reg.get('p').variables).toEqual(['a']);
  });
});

describe('L2 · labels and diffs', () => {
  beforeEach(() => {
    reg.register('p', 'v1');
    reg.register('p', 'v2');
    reg.register('p', 'v3');
  });

  it('labels pin a version, and get/render resolve them', () => {
    reg.setLabel('p', 'prod', 2);
    reg.setLabel('p', 'staging', 3);
    expect(reg.get('p', 'prod').template).toBe('v2');
    expect(reg.render('p', {}, 'staging')).toBe('v3');
    expect(reg.labels('p')).toEqual({ prod: 2, staging: 3 });
    reg.register('p', 'v4');
    expect(reg.get('p', 'prod').version).toBe(2); // new versions don't move labels
  });

  it('rejects bad labels, unknown versions and unknown labels', () => {
    expect(() => reg.setLabel('p', 'latest', 1)).toThrow(/label/);
    expect(() => reg.setLabel('p', 'Prod!', 1)).toThrow(/label/);
    expect(() => reg.setLabel('p', 'prod', 7)).toThrow(NotFoundError);
    expect(() => reg.get('p', 'canary')).toThrow(NotFoundError);
  });

  it('diff shows kept, removed and added lines in order', () => {
    reg.register('q', 'You are helpful.\nBe brief.\nAnswer in English.');
    reg.register('q', 'You are helpful.\nBe detailed.\nAnswer in English.\nCite sources.');
    expect(reg.diff('q', 1, 2)).toEqual([
      { op: ' ', line: 'You are helpful.' },
      { op: '-', line: 'Be brief.' },
      { op: '+', line: 'Be detailed.' },
      { op: ' ', line: 'Answer in English.' },
      { op: '+', line: 'Cite sources.' },
    ]);
  });

  it('diff accepts labels and latest, and a version against itself is unchanged', () => {
    reg.setLabel('p', 'prod', 1);
    expect(reg.diff('p', 'prod', 'latest')).toEqual([{ op: '-', line: 'v1' }, { op: '+', line: 'v3' }]);
    expect(reg.diff('p', 2, 2)).toEqual([{ op: ' ', line: 'v2' }]);
  });
});

describe('L3 · rollback and usage stats', () => {
  beforeEach(() => {
    reg.register('p', 'v1');
    reg.register('p', 'v2');
    reg.register('p', 'v3');
  });

  it('rollback moves a label back to where it pointed before', () => {
    reg.setLabel('p', 'prod', 1);
    reg.setLabel('p', 'prod', 2);
    reg.setLabel('p', 'prod', 3);
    expect(reg.rollback('p', 'prod').version).toBe(2);
    expect(reg.rollback('p', 'prod').version).toBe(1);
    expect(reg.get('p', 'prod').version).toBe(1);
    expect(() => reg.rollback('p', 'prod')).toThrow(/no previous/);
  });

  it('setting a label to the version it already has adds no history', () => {
    reg.setLabel('p', 'prod', 2);
    reg.setLabel('p', 'prod', 2);
    expect(() => reg.rollback('p', 'prod')).toThrow(/no previous/);
  });

  it('rollback of an unknown label throws NotFoundError', () => {
    expect(() => reg.rollback('p', 'prod')).toThrow(NotFoundError);
  });

  it('stats aggregate usage per version, including versions with no calls', () => {
    reg.recordUsage('p', 2, { latencyMs: 100, tokens: 50, success: true });
    reg.recordUsage('p', 2, { latencyMs: 300, tokens: 150, success: false });
    reg.recordUsage('p', 3, { latencyMs: 80, tokens: 40, success: true });
    expect(reg.stats('p')).toEqual([
      { version: 1, calls: 0, successRate: 0, avgLatencyMs: 0, avgTokens: 0 },
      { version: 2, calls: 2, successRate: 0.5, avgLatencyMs: 200, avgTokens: 100 },
      { version: 3, calls: 1, successRate: 1, avgLatencyMs: 80, avgTokens: 40 },
    ]);
  });

  it('recordUsage validates the version and the numbers', () => {
    expect(() => reg.recordUsage('p', 9, { latencyMs: 1, tokens: 1, success: true })).toThrow(NotFoundError);
    expect(() => reg.recordUsage('p', 1, { latencyMs: -1, tokens: 1, success: true })).toThrow(RangeError);
  });
});
