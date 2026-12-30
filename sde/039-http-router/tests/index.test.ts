import { describe, it, expect } from 'vitest';
import { Router, parseQuery } from '../src/index';

describe('L1 · static routes by method', () => {
  it('matches a static route for the right method', () => {
    const r = new Router<string>();
    r.add('GET', '/health', 'health');
    r.add('GET', '/users', 'listUsers');
    r.add('POST', '/users', 'createUser');
    expect(r.match('GET', '/users')).toMatchObject({ status: 200, handler: 'listUsers', params: {} });
    expect(r.match('POST', '/users')).toMatchObject({ status: 200, handler: 'createUser' });
    expect(r.match('GET', '/health')).toMatchObject({ handler: 'health' });
  });

  it('methods are case-insensitive, paths are case-sensitive', () => {
    const r = new Router<string>();
    r.add('get', '/About', 'about');
    expect(r.match('GET', '/About')).toMatchObject({ status: 200, handler: 'about' });
    expect(r.match('GET', '/about')).toEqual({ status: 404 });
  });

  it('ignores trailing and repeated slashes, and handles the root', () => {
    const r = new Router<string>();
    r.add('GET', '/', 'root');
    r.add('GET', '/a/b/', 'ab');
    expect(r.match('GET', '/')).toMatchObject({ handler: 'root' });
    expect(r.match('GET', '/a/b')).toMatchObject({ handler: 'ab' });
    expect(r.match('GET', '/a//b/')).toMatchObject({ handler: 'ab' });
  });

  it('returns 404 for unknown paths, including prefixes of known paths', () => {
    const r = new Router<string>();
    r.add('GET', '/api/v1/users', 'users');
    expect(r.match('GET', '/api/v1')).toEqual({ status: 404 });
    expect(r.match('GET', '/api/v1/users/extra')).toEqual({ status: 404 });
  });

  it('rejects duplicates and paths without a leading slash', () => {
    const r = new Router<string>();
    r.add('GET', '/x', 'x');
    expect(() => r.add('GET', '/x/', 'again')).toThrow(/duplicate/);
    expect(() => r.add('GET', 'x', 'bad')).toThrow(/must start with/);
    expect(() => r.add('POST', '/x', 'ok')).not.toThrow();
  });
});

describe('L2 · params, wildcards, 404 vs 405', () => {
  it('captures named params, URL-decoded', () => {
    const r = new Router<string>();
    r.add('GET', '/users/:id', 'getUser');
    r.add('GET', '/users/:userId/orders/:orderId', 'getOrder');
    expect(r.match('GET', '/users/42')).toMatchObject({ handler: 'getUser', params: { id: '42' } });
    expect(r.match('GET', '/users/7/orders/a%20b')).toMatchObject({
      handler: 'getOrder',
      params: { userId: '7', orderId: 'a b' },
    });
    expect(r.match('GET', '/users')).toEqual({ status: 404 });
  });

  it('wildcard captures the rest of the path (at least one segment)', () => {
    const r = new Router<string>();
    r.add('GET', '/static/*', 'files');
    expect(r.match('GET', '/static/css/app.css')).toMatchObject({ handler: 'files', params: { '*': 'css/app.css' } });
    expect(r.match('GET', '/static/logo.png')).toMatchObject({ params: { '*': 'logo.png' } });
    expect(r.match('GET', '/static')).toEqual({ status: 404 });
  });

  it('405 lists the allowed methods when the path exists for other methods', () => {
    const r = new Router<string>();
    r.add('GET', '/items/:id', 'get');
    r.add('DELETE', '/items/:id', 'del');
    r.add('PUT', '/items/:id', 'put');
    expect(r.match('POST', '/items/1')).toEqual({ status: 405, allowed: ['DELETE', 'GET', 'PUT'] });
    expect(r.match('POST', '/nothing')).toEqual({ status: 404 });
  });

  it('different param names at the same position are fine across routes', () => {
    const r = new Router<string>();
    r.add('GET', '/p/:id', 'byId');
    r.add('GET', '/p/:slug/comments', 'comments');
    expect(r.match('GET', '/p/9')).toMatchObject({ params: { id: '9' } });
    expect(r.match('GET', '/p/hello/comments')).toMatchObject({ params: { slug: 'hello' } });
  });

  it('rejects bad patterns', () => {
    const r = new Router<string>();
    expect(() => r.add('GET', '/a/*/b', 'x')).toThrow(/wildcard/);
    expect(() => r.add('GET', '/a/:', 'x')).toThrow(/parameter/);
    expect(() => r.add('GET', '/a/:id/b/:id', 'x')).toThrow(/duplicate parameter/);
  });
});

describe('L3 · priority, backtracking, query parsing, speed', () => {
  it('static beats param, and param beats wildcard', () => {
    const r = new Router<string>();
    r.add('GET', '/users/*', 'wild');
    r.add('GET', '/users/:id', 'param');
    r.add('GET', '/users/me', 'static');
    expect(r.match('GET', '/users/me')).toMatchObject({ handler: 'static' });
    expect(r.match('GET', '/users/42')).toMatchObject({ handler: 'param' });
    expect(r.match('GET', '/users/42/x')).toMatchObject({ handler: 'wild', params: { '*': '42/x' } });
  });

  it('backtracks when the more specific branch fails deeper down', () => {
    const r = new Router<string>();
    r.add('GET', '/users/me/settings', 'mySettings');
    r.add('GET', '/users/:id/posts', 'posts');
    expect(r.match('GET', '/users/me/posts')).toMatchObject({ handler: 'posts', params: { id: 'me' } });
    expect(r.match('GET', '/users/me/settings')).toMatchObject({ handler: 'mySettings' });
  });

  it('falls back to a less specific route that has the requested method', () => {
    const r = new Router<string>();
    r.add('GET', '/files/readme', 'readme');
    r.add('DELETE', '/files/:name', 'deleteFile');
    expect(r.match('DELETE', '/files/readme')).toMatchObject({ handler: 'deleteFile', params: { name: 'readme' } });
    expect(r.match('PATCH', '/files/readme')).toEqual({ status: 405, allowed: ['DELETE', 'GET'] });
  });

  it('parses the query string: decoding, "+", repeated keys, empty values', () => {
    expect(parseQuery('q=hello+world&tag=a&tag=b&flag&x=%2F&&empty=')).toEqual({
      q: 'hello world',
      tag: ['a', 'b'],
      flag: '',
      x: '/',
      empty: '',
    });
    const r = new Router<string>();
    r.add('GET', '/search', 'search');
    expect(r.match('GET', '/search?q=tea&page=2#top')).toEqual({
      status: 200,
      handler: 'search',
      params: {},
      query: { q: 'tea', page: '2' },
    });
  });

  it('matches 100k requests against 1,000 routes quickly', () => {
    const r = new Router<number>();
    for (let i = 0; i < 1000; i++) r.add('GET', `/svc${i}/items/:id/detail`, i);
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) {
      const res = r.match('GET', `/svc${i % 1000}/items/${i}/detail`);
      if (res.status !== 200 || res.handler !== i % 1000) throw new Error('wrong match');
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
