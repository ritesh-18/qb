# 32 · Tell me about an AI or LLM feature that didn't work as expected

## What they're really asking

AI features fail in ways normal software doesn't: they work in a demo and fall apart on real data, they make things up (hallucinate), they cost more than planned, or users don't trust them. The interviewer wants proof that you have shipped AI to real users, noticed when it wasn't working, found out why, and responded sensibly. They also want to hear what you'd do differently, because that shows you've learned the real lessons of AI engineering.

This question is common for AI engineer roles and increasingly for backend roles that touch LLMs.

**Amazon leadership principles:** Learn and Be Curious; Dive Deep; Ownership; Earn Trust (being honest about failure); Customer Obsession.

## What a strong answer shows

- A specific failure mode, named clearly: hallucination, poor retrieval, latency, cost, prompt injection, drift, low adoption.
- How you detected it: evaluation, user feedback, logs, a metric.
- A root cause analysis, not "the model was bad."
- A fix that addresses the cause: better retrieval, guardrails, narrower scope, human review, a different approach entirely.
- A lesson you now apply, ideally about evaluation before launch.

## Red flags

- Blaming the model or the vendor with no analysis.
- "We fixed it by improving the prompt" with no detail on what or how you knew it was better.
- No evaluation at all, before or after.
- A failure with no user impact and nothing learned.
- Not admitting your part in the failure.

## STAR template

**Situation (20 seconds).** "We built \_\_\_ (AI feature) to \_\_\_ for \_\_\_ users. It used \_\_\_ (model, RAG, agent)."

**Task (10 seconds).** "My role: \_\_\_. We expected \_\_\_."

**Action (60 to 70 seconds).**
- "What went wrong: \_\_\_. We noticed through \_\_\_."
- "I investigated by \_\_\_ (reading 100 failed cases, tracing each step)."
- "The root cause was \_\_\_."
- "I fixed it by \_\_\_, and checked the fix with \_\_\_."

**Result (20 seconds).** "After the fix: \_\_\_. What I'd do differently from day one: \_\_\_."

About 2 minutes in total.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "I'm a backend engineer on an e-commerce team. We added an LLM feature that generated a short 'review summary' on product pages: pros and cons from customer reviews. I owned the backend pipeline: fetching reviews, calling the LLM, caching the result."

**Task.** "We expected it to run as a nightly batch for about 2 lakh products, at a planned cost of around ₹50,000 a month."

**Action.** "After the first week, two problems showed up. The bill was about four times the estimate. And product managers found summaries that mentioned problems from reviews of a different product variant, for example complaints about a 64 GB phone showing on the 128 GB page.

For cost, I looked at our call logs. We were regenerating summaries for every product every night, even when no new reviews had come in. Around 85 percent of products had no new reviews on a given day. I changed the batch to only regenerate when the review count changed by more than 10 percent or at least five new reviews arrived. I also capped input at the 100 most recent and most helpful reviews, since some products had thousands.

For the variant problem, the root cause was in my code, not the model. Our review query grouped by parent product, not by variant. I fixed the query to pass the variant, and added a test with a mixed-variant product. I also added a simple check: if the summary mentioned a storage size, colour or size that didn't match the variant, we didn't publish it and logged it for review."

**Result.** "Monthly cost dropped to about ₹40,000, under the original estimate. Variant mix-ups went to near zero, and the check caught a handful of edge cases each week. My lesson was that many 'AI problems' are normal data and pipeline problems, and I should check my own inputs before blaming the model."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I built a RAG chatbot, a bot that retrieves relevant documents and answers using them, for an insurance company's customer support. It answered policy questions like 'Is cataract surgery covered?' using policy documents. In internal testing with 50 questions, it got about 90 percent right, so we launched to 10 percent of web traffic."

**Task.** "I was the main engineer. The target was to handle 30 percent of support chats without a human."

**Action.** "In the first week, the 'talk to human' rate after bot answers was 45 percent, much higher than expected. Worse, support flagged three cases where the bot said something was covered when it wasn't for that customer's plan.

I pulled 200 conversations and read them, sorting failures into groups. Two big causes came out. First, about 40 percent of failures were questions that depended on the customer's specific plan, but our retrieval searched across all 30 plan documents together. So for 'Is cataract covered?' it often pulled the paragraph from a premium plan when the customer had a basic plan. My 50 test questions had all been general, so they never caught this. Second, real users wrote short, messy questions, often mixing Hindi and English, like 'cataract cover hai kya', which retrieved poorly compared to our clean test questions.

For the first cause, I changed the design. The bot now asked for or looked up the customer's plan first, and retrieval was filtered to that plan's document only. For the second, I added a query-rewriting step that turned the user's message into a clear English search query, and I built a new evaluation set from 300 real anonymised chats instead of our made-up ones. I also added a rule: if retrieval confidence was low, the bot said it wasn't sure and offered a human, instead of guessing."

**Result.** "On the new evaluation set, correct answers went from about 61 percent to 84 percent. In production, the 'talk to human' rate dropped to around 25 percent, and there were no more wrong-coverage cases reported over the next two months. We still didn't reach 30 percent full automation, and I was open with the product team about that. The main lesson: build the evaluation set from real user messages before launch, not from questions the team writes. Our clean test set gave us false confidence."

## Likely follow-ups

1. **"How did you build the evaluation set?"** Real data, anonymised, labelled by domain experts or the team, with a mix of easy and hard cases.
2. **"How do you detect hallucination in production?"** Mention grounding checks (does the answer's claim appear in the retrieved text), user feedback buttons, sampling and manual review, and an LLM grader checked against human ratings.
3. **"Would you have launched differently?"** Yes: shadow mode first, a smaller rollout, and real-data evals before launch.
4. **"What did you tell stakeholders while it was failing?"** Show you were open, gave numbers, and a plan.
5. **"Did you consider not using an LLM at all?"** A strong answer considers simpler options, like search with good filters or a decision tree for common questions.

## Practise it

1. Pick an AI feature you worked on (at work, in a side project or a hackathon) that didn't go as planned.
2. Name the failure mode in one phrase. Then write how you found the root cause.
3. Make your lesson specific and about process, for example "real-data evals before launch", not "AI is hard."
4. Write your own version with the template and rehearse it in 2 minutes.
