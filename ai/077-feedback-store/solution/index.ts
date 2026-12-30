import { createHash } from 'node:crypto';

export type Rating = 'up' | 'down';

export interface ResponseRecord {
  id: string;
  promptVersion: string;
  input: string;
  output: string;
}

export interface FeedbackInput {
  responseId: string;
  userId: string;
  rating: Rating;
  comment?: string;
}

export interface VersionStats {
  promptVersion: string;
  responses: number;
  up: number;
  down: number;
  approvalRate: number | null;
}

export interface EvalCase {
  id: string;
  input: string;
  badOutputs: string[];
  comments: string[];
  promptVersions: string[];
  responseIds: string[];
  downvotes: number;
}

interface Vote {
  rating: Rating;
  comment?: string;
  at: number;
}

/** Same question asked slightly differently should become one eval case. */
export function normalizeInput(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[?.!]+$/, '')
    .trim();
}

export class FeedbackStore {
  private readonly responses = new Map<string, ResponseRecord>();
  // responseId -> userId -> latest vote
  private readonly votes = new Map<string, Map<string, Vote>>();
  private readonly emitted = new Set<string>();

  constructor(private readonly opts: { now: () => number }) {}

  // ---------- L1 ----------

  registerResponse(r: ResponseRecord): void {
    if (this.responses.has(r.id)) throw new Error(`response ${r.id} already registered`);
    this.responses.set(r.id, { ...r });
    this.votes.set(r.id, new Map());
  }

  record(f: FeedbackInput): void {
    if (f.rating !== 'up' && f.rating !== 'down') throw new TypeError(`bad rating ${String(f.rating)}`);
    const byUser = this.votes.get(f.responseId);
    if (!byUser) throw new Error(`unknown response ${f.responseId}`);
    // One vote per user per response: a changed mind replaces the old vote.
    byUser.set(f.userId, { rating: f.rating, comment: f.comment, at: this.opts.now() });
  }

  counts(responseId: string): { up: number; down: number } {
    const byUser = this.votes.get(responseId);
    if (!byUser) throw new Error(`unknown response ${responseId}`);
    return this.tally(byUser.values());
  }

  private tally(votes: Iterable<Vote>, since = -Infinity): { up: number; down: number } {
    let up = 0;
    let down = 0;
    for (const v of votes) {
      if (v.at < since) continue;
      if (v.rating === 'up') up++;
      else down++;
    }
    return { up, down };
  }

  // ---------- L2 ----------

  byPromptVersion(opts: { since?: number } = {}): VersionStats[] {
    const stats = new Map<string, VersionStats>();
    for (const r of this.responses.values()) {
      const s = stats.get(r.promptVersion) ?? {
        promptVersion: r.promptVersion,
        responses: 0,
        up: 0,
        down: 0,
        approvalRate: null,
      };
      s.responses++;
      const t = this.tally(this.votes.get(r.id)!.values(), opts.since);
      s.up += t.up;
      s.down += t.down;
      stats.set(r.promptVersion, s);
    }
    return [...stats.values()]
      .map((s) => ({ ...s, approvalRate: s.up + s.down === 0 ? null : s.up / (s.up + s.down) }))
      .sort((a, b) => (a.promptVersion < b.promptVersion ? -1 : a.promptVersion > b.promptVersion ? 1 : 0));
  }

  // ---------- L3 ----------

  /** All current eval cases: responses with more down than up votes, grouped by normalized input. */
  evalCases(): EvalCase[] {
    const groups = new Map<string, EvalCase>();
    for (const r of this.responses.values()) {
      const byUser = this.votes.get(r.id)!;
      const { up, down } = this.tally(byUser.values());
      if (down === 0 || down <= up) continue;
      const key = normalizeInput(r.input);
      let c = groups.get(key);
      if (!c) {
        c = {
          id: 'case-' + createHash('sha256').update(key).digest('hex').slice(0, 12),
          input: r.input,
          badOutputs: [],
          comments: [],
          promptVersions: [],
          responseIds: [],
          downvotes: 0,
        };
        groups.set(key, c);
      }
      c.downvotes += down;
      c.responseIds.push(r.id);
      if (!c.badOutputs.includes(r.output)) c.badOutputs.push(r.output);
      if (!c.promptVersions.includes(r.promptVersion)) c.promptVersions.push(r.promptVersion);
      for (const v of byUser.values()) {
        const comment = v.comment?.trim();
        if (v.rating === 'down' && comment && !c.comments.includes(comment)) c.comments.push(comment);
      }
    }
    for (const c of groups.values()) c.promptVersions.sort();
    return [...groups.values()].sort((a, b) => b.downvotes - a.downvotes || (a.id < b.id ? -1 : 1));
  }

  /** Only the cases not returned by an earlier call. Safe to run on a schedule. */
  createEvalCases(): EvalCase[] {
    const fresh = this.evalCases().filter((c) => !this.emitted.has(c.id));
    for (const c of fresh) this.emitted.add(c.id);
    return fresh;
  }
}
