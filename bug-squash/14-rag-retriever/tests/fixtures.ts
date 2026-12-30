import type { Embedder, SourceDocument } from '../src/index';
import { HashEmbedder } from '../src/index';

/** An HR handbook for a Bengaluru software company. */
export function handbook(): SourceDocument[] {
  return [
    {
      id: 'leave',
      metadata: { dept: 'hr', year: 2026 },
      text:
        'Leave policy. Every employee gets 12 casual leaves and 12 sick leaves per calendar year. ' +
        'Casual leave must be applied for in the HRMS portal at least one day in advance. ' +
        'Sick leave of more than two days needs a doctor certificate. ' +
        'Earned leave is 18 days per year and up to 30 days can be carried forward to the next year.',
    },
    {
      id: 'reimbursement',
      metadata: { dept: 'finance', year: 2026 },
      text:
        'Travel and expense reimbursement. Submit bills in the expense tool within 30 days of travel. ' +
        'Cab fares within Bengaluru are reimbursed for late-night work after 9 pm. ' +
        'Hotel stays are capped at 6000 rupees per night in metro cities and 4000 rupees elsewhere. ' +
        'Meals during travel are reimbursed up to 1200 rupees per day. ' +
        'International travel needs approval from the finance controller before booking. ' +
        'Claims for travel, hotel, meals, cab, train and flight tickets are paid with the next salary. ' +
        'Lost bills need a signed declaration. Claims older than 90 days are rejected by finance.',
    },
    {
      id: 'wfh',
      metadata: { dept: 'hr', year: 2026 },
      text:
        'Work from home. Employees may work from home two days a week with manager approval. ' +
        'A one-time home office allowance of 15000 rupees is paid for a chair and a desk. ' +
        'Internet bills up to 1000 rupees a month are reimbursed.',
    },
    {
      id: 'canteen',
      metadata: { dept: 'admin', year: 2026 },
      text: 'Canteen. Lunch is free on Fridays.',
    },
    {
      id: 'laptop',
      metadata: { dept: 'it', year: 2025 },
      text:
        'Laptop policy. Every engineer gets a laptop on day one. Report a lost or stolen laptop to IT ' +
        'within 24 hours. Laptops are refreshed every four years. Do not install unlicensed software.',
    },
  ];
}

/**
 * Wraps an embedder so that each call takes a different number of microtask
 * ticks, like a real API where some requests come back faster than others.
 */
export function unevenLatency(inner: Embedder): Embedder {
  return {
    dimensions: inner.dimensions,
    async embed(text: string) {
      const ticks = (text.length * 7) % 11;
      for (let i = 0; i < ticks; i++) await Promise.resolve();
      return inner.embed(text);
    },
  };
}

export const embedder = () => new HashEmbedder(256);
