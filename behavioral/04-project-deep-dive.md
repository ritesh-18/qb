# 04 · Walk me through the most complex project you've worked on

## What they're really asking

This is the single most important behavioural question for SDE-2, and it's often half technical. The interviewer wants to see:

- **Scope.** Was the project genuinely complex (many moving parts, real constraints), or just long?
- **Your role.** What did *you* design, decide and build?
- **Depth.** Do you understand the system well enough to answer "why" at every layer?
- **Judgement.** Can you explain the trade-offs you made and what you'd do differently?

Hiring managers often spend 15 to 25 minutes on this one question, drawing the architecture with you. Bar raisers use it to check whether your other stories are consistent.

**Leadership principles:** **Dive Deep**, **Invent and Simplify**, **Ownership**, **Deliver Results**, **Are Right, A Lot**.

## What a strong answer shows

- A clear problem statement with a business reason ("merchants saw mismatches a day late, which caused about 300 support tickets a month")
- Constraints that made it hard: scale, correctness, deadline, legacy systems, other teams
- A simple architecture you can draw in under a minute
- Two or three real decisions with alternatives considered
- Your specific contribution, separated from the team's
- Measurable results, plus honest reflection on what didn't go well

## Red flags

- Picking a project that's large but not complex ("we built 40 CRUD APIs")
- Being unable to explain why a component exists ("the architect decided on Kafka")
- No trade-offs: everything was obvious
- Hiding behind "we" for the whole answer
- Getting lost in detail before giving the big picture
- Saying there's nothing you'd do differently

## STAR template

For a deep dive, the first answer should still be about 2 to 3 minutes. Then expect the interviewer to drive.

**Situation (about 20 seconds)**
> "At \_\_\_, our \_\_\_ (system) handled \_\_\_ (scale). The problem was \_\_\_ (pain, in business terms), which caused \_\_\_ (measurable cost)."

**Task (about 15 seconds)**
> "I was the \_\_\_ (role: lead, one of two engineers, owner of X component). The goal was \_\_\_, with these constraints: \_\_\_ (deadline, no downtime, correctness, budget)."

**Action (about 90 seconds)**
> "The architecture was \_\_\_ (one-sentence description, offer to draw). The hard parts were: first, \_\_\_ (decision 1: options, what I chose, why). Second, \_\_\_ (decision 2). I also \_\_\_ (how you rolled it out safely: feature flags, shadow traffic, backfill)."

Guidance: name the alternatives you rejected. "We considered X, but it would have meant Y, so I chose Z" is the most valuable sentence pattern in this answer.

**Result (about 30 seconds)**
> "It went live in \_\_\_. \_\_\_ (metric) improved from \_\_\_ to \_\_\_. Looking back, I'd \_\_\_ (one thing differently)."

### Prepare a whiteboard version

Practise drawing your project in five boxes or fewer. Example:

```
 Payment gateway webhooks ──► Ingest API ──► Kafka (txn-events)
                                                │
                    Bank settlement files ──► File parser ──► Kafka (settlement-events)
                                                │
                                         Matcher service ──► Postgres (match state)
                                                │
                                         Mismatch alerts ──► Merchant dashboard
```

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "At my current company, a payments platform, merchants reconcile what they were paid against what customers paid. We ran this as a nightly batch job that compared our transaction table with the bank settlement files. With around 8 lakh transactions a day, the job took about three hours, and when a file arrived late, merchants saw mismatches only the next afternoon. Reconciliation questions were roughly a quarter of all merchant support tickets.
>
> **Task.** I was asked to lead the redesign with one other engineer. The goal was to show mismatches within 15 minutes, with zero missed mismatches, and without any downtime for the existing reports that finance relied on.
>
> **Action.** I proposed an event-driven design. Payment events and settlement records each go onto Kafka topics, and a matcher service joins them by transaction reference and writes a match state to Postgres. Three decisions were hard.
>
> First, where to keep the join state. One option was Kafka Streams with local state stores. I chose Postgres with a simple state table instead, because our team knew Postgres well, finance needed to query the state directly, and our volume, about 10 events a second on average, didn't need a streaming engine.
>
> Second, ordering. A settlement record can arrive before the payment event. I made the matcher idempotent and order-independent: whichever record arrives first creates a row in 'pending' state, and the second one completes it. I used an upsert on the transaction reference with a unique index, so duplicate events from Kafka retries are harmless.
>
> Third, how to know we hadn't missed anything. I kept the old batch job running in parallel for four weeks as a shadow, and wrote a comparison script that flagged any difference. We found two bugs this way, both about partial refunds, before any merchant saw them.
>
> I wrote the design doc, the matcher and the comparison tooling. My teammate built the settlement file parser and the alerting.
>
> **Result.** We switched over after the four-week shadow. Median time to detect a mismatch went from about 18 hours to under 5 minutes, and reconciliation tickets fell by roughly 40% over the next quarter. If I did it again, I'd involve the finance team earlier. They had reporting needs I only learned about in week three, which cost us a week of rework."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "At my startup, support agents answer customer tickets using our helpdesk software. We wanted to suggest a draft reply for each ticket, grounded in the customer's own help-centre articles. Our first version just stuffed the top five keyword-search results into a prompt. Agents accepted only about 18% of suggestions, and some suggestions confidently stated wrong refund policies.
>
> **Task.** I owned the retrieval and evaluation parts of the rebuild, with one other engineer on the prompt and UI. The target was an acceptance rate above 35% with no increase in factually wrong answers, at a cost under 2 rupees per suggestion.
>
> **Action.** I made three main changes.
>
> First, evaluation before anything else. I built a set of 400 anonymised past tickets with the article that actually answered each one, and a grader that checked whether the suggested reply was supported by the retrieved text. Without this, we'd been changing prompts based on gut feeling.
>
> Second, retrieval. I replaced keyword search with hybrid search: BM25 plus embeddings in pgvector, merged with reciprocal rank fusion. I also chunked articles by heading instead of fixed 500-token windows, because policies were often split across chunks. On the eval set, the right article appeared in the top 5 results 91% of the time, up from 64%.
>
> Third, refusing when unsure. If the best retrieval score was below a threshold, we showed 'No confident suggestion' instead of guessing. We considered letting the model decide on its own, but it was less reliable than a simple score cut-off in our tests.
>
> **Result.** After a two-week rollout to 20% of agents, acceptance rose to about 41%, and the rate of suggestions flagged as wrong dropped by roughly half. Cost was around 1.3 rupees per suggestion. What I'd change: I spent too long tuning chunk sizes before checking whether the eval set itself had errors. About 30 of the 400 labels were wrong, which made some early comparisons misleading."

## Likely follow-ups

1. **"Draw the architecture."** Use your five-box version. Start with the request flow, then the data stores.
2. **"Why not [alternative]?"** (Kafka Streams, a managed vector database, a bigger model.) Give the trade-off honestly: team skills, operational cost, scale, time. "At our volume, X was more than we needed" is a valid answer if you have the numbers.
3. **"What happens if [component] goes down?"** Know your failure modes: consumer lag, retries, dead-letter queues, fallbacks to the old path.
4. **"How did you test it?"** Talk about the shadow run, the eval set, load tests, and the gradual rollout.
5. **"What was the hardest part personally?"** Often a people or ambiguity problem rather than a technical one. Be honest.
6. **"What would you do with 10 times the scale?"** Show you know the next bottleneck: partitioning, sharding the state table, caching embeddings, batching model calls.

## Practise it

1. Pick your project. Write the STAR in under 400 words, with at least two "we considered X, chose Y because Z" sentences.
2. Draw the architecture in five boxes or fewer, on paper, in under 60 seconds.
3. For every box, write one sentence on why it exists and what happens if it fails.
4. Ask a friend to interrupt you every 30 seconds with "why?" for 15 minutes. Note every question you couldn't answer, and go and find out.
5. Prompt for your own version: *"Which project had the most real constraints? What were the two or three decisions where a reasonable engineer could have chosen differently? What number proves it worked, and what would I change?"*
