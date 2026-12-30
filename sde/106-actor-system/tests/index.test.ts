import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  ActorSystem,
  AskTimeoutError,
  ActorStoppedError,
  type ActorRef,
  type LifecycleEvent,
} from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

// Lets every pending promise callback run. setImmediate fires only after the microtask queue is empty.
const flush = () => new Promise<void>((r) => setImmediate(r));

type CounterMsg = { type: 'add'; n: number } | { type: 'get'; reply: (n: number) => void } | { type: 'boom' };

function counterProps(supervisor?: { strategy: 'restart' | 'stop' | 'escalate'; maxRestarts?: number; withinMs?: number }) {
  return {
    initialState: () => 0,
    receive: async (state: number, msg: CounterMsg) => {
      if (msg.type === 'boom') throw new Error('boom');
      if (msg.type === 'get') {
        msg.reply(state);
        return state;
      }
      const read = state;
      await Promise.resolve(); // an await in the middle: a naive design would lose updates here
      return read + msg.n;
    },
    supervisor,
  };
}

const getCount = (sys: ActorSystem, ref: ActorRef<CounterMsg>) =>
  sys.ask<CounterMsg, number>(ref, (reply) => ({ type: 'get', reply }));

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · mailbox and tell', () => {
  it('processes messages in the order they were sent', async () => {
    const sys = new ActorSystem();
    const seen: string[] = [];
    const ref = sys.spawn<null, string>('logger', {
      initialState: () => null,
      receive: (s, msg) => {
        seen.push(msg);
        return s;
      },
    });
    ref.tell('a');
    ref.tell('b');
    ref.tell('c');
    await sys.idle();
    expect(seen).toEqual(['a', 'b', 'c']);
  });

  it('handles one message at a time, even when receive is async', async () => {
    const sys = new ActorSystem();
    const gates = [deferred(), deferred()];
    const log: string[] = [];
    const ref = sys.spawn<null, number>('worker', {
      initialState: () => null,
      receive: async (s, i) => {
        log.push(`start ${i}`);
        await gates[i]!.promise;
        log.push(`end ${i}`);
        return s;
      },
    });
    ref.tell(0);
    ref.tell(1);
    await flush();
    expect(log).toEqual(['start 0']);
    gates[1]!.resolve(); // releasing the second gate first must not let message 1 start
    await flush();
    expect(log).toEqual(['start 0']);
    gates[0]!.resolve();
    await sys.idle();
    expect(log).toEqual(['start 0', 'end 0', 'start 1', 'end 1']);
  });

  it('does not lose updates when 100 messages arrive at once', async () => {
    const sys = new ActorSystem();
    const ref = sys.spawn('counter', counterProps());
    for (let i = 0; i < 100; i++) ref.tell({ type: 'add', n: 1 });
    expect(await getCount(sys, ref)).toBe(100);
  });

  it('tell returns before the message is processed', () => {
    const sys = new ActorSystem();
    const receive = vi.fn((s: null) => s);
    const ref = sys.spawn<null, string>('lazy', { initialState: () => null, receive });
    ref.tell('x');
    expect(receive).not.toHaveBeenCalled();
  });

  it('rejects a duplicate actor name', () => {
    const sys = new ActorSystem();
    sys.spawn('a', counterProps());
    expect(() => sys.spawn('a', counterProps())).toThrow(/already taken/);
  });

  it('a failing message does not block the messages behind it', async () => {
    const sys = new ActorSystem();
    const ref = sys.spawn('counter', counterProps());
    ref.tell({ type: 'boom' });
    ref.tell({ type: 'add', n: 5 });
    expect(await getCount(sys, ref)).toBe(5);
  });
});

describe('L2 · ask, isolation and stopping', () => {
  it('ask resolves with the reply, after earlier messages', async () => {
    const sys = new ActorSystem();
    const ref = sys.spawn('counter', counterProps());
    ref.tell({ type: 'add', n: 2 });
    ref.tell({ type: 'add', n: 3 });
    await expect(getCount(sys, ref)).resolves.toBe(5);
  });

  it('ask rejects with AskTimeoutError when no reply comes, and ignores a late reply', async () => {
    vi.useFakeTimers();
    const sys = new ActorSystem({ askTimeoutMs: 500 });
    let lateReply: ((v: string) => void) | undefined;
    const ref = sys.spawn<null, { reply: (v: string) => void }>('silent', {
      initialState: () => null,
      receive: (s, msg) => {
        lateReply = msg.reply; // keeps the reply function but never calls it in time
        return s;
      },
    });
    const p = sys.ask<{ reply: (v: string) => void }, string>(ref, (reply) => ({ reply }));
    const check = expect(p).rejects.toThrow(AskTimeoutError);
    await vi.advanceTimersByTimeAsync(499);
    expect(lateReply).toBeDefined();
    await vi.advanceTimersByTimeAsync(1);
    await check;
    expect(() => lateReply!('too late')).not.toThrow();
  });

  it('every actor gets its own state from initialState()', async () => {
    const sys = new ActorSystem();
    type Msg = { item: string } | { reply: (items: string[]) => void };
    const props = {
      initialState: (): string[] => [],
      receive: (items: string[], msg: Msg) => {
        if ('reply' in msg) {
          msg.reply([...items]);
          return items;
        }
        items.push(msg.item);
        return items;
      },
    };
    const a = sys.spawn('a', props);
    const b = sys.spawn('b', props);
    a.tell({ item: 'x' });
    a.tell({ item: 'y' });
    b.tell({ item: 'z' });
    expect(await sys.ask<Msg, string[]>(a, (reply) => ({ reply }))).toEqual(['x', 'y']);
    expect(await sys.ask<Msg, string[]>(b, (reply) => ({ reply }))).toEqual(['z']);
  });

  it('stop() sends queued and later messages to deadLetters', async () => {
    const sys = new ActorSystem();
    const gate = deferred();
    const ref = sys.spawn<null, string>('slow', {
      initialState: () => null,
      receive: async (s) => {
        await gate.promise;
        return s;
      },
    });
    ref.tell('first');
    ref.tell('queued');
    await flush();
    sys.stop(ref);
    ref.tell('after');
    gate.resolve();
    await sys.idle();
    expect(ref.isAlive).toBe(false);
    expect(sys.deadLetters).toEqual([
      { actor: 'slow', message: 'queued' },
      { actor: 'slow', message: 'after' },
    ]);
  });

  it('ask to a stopped actor rejects at once with ActorStoppedError', async () => {
    const sys = new ActorSystem();
    const ref = sys.spawn('counter', counterProps());
    sys.stop(ref);
    await expect(getCount(sys, ref)).rejects.toThrow(ActorStoppedError);
  });

  it('a stopped name can be reused', () => {
    const sys = new ActorSystem();
    const first = sys.spawn('job', counterProps());
    sys.stop(first);
    const second = sys.spawn('job', counterProps());
    expect(second.isAlive).toBe(true);
    expect(first.isAlive).toBe(false);
  });
});

describe('L3 · supervision', () => {
  it('restart resets state, drops the failing message and keeps going', async () => {
    const events: LifecycleEvent[] = [];
    const sys = new ActorSystem({ onLifecycle: (e) => events.push(e) });
    const ref = sys.spawn('counter', counterProps({ strategy: 'restart' }));
    ref.tell({ type: 'add', n: 10 });
    ref.tell({ type: 'boom' });
    ref.tell({ type: 'add', n: 1 });
    expect(await getCount(sys, ref)).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actor: 'counter', type: 'restarted' });
    expect((events[0]!.error as Error).message).toBe('boom');
  });

  it('stops the actor when it fails more than maxRestarts times within the window', async () => {
    let now = 0;
    const events: LifecycleEvent[] = [];
    const sys = new ActorSystem({ now: () => now, onLifecycle: (e) => events.push(e) });
    const ref = sys.spawn('flaky', counterProps({ strategy: 'restart', maxRestarts: 2, withinMs: 1000 }));
    ref.tell({ type: 'boom' });
    ref.tell({ type: 'boom' });
    await sys.idle();
    expect(ref.isAlive).toBe(true);
    now = 999;
    ref.tell({ type: 'boom' });
    ref.tell({ type: 'add', n: 1 });
    await sys.idle();
    expect(ref.isAlive).toBe(false);
    expect(events.map((e) => e.type)).toEqual(['restarted', 'restarted', 'stopped']);
    expect(sys.deadLetters).toEqual([{ actor: 'flaky', message: { type: 'add', n: 1 } }]);
  });

  it('old restarts fall out of the window', async () => {
    let now = 0;
    const sys = new ActorSystem({ now: () => now });
    const ref = sys.spawn('flaky', counterProps({ strategy: 'restart', maxRestarts: 2, withinMs: 1000 }));
    ref.tell({ type: 'boom' });
    ref.tell({ type: 'boom' });
    await sys.idle();
    now = 1000;
    ref.tell({ type: 'boom' });
    await sys.idle();
    expect(ref.isAlive).toBe(true);
  });

  it('the stop strategy stops the actor on its first failure', async () => {
    const sys = new ActorSystem();
    const ref = sys.spawn('fragile', counterProps({ strategy: 'stop' }));
    ref.tell({ type: 'boom' });
    ref.tell({ type: 'add', n: 1 });
    await sys.idle();
    expect(ref.isAlive).toBe(false);
    expect(sys.deadLetters).toHaveLength(1);
  });

  it('escalate stops the child and applies the parent strategy to the parent', async () => {
    const events: LifecycleEvent[] = [];
    const sys = new ActorSystem({ onLifecycle: (e) => events.push(e) });
    let child: ActorRef<CounterMsg> | undefined;
    type ParentMsg = 'spawn' | 'inc' | { reply: (n: number) => void };
    const parent = sys.spawn<number, ParentMsg>('parent', {
      initialState: () => 0,
      receive: (n, msg, ctx) => {
        if (msg === 'spawn') {
          child = ctx.spawn('child', counterProps({ strategy: 'escalate' }));
          return n;
        }
        if (msg === 'inc') return n + 1;
        msg.reply(n);
        return n;
      },
      supervisor: { strategy: 'restart' },
    });
    parent.tell('spawn');
    parent.tell('inc');
    parent.tell('inc');
    await sys.idle();
    child!.tell({ type: 'boom' });
    await sys.idle();
    expect(child!.isAlive).toBe(false);
    expect(parent.isAlive).toBe(true);
    expect(await sys.ask<ParentMsg, number>(parent, (reply) => ({ reply }))).toBe(0);
    expect(events.map((e) => `${e.actor}:${e.type}`)).toEqual(['child:escalated', 'child:stopped', 'parent:restarted']);
  });

  it('stopping a parent stops its children', async () => {
    const sys = new ActorSystem();
    let child: ActorRef<CounterMsg> | undefined;
    const parent = sys.spawn<null, 'spawn'>('parent', {
      initialState: () => null,
      receive: (s, _msg, ctx) => {
        child = ctx.spawn('child', counterProps());
        return s;
      },
    });
    parent.tell('spawn');
    await sys.idle();
    expect(child!.isAlive).toBe(true);
    sys.stop(parent);
    expect(child!.isAlive).toBe(false);
  });
});
