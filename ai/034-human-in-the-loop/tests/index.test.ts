import { describe, it, expect, vi } from 'vitest';
import { ApprovalWorkflow, type NodeSpec } from '../src/index';

type Refund = { amount: number; steps: string[]; refunded?: boolean; notified?: string };

const draft: NodeSpec<Refund> = { name: 'draft', run: (s) => ({ steps: [...s.steps, 'draft'] }) };
const makeRefund = () =>
  vi.fn((s: Refund) => ({ steps: [...s.steps, 'refund'], refunded: true }));
const notify: NodeSpec<Refund> = { name: 'notify', run: (s) => ({ steps: [...s.steps, 'notify'] }) };

function flow(extra: Partial<ConstructorParameters<typeof ApprovalWorkflow<Refund>>[0]> = {}) {
  const refund = makeRefund();
  const wf = new ApprovalWorkflow<Refund>({
    nodes: [draft, { name: 'refund', run: refund }, notify],
    interruptBefore: ['refund'],
    ...extra,
  });
  return { wf, refund };
}

describe('L1 · interrupt before a node, resume with approval', () => {
  it('runs until the interrupt and does not run the guarded node', async () => {
    const { wf, refund } = flow();
    const r = await wf.start('t1', { amount: 50, steps: [] });
    expect(r).toEqual({ status: 'interrupted', node: 'refund', state: { amount: 50, steps: ['draft'] } });
    expect(refund).not.toHaveBeenCalled();
    expect(wf.getPending('t1')).toMatchObject({ node: 'refund', state: { steps: ['draft'] } });
  });

  it('approve runs the node and continues to the end', async () => {
    const { wf, refund } = flow();
    await wf.start('t1', { amount: 50, steps: [] });
    const r = await wf.resume('t1', { type: 'approve' });
    expect(r).toEqual({
      status: 'done',
      state: { amount: 50, steps: ['draft', 'refund', 'notify'], refunded: true },
    });
    expect(refund).toHaveBeenCalledTimes(1);
    expect(wf.getPending('t1')).toBeUndefined();
  });

  it('threads are independent', async () => {
    const { wf } = flow();
    await wf.start('a', { amount: 1, steps: [] });
    await wf.start('b', { amount: 2, steps: [] });
    await wf.resume('b', { type: 'approve' });
    expect(wf.getPending('a')).toMatchObject({ node: 'refund' });
    expect(wf.getPending('b')).toBeUndefined();
  });

  it('errors: resume without a pending approval, double start, bad config', async () => {
    const { wf } = flow();
    await expect(wf.resume('nope', { type: 'approve' })).rejects.toThrow(/no pending/);
    await wf.start('t', { amount: 1, steps: [] });
    await expect(wf.start('t', { amount: 1, steps: [] })).rejects.toThrow(/already/);
    expect(() => new ApprovalWorkflow<Refund>({ nodes: [draft], interruptBefore: ['ghost'] })).toThrow(
      /unknown node/,
    );
    expect(() => new ApprovalWorkflow<Refund>({ nodes: [draft, draft] })).toThrow(/duplicate/);
  });

  it('a workflow with no interrupts finishes in one call', async () => {
    const wf = new ApprovalWorkflow<Refund>({ nodes: [draft, notify] });
    expect(await wf.start('t', { amount: 1, steps: [] })).toEqual({
      status: 'done',
      state: { amount: 1, steps: ['draft', 'notify'] },
    });
  });
});

describe('L2 · edit on resume, and the reject path', () => {
  it('edit merges the patch into the state before running the node', async () => {
    const { wf, refund } = flow();
    await wf.start('t', { amount: 500, steps: [] });
    const r = await wf.resume('t', { type: 'edit', patch: { amount: 100 } });
    expect(r.status).toBe('done');
    expect(r.state.amount).toBe(100);
    expect(refund.mock.calls[0]![0].amount).toBe(100);
  });

  it('reject skips the node and the rest of the workflow', async () => {
    const { wf, refund } = flow();
    await wf.start('t', { amount: 500, steps: [] });
    const r = await wf.resume('t', { type: 'reject', reason: 'too large' });
    expect(r).toEqual({ status: 'rejected', node: 'refund', reason: 'too large', state: { amount: 500, steps: ['draft'] } });
    expect(refund).not.toHaveBeenCalled();
  });

  it('reject runs the onReject node when one is given', async () => {
    const { wf } = flow({ onReject: { name: 'tell-user', run: () => ({ notified: 'declined' }) } });
    await wf.start('t', { amount: 500, steps: [] });
    const r = await wf.resume('t', { type: 'reject' });
    expect(r).toEqual({ status: 'rejected', node: 'refund', state: { amount: 500, steps: ['draft'], notified: 'declined' } });
  });

  it('several interrupts in one workflow each need their own approval', async () => {
    const wf = new ApprovalWorkflow<Refund>({
      nodes: [draft, { name: 'refund', run: makeRefund() }, notify],
      interruptBefore: ['refund', 'notify'],
    });
    await wf.start('t', { amount: 1, steps: [] });
    expect(await wf.resume('t', { type: 'approve' })).toMatchObject({ status: 'interrupted', node: 'notify' });
    expect(await wf.resume('t', { type: 'approve' })).toMatchObject({ status: 'done' });
  });

  it('the pending state returned to callers is a copy', async () => {
    const { wf } = flow();
    await wf.start('t', { amount: 1, steps: [] });
    wf.getPending('t')!.state.steps.push('hacked');
    expect(wf.getPending('t')!.state.steps).toEqual(['draft']);
  });
});

describe('L3 · timeouts and an audit trail', () => {
  it('a decision after the timeout is not applied: the request expires', async () => {
    let t = 1000;
    const { wf, refund } = flow({ now: () => t, timeoutMs: 60_000 });
    await wf.start('x', { amount: 5, steps: [] });
    t += 60_001;
    const r = await wf.resume('x', { type: 'approve', actor: 'alice' });
    expect(r).toEqual({ status: 'expired', node: 'refund', state: { amount: 5, steps: ['draft'] } });
    expect(refund).not.toHaveBeenCalled();
    expect(wf.getPending('x')).toBeUndefined();
  });

  it('exactly at the timeout the decision still counts', async () => {
    let t = 0;
    const { wf } = flow({ now: () => t, timeoutMs: 100 });
    await wf.start('x', { amount: 5, steps: [] });
    t = 100;
    expect((await wf.resume('x', { type: 'approve' })).status).toBe('done');
  });

  it('expireStale expires only overdue threads and runs the reject path', async () => {
    let t = 0;
    const onReject = vi.fn(() => ({ notified: 'expired' }));
    const { wf } = flow({ now: () => t, timeoutMs: 100, onReject: { name: 'tell', run: onReject } });
    await wf.start('old', { amount: 1, steps: [] });
    t = 50;
    await wf.start('new', { amount: 2, steps: [] });
    t = 120;
    expect(await wf.expireStale()).toEqual(['old']);
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(wf.getPending('new')).toBeDefined();
  });

  it('records who decided what, and when', async () => {
    let t = 10;
    const { wf } = flow({ now: () => t });
    await wf.start('t', { amount: 900, steps: [] });
    t = 20;
    await wf.resume('t', { type: 'edit', patch: { amount: 300 }, actor: 'bob' });
    expect(wf.audit('t')).toEqual([
      { at: 10, threadId: 't', node: 'refund', action: 'interrupt' },
      { at: 20, threadId: 't', node: 'refund', action: 'edit', actor: 'bob', patch: { amount: 300 } },
    ]);
  });

  it('audits rejections and expiries, and the trail cannot be changed from outside', async () => {
    let t = 0;
    const { wf } = flow({ now: () => t, timeoutMs: 10 });
    await wf.start('r', { amount: 1, steps: [] });
    await wf.resume('r', { type: 'reject', reason: 'fraud', actor: 'eve' });
    await wf.start('e', { amount: 1, steps: [] });
    t = 11;
    await wf.expireStale();
    expect(wf.audit('r')[1]).toMatchObject({ action: 'reject', reason: 'fraud', actor: 'eve' });
    expect(wf.audit('e').map((a) => a.action)).toEqual(['interrupt', 'expire']);
    wf.audit('r').pop();
    expect(wf.audit('r')).toHaveLength(2);
    expect(wf.audit('unknown')).toEqual([]);
  });
});
