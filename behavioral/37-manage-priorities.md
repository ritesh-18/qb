# 37 · How do you prioritise when everything is urgent?

## What they're really asking

Can you stay effective when you have more work than time, and multiple people say their thing is the top priority? They want a clear method, not "I work harder." They also want to see that you communicate trade-offs instead of silently dropping things, and that you involve your manager when priorities truly conflict.

**Amazon leadership principles:** Deliver Results; Bias for Action; Customer Obsession (using customer impact to rank); Earn Trust (being open about what slips).

## What a strong answer shows

- A simple method for ranking: customer and business impact, urgency (what breaks if it waits), effort, and dependencies (who is blocked by you).
- You make the trade-offs visible: you tell people what will slip and why.
- You escalate real conflicts to your manager with a proposal, not a problem.
- You look for ways to reduce work: a smaller version, a workaround, handing something off.
- A specific example where this worked.

## Red flags

- "I just work late until everything is done." Not sustainable, and avoids the real question.
- Doing whatever the loudest person asks.
- Silently dropping tasks and letting people discover it.
- No method, just "I use my judgement."
- Never involving your manager in conflicting priorities.

## A short approach you can adapt (about 30 seconds)

"First, I list everything in one place. Then for each item I ask: what is the impact on customers or the business, what happens if it waits a day or a week, and who is blocked by it. Production issues affecting users come first. Next, things that block other people, since my delay multiplies. Then planned commitments by deadline. If two things truly conflict and they come from different people, I go to my manager with the list and a suggestion, and let them decide. Whatever I decide, I tell the people affected what will slip and when they can expect it."

## A quick way to sort tasks

| | Urgent (breaks or blocks soon) | Not urgent |
|---|---|---|
| **High impact** | Do now (production bug, blocking another team) | Schedule a fixed time (design doc, tech debt with real cost) |
| **Low impact** | Do quickly or hand off (small request, quick answer) | Drop or park, and say so |

This is a version of the Eisenhower matrix. You don't need to name it in the interview; just show the thinking.

## STAR template (for the example)

**Situation (20 seconds).** "In \_\_\_, I had \_\_\_, \_\_\_ and \_\_\_ all marked urgent, from \_\_\_ (people)."

**Task (10 seconds).** "I couldn't do all of them by \_\_\_."

**Action (60 seconds).**
- "I listed them and checked impact and urgency: \_\_\_."
- "I did \_\_\_ first because \_\_\_."
- "For \_\_\_, I found a smaller version / handed it to \_\_\_."
- "I told \_\_\_ that \_\_\_ would slip to \_\_\_. I checked with my manager about \_\_\_."

**Result (20 seconds).** "Outcome: \_\_\_. Nobody was surprised because \_\_\_."

About 2 minutes including the approach.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "On a Monday last quarter, I had three urgent things land at once. Our customer support lead reported that some users were being charged twice for subscription renewals. A partner team needed a new field in our orders API by Wednesday for their release. And my own sprint commitment, a reporting feature, was due Friday for a demo to a large client."

**Task.** "I couldn't do all three properly by their deadlines."

**Action.** "I spent ten minutes looking at each one. The double charge was affecting real customers' money. From logs, about 30 users a day. That came first, no question. The partner team's field was blocking their release, and adding it was small, about half a day, mostly testing. The reporting feature was important but had the most time left.

I started on the double-charge bug, found it was a retry without an idempotency check, and shipped a fix with a test by Monday evening. I also wrote a script to list affected users so support could refund them.

For the partner team, I checked if I could make it smaller. They only needed the field to be readable, not filterable, which cut the work in half. I did it Tuesday morning.

That left the reporting feature with three and a half days instead of five. I told my manager on Tuesday: 'The demo feature is at risk. I can deliver the main report by Friday but not the CSV export.' I asked if the export mattered for the demo. My manager checked with the account manager. It didn't; the client wanted to see the report on screen. So we moved the export to the next week."

**Result.** "The double charge stopped on Monday and support refunded 74 users. The partner team released on time. The demo went ahead on Friday with the main report, and the export shipped the following Wednesday. No one was surprised because I had told them early. What I took away is that asking 'what's the smallest version you actually need?' often makes the conflict disappear."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I was the only AI engineer on a small product team. In one week, three things were urgent. Our LLM provider announced it was retiring the model version we used in 10 days. The sales team wanted a new document-summary feature for a big prospect demo the following week. And our chatbot's monthly API cost had jumped 40 percent, which finance had flagged."

**Task.** "All three were genuinely important, and they came from three different people."

**Action.** "I wrote all three down with impact and deadline. The model retirement had a hard date, and if we missed it, the chatbot would stop working for every user. That went first. The cost spike was hurting the business but not breaking anything for users, so it could wait a few days. The demo had the most room to shrink.

I spent two days on the model migration: switched to the new version, ran our evaluation set, which showed a small quality drop on one category, and adjusted that prompt. While running evals, I noticed the cost jump came from a recent change that sent the full chat history on every turn. I fixed that with a cap on history length, which took about an hour since I was already in that code.

For the demo, I met the sales lead and asked what the prospect cared most about. It was summarising contracts specifically. So I built a version that only handled contracts, not all document types.

Because the sales lead and finance had both told me their item was urgent, I posted a short update in our team channel with the order and the reason, and asked my manager to confirm. My manager agreed."

**Result.** "The migration finished three days before the cut-off. Monthly cost dropped back to about 10 percent above the old level. The contract-only demo went well, and we built the general version later once the prospect signed. Doing the cost fix while I was in the migration code was luck, but writing everything down and looking for overlaps is what made me notice it."

## Likely follow-ups

1. **"What if your manager and a senior stakeholder disagree on priority?"** Make the conflict visible to both, with the trade-offs, and let them decide together. Don't pick sides quietly.
2. **"What if everything really is critical?"** Ask what breaks first, find smaller versions, ask for help or another person, and say clearly what can't be done.
3. **"How do you handle interruptions during focus work?"** Time blocks, a quick "is this urgent?" check, and batching small requests.
4. **"Tell me about a time you got prioritisation wrong."** Have an example where you chose wrong, what it cost, and what you'd now ask earlier.
5. **"How do you keep track of everything?"** A simple list or board, updated daily. Keep it practical.

## Practise it

1. Write your 30-second approach in your own words.
2. Recall a week when several urgent things collided. List them, how you ranked them, and what you told people.
3. Check that your story includes a trade-off you communicated and a smaller version you found.
4. Write your own version with the template and rehearse it in under 2.5 minutes.
