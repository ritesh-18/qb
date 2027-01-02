# Approach
# L1: rules are checked in order; a rule matches when its length bounds hold and (if it has
#     keywords) one keyword's word sequence appears as a consecutive run of the prompt's words.
#     Joining words with spaces and padding both sides turns that into a substring check.
# L2: walk up TIERS from the routed tier, awaiting each model; stop at the first answer with
#     confidence >= min_confidence. A throwing tier escalates, a throwing large tier raises.
# L3: spend is tracked per UTC day (now // 86_400_000). The start tier steps down until
#     affordable; escalation stops (budget_limited) when the next tier isn't affordable.
#     Every call is charged before awaiting the model.
import time

TIERS = ['small', 'medium', 'large']
DAY_MS = 86_400_000
EPS = 1e-9  # tolerate floating-point dust when comparing money
WORD = re.compile(r"[^\W_]+")  # letters and digits, like /[\p{L}\p{N}]+/u


class BudgetExceededError(Exception):
    pass


def _words(s: str) -> List[str]:
    return WORD.findall(s.lower())


class ModelRouter:
    def __init__(self, rules: List[dict], default_tier: str, opts: dict = None):
        opts = opts or {}
        self._rules = rules
        self._default_tier = default_tier
        self._min_confidence = opts.get("minConfidence", 0.7)
        self._cost = {t: 0 for t in TIERS}
        self._cost.update({t: c for t, c in (opts.get("costPerCall") or {}).items() if c is not None})
        budget = opts.get("dailyBudget")
        self._daily_budget = math.inf if budget is None else budget
        self._now = opts.get("now") or (lambda: time.time() * 1000)
        self._day = None
        self._spent = 0

    def route(self, prompt: str) -> dict:
        length = len(prompt)
        text = f" {' '.join(_words(prompt))} "
        for rule in self._rules:
            when = rule.get("when") or {}
            lo, hi, keywords = when.get("minLength"), when.get("maxLength"), when.get("keywords")
            if lo is not None and length < lo:
                continue
            if hi is not None and length > hi:
                continue
            if keywords and not any(f" {' '.join(_words(k))} " in text for k in keywords):
                continue
            return {"tier": rule["tier"], "rule": rule["name"]}
        return {"tier": self._default_tier, "rule": None}

    def spent_today(self) -> float:
        self._roll_day()
        return self._spent

    async def complete(self, prompt: str, models: Dict[str, Callable[[str], Awaitable[dict]]]) -> dict:
        self._roll_day()
        index = TIERS.index(self.route(prompt)["tier"])
        while index >= 0 and not self._affordable(TIERS[index]):
            index -= 1
        if index < 0:
            raise BudgetExceededError(f"daily budget of {self._daily_budget} exhausted")

        attempts: List[str] = []
        best = None
        cost = 0
        budget_limited = False
        for index in range(index, len(TIERS)):
            tier = TIERS[index]
            if attempts and not self._affordable(tier):
                budget_limited = True
                break
            attempts.append(tier)
            self._spent += self._cost[tier]
            cost += self._cost[tier]
            try:
                reply = await models[tier](prompt)
            except Exception:
                if tier == TIERS[-1]:
                    raise
                continue  # a failing tier escalates like a low-confidence answer
            best = {"text": reply["text"], "confidence": reply["confidence"], "tier": tier}
            if reply["confidence"] >= self._min_confidence:
                break

        if best is None:
            raise BudgetExceededError("no tier produced an answer within the daily budget")
        return {**best, "attempts": attempts, "cost": cost, "budgetLimited": budget_limited}

    def _affordable(self, tier: str) -> bool:
        return self._spent + self._cost[tier] <= self._daily_budget + EPS

    def _roll_day(self) -> None:
        day = self._now() // DAY_MS
        if day != self._day:
            self._day = day
            self._spent = 0
