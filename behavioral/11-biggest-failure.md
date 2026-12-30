# 11 · Tell me about your biggest failure

## What they're really asking

"Are you self-aware, and do you learn?" Nobody expects a perfect record. They are checking:

- Can you name a real failure without getting defensive?
- Do you take your share of responsibility?
- Did you change how you work as a result?
- Is your judgement better now than it was then?

Interviewers often say they trust candidates more after a good failure answer. An honest failure, told well, is one of the strongest signals of maturity in a behavioural round.

**Leadership principles:** **Earn Trust** ("leaders are vocally self-critical"), **Learn and Be Curious**, **Ownership**, **Are Right, A Lot** (learning from being wrong).

## What a strong answer shows

- A real failure with real consequences, at a meaningful scale for your level
- Your own decisions as the main cause, without excessive self-criticism
- What you did to recover or limit the damage
- A clear, specific lesson
- Evidence that you've applied the lesson since

## Red flags

- A disguised strength: "I worked too hard", "I cared too much"
- Something tiny that couldn't really be called a failure
- A catastrophic failure caused by carelessness that would worry them (deleting production data with no safeguards and no learning)
- Blaming others or circumstances
- No learning, or a vague one
- Still sounding upset or defensive about it

## STAR template

Total: about 2 minutes, with a heavier Learning section than usual.

**Situation (about 20 seconds)**
> "At \_\_\_, I was working on \_\_\_. The goal was \_\_\_."

**Task (about 10 seconds)**
> "I was responsible for \_\_\_ (the decision or work that failed)."

**Action (about 40 seconds)**
> "I decided to \_\_\_ because \_\_\_ (your reasoning at the time, which should sound reasonable). What I didn't do was \_\_\_. What happened was \_\_\_."

**Result (about 20 seconds)**
> "The impact was \_\_\_ (time, money, users, team). I \_\_\_ (how you recovered or limited it)."

**Learning (about 30 seconds)**
> "What I learned is \_\_\_. Since then, I \_\_\_ (specific practice). For example, \_\_\_ (a later situation where it helped)."

### Choosing the right failure

| Too small | About right | Too risky |
|---|---|---|
| A bug caught in code review | A project that was cancelled after you'd spent two months on it | Repeated data loss from carelessness |
| Being a day late on a ticket | A design decision that had to be reversed | An ethical lapse |
| A typo in a doc | A launch that missed its goals because of your assumptions | Something you still don't think was your fault |

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "About two years ago, I was asked to improve performance of our merchant dashboard, which was slow for large merchants. Some pages took 8 to 10 seconds to load.
>
> **Task.** I owned the project and the design.
>
> **Action.** I decided the right fix was a new read model: a separate denormalised store, built from events, that the dashboard would read from. I was excited about the design, and I spent about six weeks building it: event consumers, a new database, backfill scripts.
>
> What I didn't do was profile the slow pages properly first. When I finally did a detailed comparison before rollout, I found that most of the slowness came from three specific queries with missing indexes and one N+1 query pattern in the API, where we loaded each order's items in a separate query. A senior engineer showed that adding two indexes and fixing the N+1 brought the worst page from 9 seconds to about 1.2 seconds, in two days of work.
>
> My new read model was faster still, around 400 milliseconds, but it added a new database, new consumers, and eventual consistency that the dashboard didn't need. After a discussion with my manager and the senior engineer, we decided not to ship it.
>
> **Result.** I'd spent six weeks on something we threw away. The team shipped the index fix instead. My manager was fair about it but direct: I'd chosen a solution before understanding the problem.
>
> **Learning.** I learned to measure before designing. Now, for any performance work, I start with profiling and write down where time is actually spent, then pick the cheapest fix that meets the target. I also share a one-page plan with a senior engineer before committing more than a week to anything. Last quarter, that habit helped me on a slow report export: profiling showed 80% of the time was in CSV serialisation, not the database, and I fixed it in a day."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "At my startup, I led the first version of an AI chatbot for our customers' end-users, answering questions about orders and returns.
>
> **Task.** I owned the design and the launch decision.
>
> **Action.** I built it with a capable model, retrieval over help articles, and function calling to look up order status. In my testing, using around 50 questions I'd written myself, it answered well over 90% correctly. I was confident, and we launched to two pilot customers.
>
> Within a week, the pilot customers' teams reported that it gave wrong return-window information in about one in seven conversations, and it sometimes promised refunds that policy didn't allow. The problem was my test set. I'd written questions the way I'd ask them: clean, single-topic and in English. Real users asked in mixed Hindi and English, combined two questions in one message, and often mentioned products by nickname. My evaluation didn't represent real traffic at all.
>
> **Result.** We turned off the refund-related answers within a day and kept the bot for order-status questions only. One pilot customer paused the pilot. It took us five more weeks to rebuild trust and relaunch with proper evaluation.
>
> **Learning.** I learned that an eval set is only as good as how closely it matches real usage. Now I never sign off an AI feature on test cases I wrote myself. I build the test set from real logs or real customer messages, have someone else label it, and include deliberately hard cases: mixed languages, multiple intents, and questions the bot should refuse. On the relaunch, the eval set had 350 real conversations, and the gap between our offline score and the pilot customers' feedback was within about three percentage points."

## Likely follow-ups

1. **"Why didn't you see it earlier?"** Explain your reasoning at the time honestly. It should sound reasonable then, even if wrong in hindsight.
2. **"How did your manager or team react?"** Share it straight, including criticism, and how you responded.
3. **"What would you do differently?"** Be specific and practical. This is usually the same as your learning.
4. **"Tell me about another failure."** Have a second one ready. Bar raisers sometimes ask for two.
5. **"How do you feel about it now?"** Calm and reflective. "It was frustrating at the time, but it's the most useful mistake I've made."

## Practise it

1. Write down three failures. For each, write who was affected and how. Pick the one with real stakes and a clear lesson you've since applied.
2. Write the STAR+L in under 350 words. The Learning section should be at least 60 words and include a later example.
3. Read it aloud and remove any sentence that blames someone else.
4. Ask a friend: "Would you trust me more or less after hearing this?" If less, check whether the learning section is strong enough.
5. Prompt for your own version: *"What decision did I make that turned out wrong? What was my reasoning then? What did it cost? What do I do differently now, and when did that help?"*
