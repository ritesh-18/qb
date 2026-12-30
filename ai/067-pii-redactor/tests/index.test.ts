import { describe, it, expect, beforeEach } from 'vitest';
import { redact, detect, luhnValid, PiiVault } from '../src/index';

describe('L1 · redact emails and phones', () => {
  it('redacts emails, including dots, plus signs and multi-part domains', () => {
    const r = redact('Mail riya.sharma+orders@mail.example.co.in or a@b.io today');
    expect(r.text).toBe('Mail [EMAIL] or [EMAIL] today');
    expect(r.found.map((f) => f.value)).toEqual(['riya.sharma+orders@mail.example.co.in', 'a@b.io']);
  });

  it('redacts Indian mobile numbers in common formats', () => {
    const r = redact('Call +91 98765 43210, 09876543210, 9876543210 or 98765-43210.');
    expect(r.text).toBe('Call [PHONE], [PHONE], [PHONE] or [PHONE].');
    expect(r.found.every((f) => f.type === 'PHONE')).toBe(true);
  });

  it('reports positions in the original text, sorted by start', () => {
    const text = 'x 9876543210 y me@ex.com';
    const { found } = redact(text);
    expect(found).toEqual([
      { type: 'PHONE', value: '9876543210', start: 2, end: 12 },
      { type: 'EMAIL', value: 'me@ex.com', start: 15, end: 24 },
    ]);
    for (const f of found) expect(text.slice(f.start, f.end)).toBe(f.value);
  });

  it('leaves non-PII numbers and text alone', () => {
    const text = 'Order 12345 shipped on 2024-03-15; pincode 560001; not-an-email@; 5876543210';
    expect(redact(text)).toEqual({ text, found: [] });
    expect(redact('')).toEqual({ text: '', found: [] });
  });
});

describe('L2 · PAN, Aadhaar-like numbers and cards with Luhn', () => {
  it('luhnValid checks the Luhn checksum and ignores spaces and hyphens', () => {
    expect(luhnValid('4111111111111111')).toBe(true);
    expect(luhnValid('4111-1111-1111-1111')).toBe(true);
    expect(luhnValid('79927398713')).toBe(true);
    expect(luhnValid('4111111111111112')).toBe(false);
    expect(luhnValid('')).toBe(false);
    expect(luhnValid('4111a111')).toBe(false);
  });

  it('redacts a card only when the Luhn check passes', () => {
    expect(redact('card 4111 1111 1111 1111 ok').text).toBe('card [CARD] ok');
    expect(redact('card 4111 1111 1111 1112 ok').text).toBe('card 4111 1111 1111 1112 ok');
  });

  it('redacts PAN and Aadhaar-like numbers', () => {
    expect(redact('PAN ABCPE1234F, aadhaar 2345 6789 0123').text).toBe('PAN [PAN], aadhaar [AADHAAR]');
    expect(redact('id 234567890123').text).toBe('id [AADHAAR]');
    // starts with 1, mixed separators, lowercase PAN: not matched
    expect(redact('1234 5678 9012 | 2345-6789 0123 | abcpe1234f').found).toEqual([]);
  });

  it('does not see an Aadhaar inside a longer digit run', () => {
    // 16 digits failing Luhn: neither a card nor the first 12 digits as Aadhaar
    expect(redact('ref 2345 6789 0123 4567').found).toEqual([]);
  });

  it('resolves overlaps by priority and can limit types', () => {
    const r = redact('pay 9876543210@pay.example.com');
    expect(r.found.map((f) => f.type)).toEqual(['EMAIL']);
    expect(redact('me@ex.com 9876543210', { types: ['PHONE'] }).text).toBe('me@ex.com [PHONE]');
    expect(detect('ABCPE1234F', ['EMAIL'])).toEqual([]);
  });
});

describe('L3 · reversible tokenisation', () => {
  let vault: PiiVault;
  beforeEach(() => {
    vault = new PiiVault();
  });

  it('replaces values with numbered tokens and restores them', () => {
    const masked = vault.tokenize('Email asha@ex.com, phone 9876543210, alt bob@ex.com');
    expect(masked).toBe('Email <EMAIL_1>, phone <PHONE_1>, alt <EMAIL_2>');
    expect(vault.restore(masked)).toBe('Email asha@ex.com, phone 9876543210, alt bob@ex.com');
    expect(vault.size).toBe(3);
  });

  it('gives the same token to the same value, across calls and spellings', () => {
    const a = vault.tokenize('ASHA@EX.COM called from +91 98765 43210');
    const b = vault.tokenize('asha@ex.com, 9876543210');
    expect(a).toBe('<EMAIL_1> called from <PHONE_1>');
    expect(b).toBe('<EMAIL_1>, <PHONE_1>');
    // the first spelling seen is what comes back
    expect(vault.restore('<EMAIL_1>')).toBe('ASHA@EX.COM');
  });

  it('restores an LLM reply that reorders and repeats tokens, leaving unknown tokens', () => {
    vault.tokenize('a@x.com and b@x.com');
    const reply = 'Sure. Forwarding from <EMAIL_2> to <EMAIL_1>; cc <EMAIL_2>. Ignore <EMAIL_9> and <EMAIL_1';
    expect(vault.restore(reply)).toBe('Sure. Forwarding from b@x.com to a@x.com; cc b@x.com. Ignore <EMAIL_9> and <EMAIL_1');
  });

  it('does not confuse <EMAIL_1> with <EMAIL_10>', () => {
    const emails = Array.from({ length: 10 }, (_, i) => `user${i + 1}@ex.com`);
    vault.tokenize(emails.join(' '));
    expect(vault.restore('<EMAIL_10> <EMAIL_1>')).toBe('user10@ex.com user1@ex.com');
  });

  it('exposes mappings and can be cleared', () => {
    vault.tokenize('PAN ABCPE1234F card 4111111111111111');
    expect(vault.mappings()).toEqual([
      { token: '<PAN_1>', type: 'PAN', value: 'ABCPE1234F' },
      { token: '<CARD_1>', type: 'CARD', value: '4111111111111111' },
    ]);
    vault.clear();
    expect(vault.size).toBe(0);
    expect(vault.restore('<PAN_1>')).toBe('<PAN_1>');
    expect(vault.tokenize('XYZAB9999Z')).toBe('<PAN_1>');
  });
});
