import { describe, it, expect } from 'vitest';
import { EventLoop, NodeEventLoop, StarvationError } from '../src/index';

describe('L1 · task queue and microtask queue', () => {
  it('runs the main script synchronously and returns the output', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.log('a');
      loop.log('b');
    });
    expect(out).toEqual(['a', 'b']);
    expect(loop.output).toBe(out);
  });

  it('microtasks run before the next task', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.log('script start');
      loop.queueTask(() => loop.log('task'));
      loop.queueMicrotask(() => loop.log('micro'));
      loop.log('script end');
    });
    expect(out).toEqual(['script start', 'script end', 'micro', 'task']);
  });

  it('drains microtasks after every task, not after all tasks', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.queueTask(() => {
        loop.log('t1');
        loop.queueMicrotask(() => loop.log('m1'));
      });
      loop.queueTask(() => loop.log('t2'));
    });
    expect(out).toEqual(['t1', 'm1', 't2']);
  });

  it('a task queued from a microtask goes behind tasks already queued', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.queueTask(() => loop.log('t1'));
      loop.queueMicrotask(() => loop.queueTask(() => loop.log('t-from-micro')));
      loop.queueTask(() => loop.log('t2'));
    });
    expect(out).toEqual(['t1', 't2', 't-from-micro']);
  });

  it('an empty program gives no output, and run() works only once', () => {
    const loop = new EventLoop();
    expect(loop.run(() => {})).toEqual([]);
    expect(() => loop.run(() => {})).toThrow(/once/);
  });
});

describe('L2 · timers and nested microtasks', () => {
  it('fires timers by due time, then by insertion order, advancing virtual time', () => {
    const loop = new EventLoop();
    const at = (name: string) => () => loop.log(`${name}@${loop.now}`);
    const out = loop.run(() => {
      loop.setTimeout(at('c'), 10);
      loop.setTimeout(at('a'), 0);
      loop.setTimeout(at('b'), 0);
      loop.setTimeout(at('d'), 5);
    });
    expect(out).toEqual(['a@0', 'b@0', 'd@5', 'c@10']);
    expect(loop.now).toBe(10);
  });

  it('queued tasks run before timers, even timers that are already due', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.setTimeout(() => loop.log('timeout 0'));
      loop.queueTask(() => loop.log('task'));
    });
    expect(out).toEqual(['task', 'timeout 0']);
  });

  it('microtasks queued inside microtasks run before the next timer', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.setTimeout(() => loop.log('timer'));
      loop.queueMicrotask(() => {
        loop.log('m1');
        loop.queueMicrotask(() => {
          loop.log('m2');
          loop.queueMicrotask(() => loop.log('m3'));
        });
      });
    });
    expect(out).toEqual(['m1', 'm2', 'm3', 'timer']);
  });

  it('clearTimeout cancels a timer, even one due at the same moment as the caller', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      const never = loop.setTimeout(() => loop.log('never'), 50);
      let second = 0;
      loop.setTimeout(() => {
        loop.log('first');
        loop.clearTimeout(second);
      }, 10);
      second = loop.setTimeout(() => loop.log('second'), 10);
      loop.clearTimeout(never);
      loop.clearTimeout(9999); // unknown ids are ignored
    });
    expect(out).toEqual(['first']);
  });

  it('setTimeout(0) inside a timer runs after other timers due now, before later ones', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.setTimeout(() => {
        loop.log('A');
        loop.setTimeout(() => loop.log(`nested@${loop.now}`), 0);
      }, 5);
      loop.setTimeout(() => loop.log('B'), 5);
      loop.setTimeout(() => loop.log('C'), 6);
    });
    expect(out).toEqual(['A', 'B', 'nested@5', 'C']);
  });

  it('solves the classic ordering puzzle', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.log('1');
      loop.setTimeout(() => {
        loop.log('2');
        loop.queueMicrotask(() => loop.log('3'));
      }, 0);
      loop.setTimeout(() => loop.log('4'), 0);
      loop.queueMicrotask(() => {
        loop.log('5');
        loop.queueTask(() => loop.log('6'));
      });
      loop.log('7');
    });
    expect(out).toEqual(['1', '7', '5', '6', '2', '3', '4']);
  });

  it('treats negative and NaN delays as 0', () => {
    const loop = new EventLoop();
    const out = loop.run(() => {
      loop.setTimeout(() => loop.log('late'), 1);
      loop.setTimeout(() => loop.log(`neg@${loop.now}`), -50);
      loop.setTimeout(() => loop.log(`nan@${loop.now}`), Number.NaN);
    });
    expect(out).toEqual(['neg@0', 'nan@0', 'late']);
  });
});

describe('L3 · nextTick, Node phases and starvation', () => {
  it('nextTick runs before promise microtasks; ticks queued by microtasks wait for the microtask queue', () => {
    const loop = new NodeEventLoop();
    const out = loop.run(() => {
      loop.queueMicrotask(() => {
        loop.log('p1');
        loop.nextTick(() => loop.log('tick from p1'));
        loop.queueMicrotask(() => loop.log('p2'));
      });
      loop.nextTick(() => {
        loop.log('t1');
        loop.nextTick(() => loop.log('t2'));
      });
    });
    expect(out).toEqual(['t1', 't2', 'p1', 'p2', 'tick from p1']);
  });

  it('inside an I/O callback, setImmediate always beats setTimeout(0)', () => {
    const loop = new NodeEventLoop();
    const out = loop.run(() => {
      loop.addIO(() => {
        loop.setTimeout(() => loop.log('timeout'), 0);
        loop.setImmediate(() => loop.log('immediate'));
      }, 3);
    });
    expect(out).toEqual(['immediate', 'timeout']);
  });

  it('runs phases in order: timers, then poll (I/O), then check', () => {
    const loop = new NodeEventLoop();
    const at = (name: string) => loop.log(`${name}@${loop.now}`);
    const out = loop.run(() => {
      loop.addIO(() => {
        at('io');
        loop.setImmediate(() => at('immediate'));
        loop.setTimeout(() => at('timer2'), 0);
      }, 5);
      loop.setTimeout(() => at('timer1'), 5);
    });
    expect(out).toEqual(['timer1@5', 'io@5', 'immediate@5', 'timer2@6']);
  });

  it('setTimeout(fn, 0) is really 1 ms, so a main-script setImmediate runs first', () => {
    const loop = new NodeEventLoop();
    const out = loop.run(() => {
      loop.setTimeout(() => loop.log(`zero@${loop.now}`), 0);
      loop.setTimeout(() => loop.log(`one@${loop.now}`), 1);
      loop.setImmediate(() => loop.log(`immediate@${loop.now}`));
    });
    expect(out).toEqual(['immediate@0', 'zero@1', 'one@1']);
  });

  it('drains ticks and microtasks between callbacks of the same phase', () => {
    const loop = new NodeEventLoop();
    const out = loop.run(() => {
      loop.setTimeout(() => {
        loop.log('T1');
        loop.queueMicrotask(() => loop.log('micro'));
        loop.nextTick(() => loop.log('tick'));
      }, 2);
      loop.setTimeout(() => loop.log('T2'), 2);
    });
    expect(out).toEqual(['T1', 'tick', 'micro', 'T2']);
  });

  it('runs I/O callbacks by completion time, then by insertion order', () => {
    const loop = new NodeEventLoop();
    const out = loop.run(() => {
      loop.addIO(() => loop.log('slow'), 20);
      loop.addIO(() => loop.log('fast-1'), 5);
      loop.addIO(() => loop.log('fast-2'), 5);
    });
    expect(out).toEqual(['fast-1', 'fast-2', 'slow']);
  });

  it('a microtask flood throws StarvationError instead of hanging', () => {
    const loop = new EventLoop({ microtaskLimit: 100 });
    const flood = () => loop.queueMicrotask(flood);
    expect(() =>
      loop.run(() => {
        loop.setTimeout(() => loop.log('never runs'));
        flood();
      }),
    ).toThrow(StarvationError);
    expect(loop.output).toEqual([]);
  });

  it('recursive nextTick starves Node too, with the default limit', () => {
    const loop = new NodeEventLoop();
    let n = 0;
    const spin = () => {
      n++;
      loop.nextTick(spin);
    };
    expect(() => loop.run(() => loop.nextTick(spin))).toThrow(/10000 microtasks/);
    expect(n).toBe(10_000);
  });
});
