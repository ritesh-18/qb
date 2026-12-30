# 21 · Tell me about a hard technical trade-off you made

## What they're really asking

They want to see engineering judgement. Every real system trades something for something else: speed for consistency, delivery time for quality, cost for latency, flexibility for simplicity. An SDE-2 is expected to notice the trade-off, name the options, pick one for clear reasons and live with the cost.

**Amazon leadership principles:** Are Right, A Lot; Dive Deep; Think Big (sometimes); Bias for Action; Frugality when cost is part of the trade-off.

## What a strong answer shows

- You saw at least two real options, and both had merit. A trade-off where one side was obviously stupid is not a trade-off.
- You named what you were giving up, out loud, before choosing.
- You used data, constraints or a quick experiment to decide, not taste.
- You made the decision reversible where possible, or added a safety net.
- You can say what happened afterwards, including whether the cost you accepted ever hurt you.

## Red flags

- "We chose Kafka because it's the industry standard." That is a fashion choice, not a trade-off.
- No downside mentioned. Interviewers assume you didn't see it.
- The decision was really your tech lead's, and you just implemented it.
- You can't say what you would do differently with hindsight.
- Long technical lecture with no decision and no outcome.

## STAR template

**Situation (20 seconds).** "We were building \_\_\_ for \_\_\_ users. The constraint was \_\_\_ (deadline, budget, latency target, team size)."

**Task (10 seconds).** "I had to decide between \_\_\_ and \_\_\_. I owned this decision because \_\_\_."

**Action (60 to 70 seconds).**
- "Option A gave us \_\_\_ but cost us \_\_\_."
- "Option B gave us \_\_\_ but cost us \_\_\_."
- "To decide, I \_\_\_ (measured, prototyped, asked the user, checked the SLA)."
- "I chose \_\_\_ because \_\_\_ mattered more than \_\_\_ for this use case."
- "To reduce the risk of the downside, I \_\_\_ (feature flag, fallback, a written note on when to revisit)."

**Result (20 seconds).** "Outcome in numbers: \_\_\_. The cost we accepted showed up as \_\_\_ / never showed up. If I did it again, I'd \_\_\_."

Keep the whole answer to about 2 minutes. Spend most of it on the reasoning, since that is what is being scored.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "At my current company I work on the order service for a grocery delivery app. We had a feature where the app shows 'only 3 left' on product cards. Stock lived in Postgres, and every product listing call was reading stock directly. At evening peak, around 1,800 requests per second, the stock query was adding about 120 ms at p99 and the database CPU was sitting at 80 percent."

**Task.** "I was asked to fix the latency. The obvious fix was caching, but stock is exactly the thing you don't want to be stale. I owned the design."

**Action.** "I wrote down two options. Option one: keep reading stock from the database but add a read replica. That keeps stock nearly accurate, but replicas lag by a second or two anyway, and it doubled database cost. Option two: cache stock counts in Redis with a 10-second TTL. Much faster and cheaper, but the listing page could show 'in stock' for an item that sold out a few seconds ago.

So the question was: what is the real harm of showing stale stock on a listing page? I checked with the product manager and looked at our data. The listing page is only a hint. The actual reservation happens at checkout against the database, inside a transaction. So stale data on listing means, at worst, a user adds an item and then sees 'sold out' at checkout. I pulled numbers: items going from in stock to zero within a 10-second window happened on about 0.3 percent of listing views at peak.

I chose the cache. To limit the downside, I did two things. First, when stock dropped below 5, we skipped the cache and read from the database, because that's where accuracy matters. Second, checkout already handled the out-of-stock case, but the error message was ugly, so I improved it to suggest similar items."

**Result.** "p99 latency on listing dropped from about 310 ms to 190 ms, and database CPU at peak fell to around 45 percent. We didn't add a replica, which saved roughly ₹40,000 a month. Checkout 'sold out' errors went up slightly, as expected, but stayed under 0.5 percent. With hindsight, I'd have added a metric for 'sold out at checkout after cached listing' from day one, because I had to add it a week later to prove the trade-off was fine."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I built a support chatbot for an edtech company that answered questions about course content and refunds, using retrieval-augmented generation, meaning we fetch relevant documents and give them to the model with the question. Answers were good, but each one took about 7 seconds and cost around ₹1.8 because we were using the largest model for everything."

**Task.** "Leadership wanted it rolled out to all 2 lakh active learners. At that volume the cost was going to be a problem. I had to decide how to cut cost and latency without hurting answer quality."

**Action.** "I looked at three options. One: switch everything to a smaller, cheaper model. Two: keep the large model and add a cache for repeated questions. Three: route queries, sending simple ones to a small model and hard ones to the large one.

I built an evaluation set of 300 real questions with reference answers, graded by two support agents. The small model alone scored 71 percent against 89 percent for the large one, mainly failing on refund policy questions with conditions. Caching helped less than I hoped: only about 12 percent of questions were close repeats.

So I went with routing. A cheap classifier put each question into 'factual lookup' or 'policy or reasoning'. Factual went to the small model, which scored 87 percent on that subset. The trade-off I accepted was more moving parts: two models, a classifier, and a new way to fail if the classifier got it wrong. To manage that, I biased the classifier to send anything uncertain to the large model, and logged every routing decision."

**Result.** "About 65 percent of traffic went to the small model. Average cost per answer fell to roughly ₹0.70 and median latency to around 3 seconds. Overall eval score was 88 percent, nearly the same as before. The extra complexity did bite once: a prompt change broke the classifier's output format and everything went to the large model for a day. Cost spiked but users were fine, which is the failure direction I had chosen on purpose."

## Likely follow-ups

1. **"What would have made you choose the other option?"** Have a clear answer: "If stock accuracy had legal or money implications on listing, like flash sales with limited units, I'd have chosen the replica." This shows the decision was conditional, not dogma.
2. **"Who disagreed, and how did you convince them?"** Name a real concern someone raised and how data or a safety net addressed it.
3. **"How did you measure the downside?"** Mention the metric you watched. If you added it late, say so honestly.
4. **"Was this decision reversible?"** Explain the flag or config that let you switch back. Interviewers like two-way doors.
5. **"What would you do at 10 times the scale?"** Show you know where your choice breaks: cache stampedes, routing classifier cost, and so on.

## Practise it

1. Write one trade-off story from your own work using the template. List both options with their cost before writing anything else.
2. Say it aloud with a timer. If the Situation takes more than 30 seconds, cut it.
3. Ask a friend to play devil's advocate for the option you didn't pick. Practise answering calmly with data.
4. Prepare a second, smaller trade-off (for example, a library choice) in case they ask for another.
