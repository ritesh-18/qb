# 10 · What's the hardest bug you've fixed?

## What they're really asking

This is a technical behavioural question. The interviewer wants to see how you think when things don't make sense:

- **Method:** do you form hypotheses and test them, or change things randomly?
- **Persistence:** do you keep going when the first three ideas fail?
- **Depth:** do you understand the system below your own code: the database, the network, the runtime, the library?
- **Prevention:** did you stop the class of bug, not just this instance?

They will dig into the technical details, so pick a bug you understand completely.

**Leadership principles:** **Dive Deep** (the main one), **Insist on the Highest Standards**, **Ownership**, **Learn and Be Curious**.

## What a strong answer shows

- A bug that was hard for a real reason: intermittent, distributed, only in production, misleading symptoms
- A clear debugging process with hypotheses, evidence, and dead ends
- Tools and techniques: logs, traces, metrics, reproductions, bisecting, reading library source
- The root cause explained so a non-expert could follow
- A fix plus prevention (tests, alerts, lint rules, design change)
- What it taught you about debugging generally

## Red flags

- A bug that was hard only because of a typo or missing config
- No method: "I tried lots of things and eventually it worked"
- You can't explain the root cause clearly
- Someone else found the cause and you implemented the fix
- No prevention: the same class of bug could come back tomorrow

## STAR template

Total: about 2 to 2.5 minutes. For bugs, the Action is a detective story: symptom, hypotheses, evidence, cause.

**Situation (about 20 seconds)**
> "In \_\_\_ (system), we saw \_\_\_ (symptom), roughly \_\_\_ (how often). It mattered because \_\_\_."

**Task (about 10 seconds)**
> "I took on the investigation because \_\_\_."

**Action (about 80 seconds)**
> "My first hypothesis was \_\_\_. I tested it by \_\_\_, and ruled it out because \_\_\_. Next, I \_\_\_ (narrowed it down: logs, reproduction, tracing). The breakthrough was \_\_\_. The root cause was \_\_\_ (explain simply)."

**Result (about 30 seconds)**
> "I fixed it by \_\_\_. To prevent it, I \_\_\_. \_\_\_ (numbers: frequency went from X to Y). What it taught me about debugging: \_\_\_."

### The debugging-story checklist

- [ ] Symptom described in user terms
- [ ] Why it was hard (intermittent, not reproducible, misleading)
- [ ] At least one hypothesis you ruled out, and how
- [ ] The tool or trick that broke it open
- [ ] Root cause in one or two plain sentences
- [ ] Fix and prevention
- [ ] General lesson

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "On our payments platform, about two or three times a week, a customer received the same refund twice. It was rare, maybe 1 in 20,000 refunds, but each one was real money lost, and finance had to recover it manually, which upset customers.
>
> **Task.** The bug had been open for a month. Two engineers had looked at it and couldn't reproduce it. I took it on because I'd written part of the refund service.
>
> **Action.** My first hypothesis was a double click on the 'refund' button in the ops dashboard. I checked the logs: the duplicate refunds had two separate API requests, but they came from our own retry logic, not from the dashboard. So something was retrying.
>
> The refund flow was: check that the order hasn't been refunded, call the payment gateway, then mark the order refunded. Each step looked correct in isolation. I added a trace ID to every log line in the flow and waited for the next case. When it happened, the trace showed two worker processes had picked up the same refund job, about 30 seconds apart. The job queue promised 'at least once' delivery: if a worker didn't finish a job within the 30-second visibility timeout, the queue assumed it had died and handed the job to another worker.
>
> The first worker was still waiting on a slow gateway response, so it hadn't yet written 'refunded'. The second worker ran the 'has it been refunded?' check, saw 'not refunded', and called the gateway too. It was a classic check-then-act race condition, hidden because it needed slow gateway responses and a queue redelivery at the same moment.
>
> I reproduced it locally by adding an artificial 35-second delay to the gateway mock and lowering the visibility timeout. Duplicates appeared every time.
>
> **Result.** The fix had two layers. First, I passed an idempotency key, the refund ID, to the gateway, which supports it, so a repeated call returns the original result instead of creating a new refund. Second, I changed the check to an atomic state change in Postgres: `UPDATE refunds SET status = 'processing' WHERE id = ? AND status = 'pending'`, and only the worker whose update affected one row proceeds. I added a test that runs two workers concurrently against the same job.
>
> Duplicate refunds went to zero over the next six months. I also wrote a short internal note on 'at least once means you need idempotency', and we found and fixed the same pattern in two other consumers. What it taught me: when a bug is rare and random, look for two things happening at the same time."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "Our retrieval-based Q&A feature answered customer questions from their help-centre articles. For one large customer, answer quality suddenly dropped. Our eval set showed retrieval hit rate fall from about 90% to 55% for their account only, while other customers were fine. Nothing had changed in our code.
>
> **Task.** I owned the retrieval pipeline, so I took the investigation.
>
> **Action.** My first hypothesis was that the customer had changed their articles. They had added about 200 new ones, but when I searched for known questions, the right old articles were often missing from the top results, not just pushed down by new ones.
>
> My second hypothesis was the embedding model. We called a hosted embedding API. I re-embedded a few known articles and compared them with the stored vectors. The cosine similarity between old and new vectors for the *same text* was about 0.6, when it should have been close to 1.0. So the stored vectors and the query vectors were coming from different models.
>
> I checked our ingestion logs. When the customer uploaded the 200 new articles, a re-indexing job ran. That job read the model name from an environment variable which had been changed during an unrelated config clean-up to a newer embedding model. So all their articles were re-embedded with the new model, while queries were still embedded with the old one, because the query service had its own hard-coded model name. Vectors from two different models live in different spaces, so similarity scores were close to meaningless.
>
> **Result.** As a quick fix, I re-indexed that customer with the old model, which brought the hit rate back to 90% within an hour. For prevention, I stored the embedding model name and version alongside every vector, and made the query service refuse to search an index built with a different model, raising an alert instead. I also moved the model name to one shared config. When we later upgraded embedding models deliberately, this metadata made it a clean, planned migration. The lesson: when results are wrong but nothing errors, check that both sides of a comparison are really comparable."

## Likely follow-ups

1. **"Why didn't the earlier engineers find it?"** Be generous: "It needed a specific timing to reproduce, and without trace IDs, the two requests looked unrelated."
2. **"How did you reproduce it?"** Interviewers love this. Explain how you forced the rare condition.
3. **"Why that fix rather than [alternative]?"** For example, a distributed lock versus an atomic update versus idempotency keys. Know the trade-offs.
4. **"How do you approach a bug you can't reproduce?"** Describe your general process: more logging, trace IDs, narrowing the time window, comparing failed and successful cases, checking what changed.
5. **"What would you do if you'd spent a week and found nothing?"** Ask for a second pair of eyes, write down what's ruled out, add instrumentation and wait, or put a mitigation in place.

## Practise it

1. List three hard bugs. Pick the one where you can explain the root cause best and where you did the key investigation.
2. Write it as a detective story: symptom, hypothesis 1 (ruled out), hypothesis 2, breakthrough, cause.
3. Practise explaining the root cause in two sentences to someone non-technical.
4. Prepare answers for "why not a different fix?" with at least one alternative.
5. Prompt for your own version: *"What made this bug hard, specifically? What did I check first that turned out wrong? What single piece of evidence revealed the cause? What stops this kind of bug from happening again?"*
