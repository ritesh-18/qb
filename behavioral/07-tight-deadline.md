# 07 · Tell me about a time you delivered under a tight deadline

## What they're really asking

"When time is short, do you make smart trade-offs, or do you just work all night and hope?" Every team faces deadlines: a sale event, a regulatory date, a customer launch. The interviewer wants to see:

- How you **scoped**: what you cut, what you kept, and who agreed
- How you **managed risk**: testing, rollout, fallback
- How you **communicated**: did stakeholders know the status and the trade-offs?
- Whether you protected quality where it mattered

Working long hours isn't the impressive part. Making good decisions about what to build is.

**Leadership principles:** **Deliver Results**, **Bias for Action**, **Frugality** (doing more with less), **Insist on the Highest Standards** (not cutting the wrong corners).

## What a strong answer shows

- A real deadline with a real reason (external event, contract, regulation)
- Explicit scoping: a must-have list and a later list, agreed with the stakeholder
- Risk management: feature flags, staged rollout, monitoring, rollback plan
- Regular, honest status updates
- Delivery, with numbers, and what you did afterwards to pay back any shortcuts
- Sustainable effort, or honest acknowledgement if it wasn't

## Red flags

- The only strategy was "I worked 16-hour days"
- Cutting testing or security without telling anyone
- The deadline was artificial and you never questioned it
- Shortcuts that were never cleaned up
- Credit taken for a team effort, or blame given for delays

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, we needed \_\_\_ (deliverable) by \_\_\_ (date), because \_\_\_ (reason: sale, regulation, client). We had \_\_\_ (time available) for work we'd estimated at \_\_\_."

**Task (about 10 seconds)**
> "I was responsible for \_\_\_."

**Action (about 65 seconds)**
> "First, I \_\_\_ (broke the work down, separated must-haves from nice-to-haves). I agreed with \_\_\_ (PM, manager) to drop or defer \_\_\_. To reduce risk, I \_\_\_ (flags, rollout, fallback). I kept everyone updated by \_\_\_. The hardest moment was \_\_\_, and I \_\_\_."

**Result (about 25 seconds)**
> "We shipped on \_\_\_. \_\_\_ (outcome numbers). Afterwards, I \_\_\_ (cleaned up the shortcuts). I learned \_\_\_."

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "At an e-commerce company, about three and a half weeks before our big Diwali sale, the business decided to launch a 'pay later' option with a lending partner. The partner's integration usually took around six weeks in our estimates. Missing the sale meant missing the biggest traffic of the year.
>
> **Task.** I was the backend owner for the checkout integration, working with one other backend engineer, a frontend engineer and the partner's team.
>
> **Action.** On day one, I listed everything the full integration needed: eligibility check, payment authorisation, refunds, partial cancellations, settlement reconciliation, and an admin view. Then I sat with the PM and asked what had to work on sale day. We agreed eligibility, authorisation and full refunds were must-haves. Partial cancellations and the admin view could wait two weeks after the sale; during that time, ops would handle partial cancellations manually through the partner's portal, which they agreed to.
>
> To manage risk, I put the whole feature behind a flag that could be turned on per percentage of users. I built a timeout and fallback: if the partner's eligibility API took longer than 800 milliseconds, we simply didn't show the option, so checkout couldn't slow down. I also asked the partner for their rate limit early. It turned out to be lower than our sale peak, so we agreed on caching eligibility per user for 10 minutes.
>
> I sent a short status note every evening to the PM and my manager with three lines: done, next, risks. The hardest moment was in week three, when the partner's sandbox behaved differently from production for refunds. I flagged it the same day, and we agreed to launch with refunds via a manual ops flow for the first 48 hours, while their team fixed it.
>
> **Result.** We launched to 10% of users four days before the sale, ramped to 100% two days before, and handled the sale with no checkout incidents. Pay later was used in a little over 3% of orders during the sale week. In the two weeks after, I built the partial cancellation flow and removed the manual refund workaround. My learning was that most of the time saved came from the first-day scoping conversation, not from coding faster."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "Our biggest customer, an online education company, asked for AI-generated summaries of support conversations to be live before their admissions season, which was three weeks away. Their contract renewal was in the same month, and our sales head made it clear the feature mattered for it.
>
> **Task.** I was the only AI engineer available, with help from a frontend engineer for two days a week.
>
> **Action.** I first wrote down what 'live' meant for the customer, by asking their support manager directly on a call. They needed a summary at the top of long conversations, in English and Hindi-English mixed text. They didn't need summaries for short conversations, editing, or search over summaries. That cut the scope in half.
>
> I chose an existing mid-sized model instead of fine-tuning anything, because there wasn't time to build training data. I built a quick eval: 80 real conversations from their account, with summaries written by two of their agents. I graded with a simple rubric: does the summary contain the student's issue, what was promised, and the current status. The first prompt scored around 60%. I iterated on the prompt using failure cases and reached about 85% in five days.
>
> For risk, I only generated summaries for conversations with more than 8 messages, added a 'summary may be inaccurate' label, and gave agents a thumbs-down button that logged failures. I also capped cost by summarising asynchronously after each new message batch, not on every page view.
>
> **Result.** We launched for that customer two days before admissions opened. Over the first month, about 9% of summaries got a thumbs-down, and I fixed the two biggest failure patterns in the following sprint. The contract was renewed, though I can't claim that was only because of this feature. Afterwards, I turned the rushed eval into a proper test set and moved the prompt into our versioned prompt system. What I learned: asking the customer directly what 'done' meant saved more time than anything technical."

## Likely follow-ups

1. **"What did you cut, and how did you decide?"** Explain the must-have versus later list, and who agreed to it. This is the core of the answer.
2. **"Did you work extra hours?"** Be honest. "Yes, a few late evenings in the last week. I tried to keep it to that week, and I took a day off after the launch." Don't glorify overwork.
3. **"What corners did you cut, and did you go back?"** Name them, and how you cleaned them up. If you didn't, say what you'd do now.
4. **"What would you have done if you couldn't make it?"** "I'd have told the PM as early as possible with options: launch with fewer features, launch to fewer users, or move the date."
5. **"How did you keep quality up?"** Feature flags, fallbacks, focused tests on the critical path, monitoring from day one.

## Practise it

1. Find a story with a real external deadline. Write down what you cut and who agreed.
2. Write the STAR in under 350 words. Make sure "scoping" and "risk" each get at least two sentences in the Action.
3. Remove any sentence about hours worked unless it's balanced with what you'd do differently.
4. Practise answering "what would you have done if you'd missed it?" in under 30 seconds.
5. Prompt for your own version: *"What was the one conversation that made the deadline possible? What did I deliberately not build? How did I make sure a shortcut couldn't hurt users?"*
