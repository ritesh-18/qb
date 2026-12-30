# 044 · Model Router: Solution and analysis

## Why interviewers ask this

- **Model choice is the biggest cost lever after caching.** Providers sell families of models at very different prices (for example Claude Haiku, Sonnet and Opus, or the mini and full versions of other vendors' models). Most traffic in a typical product is simple: greetings, short lookups, reformatting. Routing that traffic to a small model and saving the big one for hard requests is standard practice. Gateways like OpenRouter and LiteLLM, and research such as FrugalGPT and RouteLLM, are all about this.
- **It tests whether you can turn fuzzy goals into rules.** "Cheap but good" has to become an ordered list of rules, a confidence threshold and a budget check, each with a precise boundary.
- **It's a cascade with side effects**: async calls, failure handling and money accounting, which is where bugs hide.

**What's expected from a 2-year AI engineer:** clean, ordered rule matching with whole-word keywords; a correct escalation loop that handles failures; and money accounting that can't overspend. You should also be honest that "confidence" from an LLM is a weak signal and explain where it could come from.

## The key idea

A **cascade**: try the cheapest model that might work, check the answer, and only pay for a bigger model when needed.

```
route(prompt) ──► starting tier (rules, else default)
                         │
          ┌──────────────▼──────────────┐
          │ affordable? no → step down  │ (L3; nothing affordable → BudgetExceededError)
          └──────────────┬──────────────┘
                         ▼
     call tier ──confidence >= min──► done
         │ low / threw
         ▼
     next tier affordable? ──no──► return current answer, budgetLimited
         │ yes
         └──► call next tier ... until large
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Rules | First match wins, conditions are ANDed, keywords match whole words, case-insensitive. |
| L2 | Escalation | Never below the routed tier. A thrown error escalates like low confidence, except at the top. |
| L3 | Daily budget | Check affordability before each call. Downgrade the start, cap escalation, reset by UTC day. |

**Whole-word keywords.** A plain `includes('sql')` matches "mysqlish", and `includes('ai')` matches "said", "email" and "maintain". Tokenizing into words and matching a run of words avoids this. Padding the joined words with spaces (`" why is my sql query slow "`) and searching for `" sql "` is a short way to do it.

**Where confidence comes from.** Models don't return a reliable confidence number by default. Real options: token log-probabilities (when the API exposes them), asking the model to self-rate (weak, models are overconfident), a separate small classifier or judge, or task checks such as "does the output parse as valid JSON" or "do the unit tests pass". In this exercise the model mock returns `confidence`, which keeps the router logic testable regardless of the source.

**Escalating on errors.** If the small model times out or is rate-limited, trying the next tier is usually better than failing the user. At the top tier there's nowhere to go, so the error propagates and the caller's retry policy handles it.

**Budget decisions.** Two different situations:

- The routed tier is too expensive before we start. Step down: a smaller model's answer is better than none.
- Escalation would go over budget. Stop and return what we have, flagged with `budgetLimited`, so the product can show it, log it or offer "try a better answer later".

Charging **before** the call (even if it then throws) is conservative. Real providers usually don't charge for failed requests, but they do charge for timeouts that completed on their side. Over-counting slightly is safer than overspending.

**Money and floats.** `0.1 + 0.01` is not exactly `0.11` in floating point. The solution compares with a tiny tolerance. In production, store money as integer micro-dollars so sums are exact.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The escalation loop:

```ts
let index = TIERS.indexOf(this.route(prompt).tier);
while (index >= 0 && !this.affordable(TIERS[index]!)) index--;
if (index < 0) throw new BudgetExceededError(`daily budget of ${this.dailyBudget} exhausted`);

for (; index < TIERS.length; index++) {
  const tier = TIERS[index]!;
  if (attempts.length > 0 && !this.affordable(tier)) { budgetLimited = true; break; }
  attempts.push(tier);
  this.spent += this.costPerCall[tier];
  cost += this.costPerCall[tier];
  const isLast = index === TIERS.length - 1;
  let reply: ModelReply;
  try {
    reply = await models[tier](prompt);
  } catch (err) {
    if (isLast) throw err;
    continue; // a failing tier escalates like a low-confidence answer
  }
  best = { text: reply.text, confidence: reply.confidence, tier };
  if (reply.confidence >= this.minConfidence) break;
}
```

## Complexity

- `route`: O(R × (L + K)) for R rules, prompt length L and total keyword length K. Precompute the keyword word lists if the rule set is large.
- `complete`: at most 3 model calls; everything else is O(1) apart from `route`.
- Space: O(1) besides the rules.

## Common mistakes

1. Substring keyword matching, which routes "said" to an AI-specific rule because it contains "ai".
2. Escalating from `small` even when the rules routed the prompt to `large`, which wastes a call and adds latency.
3. Not handling a thrown error from a lower tier, so one flaky small model fails the whole request.
4. Checking the budget after the call instead of before, so the last request of the day overspends.
5. Resetting the budget with a local-time day or a "24 hours since first call" window when the requirement is a calendar UTC day.
6. Comparing money with `===` or `<=` without a tolerance, so a budget of exactly `0.02` rejects the second `0.01` call because of rounding.
7. Returning the first answer when escalation stops for budget reasons without telling the caller (`budgetLimited`).

## The tests, and what they prove

| Test | Why |
| --- | --- |
| first matching rule; default fallback | Rule order and fallback work. |
| keywords whole-word, case-insensitive, phrases | No substring false positives. |
| conditions ANDed; inclusive length boundaries | Exact boundary behaviour. |
| empty condition matches everything | A catch-all rule works. |
| stops when confident; escalates one tier at a time | The cascade logic and inclusive threshold. |
| returns large when none is confident | The top of the cascade. |
| starts from the routed tier | No wasted calls below the route. |
| throwing tier escalates; throwing large rejects | Failure handling. |
| tracks spend; stops escalation at budget; downgrades start | Budget rules, including `budgetLimited`. |
| BudgetExceededError at exactly the budget | Float-safe boundary and the hard stop. |
| resets at UTC midnight | Day boundaries use the injected clock. |

## How to test

```bash
cd practice/ai
npm test -- 044
npx vitest 044                  # watch mode
npx vitest run 044 -t "L2"      # one level
npm run test:solution -- 044
```

## Follow-up questions to expect

- **"How would you learn the routing instead of hand-writing rules?"** Log prompts with the answers from several tiers and a quality score (human or LLM judge), then train a small classifier to predict whether the small model's answer is good enough. Keep rules as overrides for known cases such as code or legal text.
- **"Escalation doubles latency for hard prompts. Can you avoid it?"** Route hard prompts straight to the big tier (better rules or a classifier), or run small and large in parallel for latency-sensitive paths and cancel the large one if the small answer is confident. That trades money for speed.
- **"The budget is per process. What about 20 servers?"** Keep spend in a shared store (Redis `INCRBYFLOAT` or integer micro-dollars with `INCRBY`) and reserve the cost atomically before calling. Accept small overspend from in-flight requests, or reserve conservatively.
- **"How do you know the router isn't hurting quality?"** Run an offline eval set through both "always large" and the router, compare scores per category, and monitor production signals (thumbs down, retries, escalation rate) per tier.
- **"What else should go into routing?"** Tenant plan (free users get the small tier), latency targets, context length (long inputs need a model with a large context window), and provider health for failover.
