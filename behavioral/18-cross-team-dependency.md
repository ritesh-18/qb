# 18 · Tell me about a time another team blocked you

## What they're really asking

In any company bigger than about 50 engineers, your work depends on other teams: platform, infra, data, security, a partner service. They have their own priorities. At SDE-2, you're expected to get things done across those boundaries.

The interviewer wants to see:

- Do you identify dependencies early, or discover them in the last week?
- Do you understand the other team's priorities, instead of assuming they're being unhelpful?
- Do you find creative ways forward: helping them, finding workarounds, changing your design?
- When you escalate, do you do it well, with data and without blame?

**Leadership principles:** **Deliver Results**, **Ownership**, **Earn Trust**, **Bias for Action**, **Have Backbone**.

## What a strong answer shows

- The dependency, why it mattered, and how you found out it was at risk
- Understanding of why the other team couldn't prioritise it
- Options you explored: offering to do the work yourself, redesigning to avoid the dependency, phasing
- Escalation, if needed, done transparently and with clear trade-offs
- Delivery of the outcome, and a better process for next time

## Red flags

- "They were slow and didn't care"
- Waiting passively for weeks, then blaming them for the delay
- Escalating to your director without talking to their lead first
- Working around them in a way that created risk (bypassing security review, writing directly to their database)
- No lesson about planning dependencies earlier

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, my project \_\_\_ depended on \_\_\_ (team) to \_\_\_ (deliverable). It was needed by \_\_\_ because \_\_\_."

**Task (about 10 seconds)**
> "I was responsible for \_\_\_, and the dependency was at risk because \_\_\_."

**Action (about 65 seconds)**
> "First, I talked to \_\_\_ (their lead or engineer) to understand \_\_\_. Their constraint was \_\_\_. I proposed \_\_\_ (options: I do the work with their review, a smaller version, a temporary workaround). \_\_\_ (if escalation was needed: how, with whom, with what data)."

**Result (about 25 seconds)**
> "We \_\_\_ (outcome). \_\_\_ (impact on timeline). Since then, I \_\_\_ (how you plan dependencies now)."

### Options to unblock yourself, from least to most escalation

1. Ask early and clearly, with a date and the business reason
2. Understand their priorities and find a smaller ask that fits
3. Offer to do the work yourself, with their review ("inner sourcing")
4. Change your design to remove or delay the dependency
5. Agree a temporary workaround with an end date
6. Escalate together: a joint note to both managers laying out the trade-off

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "My team was moving payment reconciliation to an event-driven design. It depended on the core payments team publishing payment status events to Kafka. Until then, their service only wrote to its own database. We needed the events in about six weeks to meet our quarter goal of near real-time mismatch alerts for merchants.
>
> **Task.** I was leading our side. Two weeks in, the core payments team's lead told me they couldn't take it on that quarter. They were busy with an RBI compliance deadline for card tokenisation, which was clearly more important.
>
> **Action.** I didn't want to argue with their priority, which was correct. So I asked what the smallest version of the work would be and what their concerns were. Their main worries were adding latency to the payment path and having another team's code in their critical service.
>
> I proposed the transactional outbox pattern: their service would write an event row to an outbox table in the same database transaction as the payment update, which adds almost no latency, and a separate relay process, which my team would build and own, would read the outbox and publish to Kafka. Their change shrank to adding one table and one insert in the transaction.
>
> I offered to write that change myself, with their review. Their lead agreed, as long as one of their engineers reviewed it and it went out in their normal release train. I spent about two days learning their codebase, opened the pull request, and addressed review comments over a week. Meanwhile, I built the relay and tested it against a copy of their database.
>
> **Result.** Their change shipped in their next release with no measurable latency impact. Our event pipeline went live about a week later than our original plan, but within the quarter. Their team later reused the outbox for two other consumers. Since then, for any project, I list external dependencies in the first week and have a conversation with each team's lead before committing to a date."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "I was building a feature that let our AI assistant look up a customer's order history to answer questions like 'where is my refund?'. It needed read access to the orders API, which was owned by the platform team. Their policy was that any new consumer needed a security review, and the security team had a three-to-four week queue.
>
> **Task.** I owned the feature, and we'd promised it to a pilot customer in five weeks.
>
> **Action.** I met the security engineer assigned to reviews and asked what usually slowed reviews down. She said most requests came without enough information, so they went back and forth several times. Her specific worries for AI features were prompt injection, where a user tricks the model into fetching someone else's data, and the model seeing more personal data than it needed.
>
> So I prepared the review package before we were in the queue: a data-flow diagram, the exact fields the model would see, and a description of the guardrails. The key design change was that the model never chose which customer to look up. The customer ID came from the authenticated session, and the tool only accepted an order ID that was then checked against that customer. I also limited the response to order status, dates and amounts, with no addresses or phone numbers.
>
> I asked the platform team lead if I could use their existing read-only internal endpoint in the meantime for development, with fake data in staging, which they agreed to.
>
> **Result.** Because the package was complete, the review took one meeting and a week of follow-up instead of the usual several rounds. We shipped to the pilot customer on time. The security team later turned my review package into a template for AI features. What I learned: the blocking team often has a clear list of what they need. Asking for that list early is the fastest way through."

## Likely follow-ups

1. **"Did you escalate? How?"** If you did, explain how: you told the other team's lead first, wrote a short note with the trade-off, and framed it as "help us decide", not a complaint. If you didn't, explain why it wasn't needed.
2. **"What if they'd said no to you doing the work?"** Talk about the next options: redesign, a temporary workaround, or a joint escalation to agree priorities.
3. **"How do you avoid getting blocked in the first place?"** Map dependencies in week one, talk to the owning teams before committing dates, get it into their planning cycle.
4. **"Did the workaround create tech debt?"** Be honest, and say how and when it was removed.
5. **"How did the relationship with that team end up?"** Ideally better. Mention any repeat collaboration.

## Practise it

1. List projects where you depended on another team. Pick one where the dependency was at real risk.
2. Write down the other team's priorities at the time, fairly. That sentence should appear in your answer.
3. Write the STAR in under 350 words, showing at least two options you considered.
4. Prepare a short answer for "did you escalate?" whichever way it went.
5. Prompt for your own version: *"What did I need from them, and why couldn't they give it? What smaller ask or alternative did I offer? What do I do differently about dependencies now?"*
