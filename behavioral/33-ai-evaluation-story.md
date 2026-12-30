# 33 · How did you know your AI system was good enough to ship?

## What they're really asking

This is the most important question for an AI engineer, and it separates people who have built demos from people who have shipped. LLM outputs are not deterministic, and "it looks good to me" is not evidence. They want to hear how you defined "good enough", how you measured it, what data you used, what your launch criteria were, and how you kept checking after launch.

**Amazon leadership principles:** Insist on the Highest Standards; Dive Deep; Customer Obsession; Are Right, A Lot; Earn Trust.

## What a strong answer shows

- You defined success from the user's point of view before building, for example "a support agent accepts the draft without major edits."
- You built an evaluation set from real or realistic data, with a size you can state, covering edge cases.
- You used more than one kind of check: automatic checks (format, exact match, grounding), an LLM-as-judge (using a model to grade outputs) that you validated against human labels, and human review.
- You had a clear launch bar, agreed with stakeholders, including safety limits like "zero answers that reveal another customer's data."
- You compared against a baseline: the old system, a simpler approach, or humans.
- You rolled out gradually and monitored online metrics after launch.

## Red flags

- "We tested it on some examples and it looked good."
- Only offline accuracy, no plan for monitoring after launch.
- Trusting an LLM judge without checking it against humans.
- No baseline, so "85 percent" means nothing.
- No mention of failure cases or what was acceptable to get wrong.

## STAR template

**Situation (20 seconds).** "We were building \_\_\_ for \_\_\_. Wrong outputs would cost \_\_\_ (risk)."

**Task (10 seconds).** "I owned deciding when it was ready. I had to define 'good enough' with \_\_\_."

**Action (60 to 70 seconds).**
- "We defined success as \_\_\_, and the launch bar as \_\_\_ plus these hard limits: \_\_\_."
- "Eval set: \_\_\_ examples from \_\_\_, covering \_\_\_."
- "Checks: \_\_\_ (automatic), \_\_\_ (LLM judge, validated by \_\_\_), \_\_\_ (human)."
- "Baseline: \_\_\_ scored \_\_\_."
- "Rollout: \_\_\_ (shadow, 5 percent, full), watching \_\_\_."

**Result (20 seconds).** "Offline we got \_\_\_. Online \_\_\_. After launch we \_\_\_ (kept monitoring, added cases)."

About 2 minutes in total. This answer can run slightly longer if the interviewer is engaged, because the detail is what they're testing.

## A simple picture of the process

```
define success  ->  build eval set  ->  measure baseline  ->  iterate on system
       ^                                                             |
       |                                                             v
 add new failure cases  <-  monitor in production  <-  staged rollout (shadow -> 5% -> 100%)
```

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I built a feature for a lending company that read uploaded salary slips and bank statements and extracted fields like monthly income, employer name and EMI payments, so underwriters didn't have to type them in. A wrong income figure could lead to a bad loan decision, so the bar was high."

**Task.** "I owned the extraction pipeline and the launch decision, along with the underwriting lead."

**Action.** "First, we agreed what 'good enough' meant with the underwriting lead. The feature would pre-fill fields, and underwriters would still confirm them. So the success metric was 'fields an underwriter accepts without editing.' The launch bar was 95 percent field-level accuracy on income and EMI fields, and a hard rule: the system must never fill a field it was unsure about. It should leave it blank instead. A blank field costs the underwriter 20 seconds. A wrong one could cost lakhs.

For the evaluation set, I worked with operations to collect 600 real documents from past applications, anonymised, covering 40 employers, scanned and digital formats, and Hindi and English documents. Two underwriters labelled the correct values. Where they disagreed, about 3 percent of fields, the lead decided.

I used three kinds of checks. Automatic checks compared extracted values to labels, with rules for formats, like treating '45,000' and '45000.00' as equal. For confidence, I had the model quote the exact text it extracted from, and I verified that quote actually existed in the OCR text; if not, the field was left blank. And for free-text fields like employer name, I used an LLM judge, which I checked against the underwriters' labels on 150 cases, where it agreed 94 percent of the time.

The baseline was the existing template-based OCR, which scored 71 percent on income fields and worked only for known layouts.

Our first version reached 91 percent on income. I read every failure. Most were multi-page bank statements where salary credits were on page 3. I changed the pipeline to process pages separately and then combine. That brought income to 96 percent and EMI to 95 percent, with wrong values (not blanks) under 1 percent.

For rollout, we ran it in shadow mode for two weeks: it extracted fields but underwriters didn't see them, and we compared against what they typed. Shadow accuracy was 95 percent, close to offline. Then we turned it on for 10 percent of applications, then everyone."

**Result.** "After launch, underwriters accepted about 94 percent of pre-filled fields unchanged, and average handling time per application dropped by roughly 6 minutes. I set up a weekly sample of 50 applications for human review, and any new failure type was added to the eval set. In three months it grew from 600 to about 850 documents. When a new bank changed its statement format, the weekly review caught it within days."

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "I'm a backend engineer. Our team replaced a keyword search in our help centre with semantic search, which uses embeddings, numeric representations of meaning, so that 'money not received' matches articles about 'pending refund'."

**Task.** "I built the backend and was responsible for proving it was better before we switched."

**Action.** "Instead of trying a few queries myself, I took 1,000 real search queries from our logs. For each, I recorded which article the user eventually clicked and read for more than 30 seconds, as a rough 'correct answer'. I measured how often that article appeared in the top 3 results for old search and new search. I also hand-checked 100 queries with a support teammate to make sure the click data wasn't misleading.

Keyword search had the right article in the top 3 for 58 percent of queries. Semantic search had 71 percent. But it was worse on exact searches like order IDs and error codes. So we used hybrid search: keyword and semantic combined.

We then ran an A/B test for two weeks, half the users on each version, measuring the support ticket rate after a search."

**Result.** "Hybrid search reached 76 percent offline. In the A/B test, users on the new search raised about 9 percent fewer tickets after searching. We switched fully, and kept the 1,000-query set as a regression test for future changes."

## Likely follow-ups

1. **"How big should an eval set be?"** Enough to cover your important categories and edge cases with a few dozen examples each. Start with 100 to 300, grow it with production failures. Mention that small sets have wide error bars.
2. **"How do you trust an LLM judge?"** Compare it against human labels on a sample, measure agreement, keep its prompt fixed and versioned, and watch for bias toward longer answers.
3. **"What do you monitor after launch?"** User actions (accept, edit, thumbs down), sampled human review, latency, cost, refusal rate, and drift in input types.
4. **"What if the business wants to launch before you hit the bar?"** Discuss narrowing scope, human-in-the-loop, or a smaller rollout instead of lowering the bar on safety.
5. **"How do you handle non-determinism in evals?"** Fixed temperature where possible, run multiple times, and report averages and variance.
6. **"Offline score was good but online was bad. Why?"** Eval set not representative, distribution shift, or the metric doesn't match what users value.

## Practise it

1. For any AI or ML feature you built, write down: the success metric, eval set size and source, the checks used, the baseline and the launch bar.
2. If you didn't do some of these, say what you'd do now. Interviewers respect honesty plus a clear method.
3. Practise drawing the process diagram above on a whiteboard while talking.
4. Write your own version with the template and rehearse it in about 2.5 minutes.
