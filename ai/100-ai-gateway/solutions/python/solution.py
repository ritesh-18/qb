# L1: auth looks the raw API key up in `keys` (401 / 403 on allowedModels), then routing sends
#     the request to the first provider that lists the model (404 if none, 502 if all fail).
# L2: compose() builds an onion of async middlewares, each handed a call_next() that runs the
#     rest of the chain (calling it twice is an error). Built-ins: per-key token-bucket rate limit
#     (429), retries with exponential backoff (base * 2^(attempt-1)), and a per-key response
#     cache with a TTL.
# L3: provider fallback after retries run out, per-key usage metering (tokens only for real
#     provider calls), and one structured log entry per request that never holds the raw key.
#
# GatewayError (status, code, message) is provided: raise it for every gateway failure.
import asyncio
import time




def compose(middlewares, final):  # L2
    """Onion-style composition: each middleware wraps everything after it."""

    async def handler(ctx):
        last = -1

        async def run(i):
            nonlocal last
            if i <= last:
                raise RuntimeError('next() called multiple times')
            last = i
            if i < len(middlewares):
                return await middlewares[i](ctx, lambda: run(i + 1))
            return await final(ctx)

        return await run(0)

    return handler


def _empty_usage():
    return {'requests': 0, 'cacheHits': 0, 'errors': 0, 'inputTokens': 0, 'outputTokens': 0}


def _default_now():
    return int(time.time() * 1000)


async def _default_sleep(ms):
    await asyncio.sleep(ms / 1000)


class Gateway:  # L3
    def __init__(self, opts):
        self._opts = opts
        self._now = opts.get('now') or _default_now
        self._sleep = opts.get('sleep') or _default_sleep
        retry = opts.get('retry')
        if retry is not None:
            retries = retry.get('retries')
            if not isinstance(retries, (int, float)) or not float(retries).is_integer() \
                    or retries < 0 or retry.get('baseDelayMs', 0) < 0:
                raise ValueError('invalid retry options')
        self._buckets = {}
        self._cache = {}
        self._usage = {}
        self._chain = compose(
            [self._auth, self._rate_limit, *(opts.get('middlewares') or []), self._cache_layer],
            self._route,
        )

    async def handle(self, req):
        start = self._now()
        ctx = {'req': req, 'attempts': 0}
        res, error = None, None
        try:
            res = await self._chain(ctx)
        except GatewayError as e:
            error = e
        except Exception as e:  # anything unexpected becomes a 500
            error = GatewayError(500, 'internal_error', str(e))

        key = ctx.get('key')
        if key is not None:
            u = self._usage.setdefault(key['id'], _empty_usage())
            u['requests'] += 1
            if error is not None:
                u['errors'] += 1
            elif res['cached']:
                u['cacheHits'] += 1
            else:
                u['inputTokens'] += res['usage']['inputTokens']
                u['outputTokens'] += res['usage']['outputTokens']

        # One structured line per request. Never log the raw API key or the prompt.
        entry = {
            'ts': start,
            'keyId': key['id'] if key is not None else None,
            'model': req['model'],
            'status': error.status if error is not None else 200,
            'cached': bool(res and res['cached']),
            'attempts': ctx['attempts'],
            'latencyMs': self._now() - start,
        }
        if error is not None:
            entry['code'] = error.code
        if res is not None:
            entry['provider'] = res['provider']
        log = self._opts.get('log')
        if log is not None:
            log(entry)

        if error is not None:
            raise error
        return res

    def usage(self, key_id):
        return dict(self._usage.get(key_id) or _empty_usage())

    # ---------- built-in middlewares ----------

    async def _auth(self, ctx, call_next):
        key = self._opts['keys'].get(ctx['req']['apiKey'])
        if key is None:
            raise GatewayError(401, 'invalid_key', 'invalid API key')
        ctx['key'] = key
        allowed = key.get('allowedModels')
        model = ctx['req']['model']
        if allowed is not None and model not in allowed:
            raise GatewayError(403, 'model_not_allowed', f"key {key['id']} may not use {model}")
        return await call_next()

    async def _rate_limit(self, ctx, call_next):
        key = ctx['key']
        limit = key.get('rateLimit') or self._opts.get('rateLimit')
        if limit is None:
            return await call_next()
        t = self._now()
        bucket = self._buckets.setdefault(key['id'], {'tokens': limit['capacity'], 'at': t})
        elapsed_s = (t - bucket['at']) / 1000
        bucket['tokens'] = min(limit['capacity'], bucket['tokens'] + elapsed_s * limit['refillPerSec'])
        bucket['at'] = t
        if bucket['tokens'] < 1:
            raise GatewayError(429, 'rate_limited', f"rate limit exceeded for {key['id']}")
        bucket['tokens'] -= 1
        return await call_next()

    async def _cache_layer(self, ctx, call_next):
        ttl = self._opts.get('cacheTtlMs') or 0
        if ttl <= 0:
            return await call_next()
        # Scoped per key: tenants never see each other's cached answers.
        k = (ctx['key']['id'], ctx['req']['model'], ctx['req']['prompt'], self._max_tokens(ctx))
        hit = self._cache.get(k)
        if hit is not None and hit['expires'] > self._now():
            res = hit['res']
            return {**res, 'usage': dict(res['usage']), 'cached': True}
        res = await call_next()
        self._cache[k] = {'res': res, 'expires': self._now() + ttl}
        return res

    def _max_tokens(self, ctx):
        for value in (ctx['req'].get('maxTokens'), self._opts.get('defaultMaxTokens')):
            if value is not None:
                return value
        return 256

    async def _route(self, ctx):
        """Try each provider serving the model, in order, with retries and exponential backoff."""
        model, prompt = ctx['req']['model'], ctx['req']['prompt']
        candidates = [p for p in self._opts['providers'] if model in p['models']]
        if not candidates:
            raise GatewayError(404, 'model_not_found', f'no provider serves {model}')
        retry = self._opts.get('retry') or {'retries': 0, 'baseDelayMs': 0}
        retries, base_delay = int(retry['retries']), retry['baseDelayMs']
        last_message = ''
        for provider in candidates:
            for attempt in range(retries + 1):
                if attempt > 0:
                    await self._sleep(base_delay * 2 ** (attempt - 1))
                ctx['attempts'] += 1
                try:
                    r = await provider['complete']({'model': model, 'prompt': prompt,
                                                    'maxTokens': self._max_tokens(ctx)})
                except Exception as e:
                    last_message = f"{provider['name']}: {e}"
                    continue
                return {
                    'text': r['text'],
                    'provider': provider['name'],
                    'model': model,
                    'cached': False,
                    'usage': {'inputTokens': r['inputTokens'], 'outputTokens': r['outputTokens']},
                }
        raise GatewayError(502, 'provider_error', f'all providers failed (last: {last_message})')
