# 31 · How do you handle disagreements in code review?

## What they're really asking

Code review is where engineers disagree most often, in writing, where tone is easy to misread. They want to see that you separate important issues from preferences, argue with reasons, stay respectful, know when to move the discussion off the PR, and can accept being overruled. Both sides count: when you are the reviewer and when you are the author.

Like question 24, this has two parts. Give your approach briefly, then a specific example.

**Amazon leadership principles:** Have Backbone; Disagree and Commit; Insist on the Highest Standards; Earn Trust.

## What a strong answer shows

- You separate "must fix" (bugs, security, data loss) from "nice to have" (style, naming), and only fight hard for the first.
- You argue with facts: a failing test, a benchmark, a link to a known issue.
- You switch from comments to a call when a thread goes past two or three rounds.
- You can be convinced. Your example ideally includes you changing your mind, or at least acknowledging the other view's merit.
- You care about the relationship and the codebase, not about winning.

## Red flags

- "I just approve to avoid conflict." Not owning quality.
- "I keep commenting until they change it." Not respecting time or people.
- Every story is about you being right and the other person being wrong.
- Fighting over formatting that a linter should handle.
- Escalating a code-style argument to a manager.

## A short approach you can adapt (about 25 seconds)

"I label my comments: 'blocking' for bugs, security or data issues, and 'nit' or 'suggestion' for the rest, so the author knows what matters. If we disagree on something blocking, I explain the risk with evidence, like a test case. If it goes back and forth more than twice, I move to a quick call. If we still disagree and it isn't a correctness issue, I let the author decide, since they own the code. For recurring style debates, I suggest a lint rule so we never argue about it again."

## STAR template (for the example)

**Situation (20 seconds).** "I was reviewing / authoring a PR for \_\_\_. We disagreed about \_\_\_."

**Task (10 seconds).** "It mattered because \_\_\_."

**Action (60 seconds).**
- "My view was \_\_\_, because \_\_\_. Their view was \_\_\_, because \_\_\_."
- "I \_\_\_ (wrote a test, ran a benchmark, moved to a call)."
- "We agreed to \_\_\_."

**Result (20 seconds).** "The outcome was \_\_\_. Afterwards, we \_\_\_ (added a guideline, lint rule)."

About 2 minutes including the approach.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "A teammate, a senior engineer with more experience than me, raised a PR that added retries to our call to the SMS provider. The retry was three attempts with no delay between them, and it wasn't idempotent: if the provider had actually sent the SMS but the response timed out, we would send it again. These were OTP messages for login."

**Task.** "I believed this would cause duplicate OTPs and, during a provider slowdown, three times the load hitting a struggling provider. I was the reviewer, and this felt like a real 'blocking' issue, not a style preference."

**Action.** "I wrote one comment, marked as blocking, explaining both risks with a specific scenario. He replied that duplicate OTPs were harmless, since the latest one works, and the provider was usually fast.

Rather than go back and forth in comments, I did two things. I checked our provider's dashboard and found that in the past month there were two windows where its p99 response time went above our 3-second timeout. Then I wrote a short test using a fake provider that delayed responses, showing that during a slowdown, our request rate to the provider tripled.

I sent him a message: 'Got 10 minutes? I think we're both partly right.' On the call, I agreed that duplicate OTPs were mostly harmless for users, which was a fair point. But he agreed the load multiplication during an outage was a real problem. We settled on retries with exponential backoff and jitter, meaning increasing random delays between attempts, and only on connection errors, not on timeouts. He also suggested a circuit breaker, which I hadn't thought of."

**Result.** "He updated the PR, and it shipped the next day. A month later the SMS provider had a 20-minute slowdown, and our circuit breaker opened instead of hammering them. Afterwards, I wrote a short team guideline on retries, and he reviewed it. What I learned is that a quick call plus a concrete test settles most disagreements faster than a long comment thread."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I raised a PR that changed how we split documents into chunks for our retrieval system. I switched from fixed 500-token chunks to splitting by headings and paragraphs. A teammate reviewing it disagreed strongly. She said heading-based chunks would vary too much in size, and some would be too large for the context window."

**Task.** "I was the author. I believed my change improved answer quality, but her concern about size was reasonable."

**Action.** "Instead of defending my change in comments, I said: 'Fair point, let me check.' I ran a quick analysis over our 3,000 documents. She was right that some chunks were huge: about 4 percent were over 2,000 tokens, mostly from long tables.

I also ran our retrieval evaluation, 200 questions with known correct documents. My version improved the hit rate, meaning the correct document appeared in the top five results, from 78 percent to 85 percent. So both of us had a point.

I posted both numbers in the PR and suggested a combined approach: split by headings, then split any chunk over 800 tokens with a small overlap. She agreed and suggested tables be kept whole but summarised for the embedding. I added that."

**Result.** "The final version scored an 86 percent hit rate with no oversized chunks. The PR took two extra days, but the result was better than either of our starting positions. We added the chunk-size analysis as a script in the repo so future chunking changes come with numbers by default."

## Likely follow-ups

1. **"What if the other person is more senior?"** Respect experience, but argue on evidence. Seniority doesn't decide correctness. If it's their call and not a correctness issue, commit.
2. **"What if a reviewer blocks your PR on a preference?"** Ask if it's blocking. Offer to discuss, and suggest a team guideline so it's settled once.
3. **"How do you write review comments that don't feel harsh?"** Ask questions, explain the why, suggest code, and mention what's good too.
4. **"Tell me about a review where you were wrong."** Have one ready. It shows you can be convinced.
5. **"How do you handle a PR that is too big to review well?"** Ask to split it, or review the design first in a call.

## Practise it

1. Write your 25-second approach in your own words.
2. Find one review disagreement where the outcome was better than either starting view. Those are the strongest stories.
3. Make sure your example has evidence (a test, numbers) and a move off the PR thread.
4. Write your own version with the template and rehearse the full answer in under 2.5 minutes.
