# 08 · Tell me about a time you missed a deadline

## What they're really asking

Everyone misses deadlines. The interviewer wants to know:

- **Do you own it?** Or do you blame the PM, the other team, or "changing requirements"?
- **Did you see it coming?** And when did you tell people? Late surprises hurt more than late delivery.
- **What did you do to limit the damage?**
- **What changed afterwards?** Specifically, how you estimate or communicate now.

The best answers are honest about a real miss with real consequences, and show a specific change in behaviour since.

**Leadership principles:** **Earn Trust** (admitting mistakes), **Deliver Results**, **Ownership**, **Learn and Be Curious**.

## What a strong answer shows

- A genuine miss, with your share of the cause clearly stated
- Early warning: you raised it as soon as you knew, with options
- Damage control: reduced scope, workaround, phased delivery
- A root cause in your own process (estimation, unknowns, dependencies)
- A concrete change you've made since, with evidence it works

## Red flags

- "I've never missed a deadline" (not believable at SDE-2)
- The miss was entirely someone else's fault
- You found out it would be late on the due date and told people then
- A trivial miss (one day late on a low-stakes ticket) chosen to look safe
- Learning is generic: "I learned to communicate better"

## STAR template

Total: about 2 minutes. Spend more time than usual on the learning.

**Situation (about 20 seconds)**
> "At \_\_\_, I committed to deliver \_\_\_ by \_\_\_. It mattered because \_\_\_."

**Task (about 10 seconds)**
> "I was responsible for \_\_\_ and gave the estimate of \_\_\_."

**Action (about 50 seconds)**
> "Around \_\_\_ (when), I realised \_\_\_ (what went wrong). The cause was \_\_\_ (honest root cause, including your part). I \_\_\_ (who you told, when, what options you offered). To limit the impact, I \_\_\_."

**Result (about 20 seconds)**
> "We delivered \_\_\_ (how late, in what form). The impact was \_\_\_."

**Learning (about 20 seconds)**
> "What I changed: \_\_\_ (specific practice). Since then, \_\_\_ (evidence it works)."

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "At my fintech company, I committed to deliver an integration with a new bank's settlement API by the end of a quarter, so that merchants using that bank could see automatic reconciliation. Our sales team had told two large merchants it would be ready at the start of the next quarter.
>
> **Task.** I was the only engineer on it. I estimated three weeks, based on our previous two bank integrations.
>
> **Action.** In week two, I discovered the bank's API didn't give a stable transaction reference across their settlement file and their real-time API. For some transactions, the reference was truncated to 12 characters in the file. Our matching logic assumed a stable reference. Fixing it needed a fuzzy matching step on amount, timestamp and partial reference, plus a lot of testing, because a wrong match means money shown against the wrong order.
>
> My honest mistake was the estimate. I'd assumed this bank was like the previous two, and I hadn't looked at real sample files before committing. I'd only read the API documentation.
>
> As soon as I understood the problem, I told my manager and the PM the same day. I gave them two options: ship on time with automatic matching for about 85% of transactions and the rest shown as 'needs review', or ship two weeks late with full matching. The PM chose a third option after talking to sales: tell the two merchants about a two-week delay, because a partial feature would have created more support tickets. I helped write the note to the merchants explaining the reason.
>
> **Result.** I delivered 12 working days late. The fuzzy matching correctly matched about 99.6% of transactions in the first month, and the rest went to a review queue. The merchants were unhappy about the delay but accepted it because they were told early and given a clear date.
>
> **Learning.** I changed how I estimate any integration with an external party. Before giving a date, I ask for real sample data and spend a day on a spike to test my assumptions. I also give a range, for example 'three to five weeks, and I'll firm it up after the spike'. For the next two bank integrations, the spike found one issue each in the first two days, and both shipped within the range I gave."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "I committed to launch a feature that automatically tagged incoming support tickets by category, using an LLM, by the end of a sprint. The support operations team planned to use the tags to change how tickets were routed from the following Monday.
>
> **Task.** I owned the feature end to end and estimated one two-week sprint.
>
> **Action.** The model part worked quickly. On a test set of 200 tickets, the tags were correct about 90% of the time. What I hadn't planned for was the taxonomy. The ops team had 38 categories, and when I showed them the errors, about half weren't model errors. The categories themselves overlapped, so two ops leads disagreed on the right tag for the same ticket. I couldn't hit their accuracy target until they fixed the category list.
>
> My mistake was treating the categories as fixed input instead of checking with the people who'd use them. I'd also left the full review with ops until the last three days of the sprint.
>
> I told the ops lead and my manager on the Wednesday of the second week, with the data showing the disagreement. I suggested two options: launch Monday with tags shown only as suggestions, not used for routing, or wait until the categories were cleaned up. They chose suggestions first. I ran a one-hour session with the two ops leads to merge overlapping categories, which brought it down to 24.
>
> **Result.** Routing based on tags went live about two and a half weeks later than planned. With the cleaned-up categories, agreement between the model and ops leads went to about 93%. The ops team had to keep manual routing for those two and a half weeks.
>
> **Learning.** For any classification feature now, I start by having two people label the same 50 examples independently. If they don't agree with each other, the model can't either. I did this on the next project, a priority classifier, and found the problem in the first two days instead of the last three."

## Likely follow-ups

1. **"When exactly did you know it would be late, and when did you tell people?"** The gap between these should be small, ideally the same day. Be honest if it wasn't.
2. **"Could you have worked harder to make it?"** Show judgement: "Maybe with a lot of extra hours, but at the cost of skipping tests on money-matching code. I didn't think that was the right trade-off."
3. **"What did your manager say?"** Share honestly, including any criticism, and how you took it.
4. **"How do you estimate now?"** Describe your process: spike for unknowns, ranges, buffer for dependencies, regular re-estimation.
5. **"Has it happened again?"** It's fine to say yes, with a smaller miss, and show how you caught it earlier.

## Practise it

1. Pick a real miss where you were part of the cause. If none comes to mind, think about launches that slipped by a week or more.
2. Write the root cause in one sentence that starts with "I". If you can't, pick another story.
3. Write the STAR in under 350 words, with at least 50 words on the learning.
4. Make sure the learning is a practice you can describe, not a value ("I estimate with a spike day and a range", not "I'm more careful now").
5. Prompt for your own version: *"What assumption did I make that turned out wrong? How many days passed between knowing and telling? What do I do differently now, and when did that help?"*
