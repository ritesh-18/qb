# Approach
# L1: walk the text by code point (Python str iterates code points) and add a weight
#     per character: ASCII 0.25, CJK/emoji 1, anything else 0.5; round up. The word
#     estimate is ceil(words * 1.3); 'max' takes the larger.
# L2: TokenBudget looks up the model, applies the safety margin (with an epsilon so
#     50 * 1.1 rounds to 55), and reports output-limit / context / ok.
# L3: cached input is a subset of input and billed at the cached rate; cheapest_fitting
#     scans models in table order and keeps the first strictly cheaper one.

_CJK_RANGES = [(0x3040, 0x30FF), (0x3400, 0x4DBF), (0x4E00, 0x9FFF), (0xAC00, 0xD7AF)]
# The standard library has no \p{Extended_Pictographic}; these ranges cover it closely.
_PICTO_RANGES = [
    (0x00A9, 0x00A9), (0x00AE, 0x00AE), (0x203C, 0x203C), (0x2049, 0x2049),
    (0x2122, 0x2122), (0x2139, 0x2139), (0x2194, 0x21AA), (0x231A, 0x23FF),
    (0x24C2, 0x24C2), (0x25AA, 0x27BF), (0x2934, 0x2935), (0x2B05, 0x2B55),
    (0x3030, 0x3030), (0x303D, 0x303D), (0x3297, 0x3299), (0x1F000, 0x1FAFF),
    (0x1FC00, 0x1FFFD),
]


def _in_ranges(cp: int, ranges) -> bool:
    return any(lo <= cp <= hi for lo, hi in ranges)


def _weight(ch: str) -> float:
    cp = ord(ch)
    if cp <= 0x7F:
        return 0.25
    if _in_ranges(cp, _CJK_RANGES) or _in_ranges(cp, _PICTO_RANGES):
        return 1.0
    return 0.5


def count_words(text: str) -> int:
    return len(text.split())


def estimate_tokens(text: str, method: str = 'max') -> int:
    chars = math.ceil(sum(_weight(ch) for ch in text))
    words = math.ceil(count_words(text) * 1.3)
    if method == 'chars':
        return chars
    if method == 'words':
        return words
    return max(chars, words)


class TokenBudget:
    def __init__(self, models: Dict[str, dict], opts: dict = None):
        opts = opts or {}
        margin = opts.get('safetyMargin')
        margin = 0 if margin is None else margin
        if not 0 <= margin < 1:
            raise ValueError('safetyMargin must be in [0, 1)')
        self._models = models
        self._estimate = opts.get('estimate') or estimate_tokens
        self._margin = margin

    def _model(self, name: str) -> dict:
        m = self._models.get(name)
        if m is None:
            raise Exception(f'unknown model: {name}')
        return m

    def prompt_tokens(self, prompt: str) -> int:
        # 50 * 1.1 == 55.000000000000007; the epsilon stops ceil turning it into 56.
        return math.ceil(self._estimate(prompt) * (1 + self._margin) - 1e-9)

    def check(self, model: str, prompt: str, max_output_tokens: float) -> dict:
        m = self._model(model)
        if max_output_tokens < 0 or max_output_tokens != int(max_output_tokens):
            raise ValueError('maxOutputTokens must be a non-negative integer')
        max_output_tokens = int(max_output_tokens)
        prompt_tokens = self.prompt_tokens(prompt)
        total = prompt_tokens + max_output_tokens
        remaining = m['contextWindow'] - total
        limit = m.get('maxOutputTokens')
        if limit is not None and max_output_tokens > limit:
            reason = 'output-limit'
        elif remaining < 0:
            reason = 'context'
        else:
            reason = 'ok'
        return {'fits': reason == 'ok', 'reason': reason, 'promptTokens': prompt_tokens,
                'outputTokens': max_output_tokens, 'total': total, 'remaining': remaining}

    def max_prompt_tokens(self, model: str, max_output_tokens: int) -> int:
        return max(0, self._model(model)['contextWindow'] - max_output_tokens)

    def cost(self, model: str, usage: dict) -> dict:
        m = self._model(model)
        inp, out = usage['inputTokens'], usage['outputTokens']
        cached = usage.get('cachedInputTokens') or 0
        if inp < 0 or out < 0 or cached < 0:
            raise ValueError('token counts must be >= 0')
        if cached > inp:
            raise ValueError('cachedInputTokens cannot exceed inputTokens')
        cached_price = m.get('cachedInputPer1M')
        if cached_price is None:
            cached_price = m['inputPer1M']
        input_cost = (inp - cached) * m['inputPer1M'] / 1e6
        cached_cost = cached * cached_price / 1e6
        output_cost = out * m['outputPer1M'] / 1e6
        return {'input': input_cost, 'cachedInput': cached_cost, 'output': output_cost,
                'total': input_cost + cached_cost + output_cost}

    def worst_case_cost(self, model: str, prompt: str, max_output_tokens: int) -> float:
        usage = {'inputTokens': self.prompt_tokens(prompt), 'outputTokens': max_output_tokens}
        return self.cost(model, usage)['total']

    def cheapest_fitting(self, prompt: str, max_output_tokens: int) -> Optional[str]:
        best, best_cost = None, math.inf
        for name in self._models:
            if not self.check(name, prompt, max_output_tokens)['fits']:
                continue
            c = self.worst_case_cost(name, prompt, max_output_tokens)
            if c < best_cost:  # strict < keeps the first model on ties
                best, best_cost = name, c
        return best
