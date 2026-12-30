# 22 · Tell me about a decision you made without enough data

## What they're really asking

Can you act when the picture is incomplete, without being reckless? In real work, you rarely get all the data you want. They want to see that you can separate what you know from what you're guessing, make a sensible call, protect against being wrong, and correct course quickly.

**Amazon leadership principles:** Bias for Action ("many decisions are reversible and don't need extensive study"); Are Right, A Lot; Ownership; Earn Trust (being open about the uncertainty).

## What a strong answer shows

- You knew what data was missing and why you couldn't wait for it (cost of delay).
- You used whatever signal you could get cheaply: logs, a small sample, a quick chat with users, past incidents.
- You thought about whether the decision was reversible (a "two-way door") or not (a "one-way door").
- You set up a way to learn fast after deciding: a metric, a review date, a kill switch.
- You told people it was a judgement call, not a certainty.

## Red flags

- "I went with my gut" with no reasoning at all.
- The opposite: you waited weeks for perfect data while a problem burned.
- Hiding the uncertainty from your manager or stakeholders.
- No follow-up. You decided and never checked if you were right.
- The decision turned out wrong and you blame the missing data.

## STAR template

**Situation (20 seconds).** "We had to decide \_\_\_ by \_\_\_. The data we wanted was \_\_\_, but it wasn't available because \_\_\_."

**Task (10 seconds).** "I was responsible for \_\_\_. Waiting would have cost \_\_\_."

**Action (60 to 70 seconds).**
- "What I did know: \_\_\_. What I didn't: \_\_\_."
- "I got a rough signal by \_\_\_ (sampling, a quick query, asking 5 users, a past incident)."
- "I checked if it was reversible: \_\_\_."
- "I chose \_\_\_, and I told \_\_\_ it was a judgement call with these risks."
- "I set up \_\_\_ (metric, alert, review in 2 weeks) to find out quickly if I was wrong."

**Result (20 seconds).** "It turned out \_\_\_. We adjusted by \_\_\_. What I learned about deciding under uncertainty: \_\_\_."

About 2 minutes in total.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "I work on the payments team at a fintech startup. One Friday evening, our UPI payment success rate dropped from about 96 percent to 88 percent. The payment gateway's status page showed everything green, and their support said they'd investigate by Monday. We had two gateways integrated, but all traffic was on the primary because the secondary had higher fees."

**Task.** "I was on call. The question was whether to shift traffic to the secondary gateway. The data I wanted was a clear root cause from the primary, and I also didn't know how the secondary would behave at full volume, since it had only ever handled about 5 percent of traffic in tests."

**Action.** "I split what I knew from what I didn't. I knew failures were clustered on two specific banks, and that they were timeouts at the gateway, not declines from the bank. I didn't know if the secondary had the same issue with those banks.

So I got a small signal fast. I routed 10 percent of traffic for those two banks to the secondary for 15 minutes. Success on that slice was 95 percent. That was a small sample, a few hundred transactions, but it was a strong difference.

The decision was reversible within a minute, since routing was a config flag. The cost of being wrong was higher fees, roughly ₹8,000 for the weekend, against failed payments that were costing users and our merchants much more. I moved traffic for the affected banks only, not everything, and posted in the incident channel: 'This is a judgement call on limited data. Here's what I saw. I'll check the numbers every hour and roll back if secondary success drops below 93 percent.' I also messaged my manager so they weren't surprised."

**Result.** "Success rate came back to about 95 percent within 20 minutes and held over the weekend. On Monday the gateway confirmed a problem with their connection to one bank partner. Afterwards, I proposed automatic failover per bank based on success rate, which we built the next sprint. What I took away: when a decision is cheap to undo, get a small real signal and move, rather than waiting for a perfect answer."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "We were launching an AI feature that wrote first drafts of product descriptions for sellers on a marketplace. We had to choose between two models before launch. I wanted proper evaluation on thousands of real listings across categories, but we only had two weeks and no labelled data for most categories."

**Task.** "I owned the model choice and the launch quality."

**Action.** "I was clear about the gap. We had good evaluation data for electronics and fashion, about 400 examples, but almost nothing for categories like home decor and groceries.

I did three cheap things. First, I ran both models on the 400 labelled examples. Model A was slightly better, 82 percent against 79 percent acceptable drafts. Second, for the unlabelled categories, I took 50 listings from each and did a quick side-by-side myself with one seller-support teammate, about two hours of work. Model A again looked better, but this was a tiny, biased sample, and I said so in the decision doc. Third, I checked reversibility. Model choice sat behind a config, and drafts were always editable by sellers, so a bad draft was annoying but not harmful.

I picked Model A. To learn after launch, I tracked one metric that needed no labels: how much sellers edited the draft before publishing, by category. I set a rule: if the edit rate for any category went above 60 percent, we would review that category."

**Result.** "After two weeks, most categories had edit rates around 30 to 40 percent. Groceries was at 72 percent: the model kept inventing nutritional claims. My small sample had missed this. We switched groceries to a stricter prompt that only used fields from the seller's form, and its edit rate fell to about 35 percent. The lesson for me was that when you can't measure before launch, you must decide in advance what you'll measure after launch and what will make you change course."

## Likely follow-ups

1. **"How did you know it was reversible?"** Be specific: a config flag, a feature toggle, an editable draft. If it wasn't fully reversible, explain how you limited the blast radius.
2. **"What would have made you wait for more data?"** A good answer: "If the decision affected money movement permanently, user data deletion or a public contract, I'd have slowed down."
3. **"What if you had been wrong?"** Explain your rollback trigger and what you'd have told people.
4. **"How did you communicate the uncertainty?"** Quote the kind of message you sent. Interviewers like people who say "this is my best guess" plainly.
5. **"Tell me about a time you decided without data and were wrong."** Have one ready. Show the recovery and the lesson, not excuses.

## Practise it

1. Find a moment in your work where you didn't have the full picture: an incident, a launch, a vendor choice. Write it using the template.
2. Underline the sentence where you name the missing data. If you can't find it, your story isn't about this question yet.
3. Add the "how I'd find out if I was wrong" part. It is the part most candidates forget.
4. Rehearse in under 2 minutes, then practise the follow-up "what if you were wrong?" out loud.
