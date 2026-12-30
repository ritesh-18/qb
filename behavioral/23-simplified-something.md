# 23 · Tell me about a time you simplified a complex system or process

## What they're really asking

Do you reduce complexity, or add to it? Good engineers remove code, steps and moving parts when they no longer earn their place. They also want to see that you understood the old system well enough to know what was safe to remove.

**Amazon leadership principles:** Invent and Simplify; Frugality; Dive Deep; Ownership.

## What a strong answer shows

- You understood why the complex thing existed before you touched it. Often it was built for a reason that no longer applies.
- You measured the cost of the complexity: incidents, onboarding time, deploy time, hours lost.
- Your simplification removed something rather than wrapping it in another layer.
- You managed risk while simplifying: migration plan, tests, staged rollout.
- The result is measurable and other people benefited.

## Red flags

- "I rewrote it from scratch in a new framework." Rewrites are often the opposite of simplifying.
- You removed something and broke a use case you didn't know about.
- Simplification only made it simpler for you, not for the team or users.
- No numbers on before and after.
- Calling previous engineers stupid. They usually had constraints you can't see.

## STAR template

**Situation (20 seconds).** "We had \_\_\_ (system or process). It had grown to \_\_\_ (number of services, steps, config files). It caused \_\_\_ (pain in numbers)."

**Task (10 seconds).** "I took on \_\_\_ because \_\_\_."

**Action (60 to 70 seconds).**
- "First I found out why it was built this way: \_\_\_."
- "I found that \_\_\_ no longer applied / \_\_\_ was used by only \_\_\_."
- "I proposed \_\_\_ (merge, delete, replace with standard tool)."
- "I made it safe by \_\_\_ (tests, shadow run, staged migration)."
- "I brought people along by \_\_\_."

**Result (20 seconds).** "We went from \_\_\_ to \_\_\_. Deploy time / incidents / onboarding fell from \_\_\_ to \_\_\_."

About 2 minutes in total.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "Our notification system at a food delivery company had grown into four services: one for SMS, one for email, one for push, and a 'router' service that decided which to call. Each had its own retry logic, its own database table and its own deploy pipeline. A new notification type took about a week to add, because you touched three or four repos. We'd also had three incidents in six months where retries in two services sent duplicate SMSes."

**Task.** "I was adding order-delay alerts and hit this pain directly. I offered to simplify the setup as part of that work, and my manager gave me three sprints."

**Action.** "First I talked to two engineers who had built it. The split existed because, two years earlier, SMS and email were owned by different teams with different on-call rotations. That reason was gone: one team owned all of it now.

I proposed a single notification service with one queue, one retry policy and pluggable channel senders. Each sender was a small class with a 'send' method. Templates moved into one table keyed by notification type and channel. I also added an idempotency key per notification, which fixed the duplicate-SMS problem at its root rather than in each service.

To make it safe, I ran the new service in shadow mode for a week. It received every event, decided what it would send, and logged it without sending. I compared its decisions to the old system's actual sends. That caught two differences: a legacy rule that suppressed SMS between 10 pm and 8 am IST, which wasn't documented anywhere, and a special case for one enterprise client. I added both. Then we migrated one notification type per day."

**Result.** "We went from four services and four pipelines to one. Adding a new notification type now takes about a day. Duplicate sends went to zero in the following six months. We also cut about ₹25,000 a month in hosting. The shadow run is what I'm proudest of: without it, we'd have woken up customers at 2 am."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "Our document Q&A product had an agent pipeline with five LLM calls per question: rewrite the query, decide which tool to use, retrieve, check if the retrieved chunks were relevant, and then answer. It had been built quickly using an agent framework. Answers took 9 to 12 seconds, cost about ₹2 each, and when something went wrong it was very hard to tell which step failed."

**Task.** "I was asked to bring latency under 4 seconds. I suspected that the fix was fewer steps, not a faster model."

**Action.** "I logged each step's input and output for 500 real questions. Three things showed up. The tool-choice step picked 'search documents' 97 percent of the time, because we had only one real tool. The relevance-check step dropped chunks in under 5 percent of cases, and in those cases the final answer was often still fine. And the query rewrite helped on short, vague questions but made long, specific ones worse.

So I removed the tool-choice step, removed the relevance check, and only rewrote queries under eight words. That left two LLM calls in the common case. I also replaced the agent framework with about 150 lines of plain TypeScript, so each step was a normal function we could log and test.

To check quality, I ran our evaluation set of 250 questions on both pipelines. The new one scored 84 percent against 85 percent for the old. I showed the team that one-point difference along with the latency and cost gains, and we agreed it was worth it."

**Result.** "Median latency dropped to about 3.5 seconds and cost to roughly ₹0.80 per question. Debugging became much easier: we could see exactly which call produced a bad answer. Two months later, a new engineer added a second tool in two days, which would have been painful in the old setup."

## Likely follow-ups

1. **"How did you know it was safe to remove?"** Talk about logs, usage data, shadow runs and asking the original authors.
2. **"Did anyone resist?"** Usually someone did. Explain how you addressed their concern rather than overriding it.
3. **"What did you lose by simplifying?"** Be honest: flexibility, a small quality drop, a feature nobody used.
4. **"How do you stop it from becoming complex again?"** Mention design reviews, a short architecture doc, or a rule like "one way to send a notification."
5. **"When is complexity justified?"** Show balance: when there are truly different scaling needs, owners or failure domains.

## Practise it

1. List three things in your current work that are more complex than they need to be. Pick one you actually changed.
2. Write the before and after in numbers. If you don't have numbers, estimate and label them as estimates.
3. Make sure your Action includes "why it existed" before "what I removed."
4. Rehearse aloud in 2 minutes, and practise answering "what did you lose?"
