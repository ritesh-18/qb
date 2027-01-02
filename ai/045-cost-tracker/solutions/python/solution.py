# Approach
# L1: validate the usage (known model, finite non-negative counts, cached <= input), then
#     price uncached input, cached input and output separately, per million tokens.
# L2: compute the cost first (so a bad event changes nothing), then add it to one report row
#     per (tenant, feature) and to a per-tenant spend total. Totals are sums over those.
# L3: a budget keeps its limit, sorted thresholds and the set already fired. After each
#     record, fire every unfired threshold the spend has reached, lowest first. Thresholds
#     already passed at set_budget time start out as fired. guard() raises
#     BudgetExceededError before a call that would go over.


class BudgetExceededError(Exception):
    pass


def _check_count(name: str, n) -> None:
    if not isinstance(n, (int, float)) or not math.isfinite(n) or n < 0:
        raise ValueError(f"{name} must be a non-negative number")


def compute_cost(usage: dict, pricing: Dict[str, dict]) -> float:
    price = pricing.get(usage["model"])
    if not price:
        raise Exception(f"unknown model: {usage['model']}")
    cached = usage.get("cachedInputTokens") or 0
    _check_count("inputTokens", usage["inputTokens"])
    _check_count("outputTokens", usage["outputTokens"])
    _check_count("cachedInputTokens", cached)
    if cached > usage["inputTokens"]:
        raise ValueError("cachedInputTokens cannot exceed inputTokens")
    cached_rate = price.get("cachedInputPerMillion")
    if cached_rate is None:
        cached_rate = price["inputPerMillion"]
    return (
        (usage["inputTokens"] - cached) * price["inputPerMillion"]
        + cached * cached_rate
        + usage["outputTokens"] * price["outputPerMillion"]
    ) / 1_000_000


class CostTracker:
    def __init__(self, pricing: Dict[str, dict]):
        self._pricing = pricing
        self._rows: Dict[Tuple[str, str], dict] = {}
        self._spent: Dict[str, float] = {}
        self._budgets: Dict[str, dict] = {}  # tenant -> {'limit', 'thresholds', 'fired'}
        self._listeners: List[Callable[[dict], None]] = []

    def record(self, event: dict) -> float:
        usage = event["usage"]
        cost = compute_cost(usage, self._pricing)  # validate before mutating anything
        tenant, feature = event["tenant"], event["feature"]
        row = self._rows.setdefault(
            (tenant, feature),
            {"tenant": tenant, "feature": feature, "calls": 0, "inputTokens": 0, "outputTokens": 0, "cost": 0},
        )
        row["calls"] += 1
        row["inputTokens"] += usage["inputTokens"]
        row["outputTokens"] += usage["outputTokens"]
        row["cost"] += cost
        self._spent[tenant] = self._spent.get(tenant, 0) + cost
        self._check_alerts(tenant)
        return cost

    def total(self) -> float:
        return sum(self._spent.values())

    def by_tenant(self) -> Dict[str, float]:
        return dict(self._spent)

    def by_feature(self, tenant: str = None) -> Dict[str, float]:
        out: Dict[str, float] = {}
        for row in self._rows.values():
            if tenant is None or row["tenant"] == tenant:
                out[row["feature"]] = out.get(row["feature"], 0) + row["cost"]
        return out

    def report(self) -> List[dict]:
        return sorted((dict(r) for r in self._rows.values()), key=lambda r: (-r["cost"], r["tenant"], r["feature"]))

    def set_budget(self, tenant: str, limit: float, thresholds: List[float] = (0.5, 0.8, 1)) -> None:
        if not limit > 0:
            raise ValueError("limit must be > 0")
        ordered = sorted(set(thresholds))
        spent = self._spent.get(tenant, 0)
        # Thresholds already passed when the budget is set don't fire later.
        fired = {t for t in ordered if spent >= t * limit}
        self._budgets[tenant] = {"limit": limit, "thresholds": ordered, "fired": fired}

    def on_alert(self, listener: Callable[[dict], None]) -> None:
        self._listeners.append(listener)

    def remaining(self, tenant: str) -> float:
        budget = self._budgets.get(tenant)
        if budget is None:
            return math.inf
        return max(0, budget["limit"] - self._spent.get(tenant, 0))

    def guard(self, tenant: str, estimated_cost: float = 0) -> None:
        budget = self._budgets.get(tenant)
        if budget is None:
            return
        spent, limit = self._spent.get(tenant, 0), budget["limit"]
        if spent >= limit or spent + estimated_cost > limit:
            raise BudgetExceededError(f"tenant {tenant} would exceed its budget of {limit}")

    def reset_period(self) -> None:
        self._spent.clear()
        self._rows.clear()
        for budget in self._budgets.values():
            budget["fired"].clear()

    def _check_alerts(self, tenant: str) -> None:
        budget = self._budgets.get(tenant)
        if budget is None:
            return
        spent, limit = self._spent[tenant], budget["limit"]
        for t in budget["thresholds"]:
            if t in budget["fired"] or spent < t * limit:
                continue
            budget["fired"].add(t)
            for listener in self._listeners:
                listener({"tenant": tenant, "threshold": t, "spent": spent, "limit": limit})
