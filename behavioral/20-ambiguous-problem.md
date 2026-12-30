# 20 · Tell me about a time you worked with unclear requirements

## What they're really asking

This is one of the clearest SDE-1 versus SDE-2 differences. An SDE-1 gets well-defined tickets. An SDE-2 gets problems like "merchants are unhappy with reconciliation" or "make the support bot smarter" and is expected to turn them into a plan.

The interviewer wants to see:

- Do you get stuck waiting for perfect requirements, or do you create clarity?
- How do you find out what's actually needed: talking to users, looking at data, prototyping?
- Do you make reasonable assumptions and write them down?
- Do you build in small steps, so you can change direction cheaply?

**Leadership principles:** **Bias for Action**, **Ownership**, **Customer Obsession**, **Dive Deep**, **Invent and Simplify**.

## What a strong answer shows

- A genuinely vague starting point
- Active discovery: you talked to users or stakeholders, looked at data, and defined the problem
- Written assumptions and a definition of success that others agreed to
- An iterative approach: a small first version, feedback, then expansion
- Delivery of something that solved the real problem
- What you learned about handling ambiguity

## Red flags

- Waiting for the PM to write a detailed spec
- Building a big solution based on your own assumptions, without checking
- Never defining what "done" or "success" means
- Complaining about the lack of clarity rather than resolving it
- A story where the requirements were actually clear

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, I was asked to \_\_\_ (vague request). There was no \_\_\_ (spec, owner, defined success)."

**Task (about 10 seconds)**
> "I was responsible for turning this into something we could build and deliver by \_\_\_."

**Action (about 65 seconds)**
> "First, I \_\_\_ (discovery: users, data, stakeholders). I found \_\_\_. I wrote down \_\_\_ (problem statement, assumptions, success metric) and got agreement from \_\_\_. Then I \_\_\_ (smallest useful first version). Based on feedback, I \_\_\_."

**Result (about 25 seconds)**
> "\_\_\_ (outcome with numbers). \_\_\_ (how the work evolved). I learned \_\_\_."

### A method to describe

```
 Vague request
     │
     ▼
 Discover: talk to 3 to 5 users, look at data, read tickets
     │
     ▼
 Define: one-page doc with problem, assumptions, success metric, out of scope
     │
     ▼
 Agree: share with stakeholders, adjust
     │
     ▼
 Build the smallest useful version ──► Measure ──► Iterate
```

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "At my fintech company, our head of merchant success told my manager that 'merchants don't trust our settlement reports' and asked engineering to 'fix reporting'. That was the entire brief. There was no PM assigned, because the product team was busy with a launch.
>
> **Task.** My manager asked me to figure out what to build and deliver something within the quarter.
>
> **Action.** I started with discovery. I read about 80 recent support tickets tagged 'settlement' and grouped them. I also asked the merchant success team to set up calls with four merchants: two large, two small. I listened more than I talked.
>
> The tickets and calls pointed to one main problem, which wasn't the one I'd assumed. The reports were accurate, but merchants couldn't match a settlement amount in their bank account to the individual orders in it, because we deducted fees, refunds and chargebacks in one lump. They had to reconstruct it in Excel, and when they couldn't, they assumed we'd made an error. About 60% of the tickets were this.
>
> I wrote a one-page document with the problem statement, my assumptions, and a success metric: a 30% reduction in settlement-related tickets within two months of launch. I listed what was out of scope, including a full reporting redesign. I shared it with the head of merchant success and my manager, and they agreed. The head of merchant success added that the report should be downloadable as Excel, because that's what merchants' accountants used.
>
> I built the smallest useful version first: a settlement breakdown download showing, for each payout, every order, fee, refund and chargeback that made it up, adding up exactly to the bank credit. I released it to 50 merchants and asked merchant success to collect feedback for two weeks. The main feedback was that GST on fees needed its own column, which I added.
>
> **Result.** After the full rollout, settlement-related tickets fell by about 45% over two months, better than the target. The breakdown became the default settlement report. What I learned: the stated request, 'fix reporting', was far broader than the real problem, and an afternoon of reading tickets was the fastest way to find it."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "Our CEO came back from a conference and asked the AI team to 'add agents to the product'. There was no definition of what an agent should do, for whom, or how we'd measure it.
>
> **Task.** I was asked to lead the investigation and come back in two weeks with a plan.
>
> **Action.** First, I tried to pin down 'agents' in our context. I defined it in the doc as 'the AI takes multi-step actions in the product on the user's behalf, not just answers questions'. Then I looked for where that would help most. I analysed a month of usage logs and found the most repeated multi-step workflows. The top one was support agents handling refund requests: look up the order, check the refund policy, check whether a refund was already issued, issue it or explain why not. It took an agent around 4 minutes each time and happened roughly 1,500 times a day across our customers.
>
> I interviewed three support team leads from customer companies. They liked the idea but were firm about one thing: the AI must not issue refunds on its own. A person had to approve.
>
> I wrote a one-page proposal: a refund-assist agent that gathers information, checks the policy and prepares a recommended action, with the support agent approving in one click. Success metric: cut average handling time for refund tickets by 40%, with no increase in wrong refunds. Out of scope: any fully automatic actions. I shared it with the CEO and head of product. The CEO wanted something broader, so I added a short section showing two more workflows we could do next, using the same design, if the first worked.
>
> I built a prototype with three tools (order lookup, policy search, refund history) in two weeks, and tested it on 200 past refund tickets. It recommended the correct action in about 88% of cases.
>
> **Result.** We piloted it with two customers. Average handling time for refund tickets dropped from about 4 minutes to around 1.5 minutes, and wrong refunds didn't increase. The second workflow, address changes, is now in development. I learned that a vague request from leadership usually has a real intent behind it, here 'stay competitive with AI', and my job was to find the most valuable concrete version of it."

## Likely follow-ups

1. **"How did you decide when you had enough information to start?"** "When I could write a problem statement and success metric that the stakeholder agreed with. After that, building a small version teaches more than more meetings."
2. **"What assumptions turned out wrong?"** Always have one. It shows you were testing assumptions, not just declaring them.
3. **"What if stakeholders disagreed about the goal?"** Get them in the same conversation with the data, and ask the person with the authority to choose.
4. **"How do you handle requirements changing mid-way?"** Small iterations make change cheap. Update the one-page doc and re-agree the success metric.
5. **"Do you prefer clear or unclear problems?"** An honest answer: you can do both, and at SDE-2 you expect the ambiguous ones and know how to make them clear.

## Practise it

1. Think of a time you received a vague request or problem. Write down the exact words of the original request.
2. Write down what you discovered and how. If the answer is "I just guessed", pick another story.
3. Write the STAR in under 350 words. Include your one-page doc contents: problem, assumptions, metric, out of scope.
4. Practise drawing the discover, define, agree, build flow in 30 seconds.
5. Prompt for your own version: *"What was the vague request, in the original words? How did I find the real problem? What did I write down and who agreed? What was the smallest first version, and what did feedback change?"*
