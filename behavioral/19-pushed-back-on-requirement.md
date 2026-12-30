# 19 · Tell me about a time you pushed back on a requirement

## What they're really asking

"Do you think about *why* you're building something, or do you just build what's in the ticket?" At SDE-2, engineers are expected to challenge requirements that are expensive, risky, or won't achieve the goal, and to suggest better alternatives.

The interviewer is checking:

- Do you understand the user and business goal behind a requirement?
- Can you spot when a requirement is technically costly or harmful to users?
- Do you push back constructively, with alternatives, and not just say "no"?
- Do you accept the decision when the PM or business has information you don't?

**Leadership principles:** **Customer Obsession**, **Have Backbone; Disagree and Commit**, **Invent and Simplify**, **Frugality**.

## What a strong answer shows

- A requirement with a real problem: high cost for low value, a risk to users, a performance or correctness issue
- Understanding of the goal behind it
- An alternative that achieved the goal more cheaply or safely
- Evidence: data, a prototype, cost numbers, user research
- A respectful process with the PM or business owner
- The outcome, and what it saved or prevented

## Red flags

- Pushing back because the work was boring or hard
- "No" with no alternative
- Overriding the PM and building something different without agreement
- Not understanding the business reason for the request
- A story where engineering is always right and product is always wrong

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, \_\_\_ (PM, business team) asked for \_\_\_ (requirement). The goal was \_\_\_."

**Task (about 10 seconds)**
> "I was going to build it, and I was concerned because \_\_\_ (cost, risk, wouldn't achieve the goal)."

**Action (about 60 seconds)**
> "First, I \_\_\_ (asked about the goal, the user problem). Then I \_\_\_ (gathered data, estimated cost). I proposed \_\_\_ (alternative) which \_\_\_ (how it met the goal). We discussed \_\_\_ (their concerns). We agreed \_\_\_."

**Result (about 30 seconds)**
> "We shipped \_\_\_. \_\_\_ (outcome: time saved, user metric, risk avoided). I learned \_\_\_."

### Good questions to ask before pushing back

- "What user problem are we solving with this?"
- "How will we know it worked? What metric moves?"
- "What happens if we don't build it, or build half of it?"
- "Is the exact behaviour required, or is it one way to reach the goal?"

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "At an e-commerce company, our PM asked us to show the exact real-time stock count on every product page, for example 'Only 7 left', updating live, for all products. The goal was to increase conversion by creating urgency, especially during sales.
>
> **Task.** I owned the product detail service. I was concerned because exact live counts for every product meant reading from the inventory database on every page view. During sales, product pages got around 15,000 requests a second at peak, against an inventory database already near its limits, and stock changed constantly.
>
> **Action.** I first asked the PM about the goal and where the idea came from. She'd seen a competitor do it and had data from an earlier A/B test that low-stock messages increased add-to-cart rates. That was a good reason, and I didn't want to dismiss it.
>
> I then looked at our data. Over 85% of products had more than 50 units in stock at any time, and for those, a precise count added no urgency. The urgency effect only mattered when stock was low.
>
> I proposed an alternative: show a message only when stock dropped below 10, and use stock counts from a cache that the inventory service updated on every change, with a few seconds of staleness. Above 10, show 'In stock'. Since the message said 'Only a few left' rather than a precise number, slight staleness wouldn't mislead customers.
>
> The PM worried that a few seconds of delay might show 'Only 2 left' when it was actually sold out. We agreed the checkout step would still do a real stock check, as it already did, so nobody could buy something that didn't exist.
>
> **Result.** We shipped the alternative in about a week and a half, instead of the four to five weeks the original version would have needed, plus a database upgrade. The A/B test showed an add-to-cart increase on low-stock products similar to what the PM had hoped for. The inventory database load didn't change. What I learned: asking 'what's the goal?' first meant my pushback felt like help, not resistance."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "Our product team wanted the AI assistant in our HR software to answer any employee question about company policy fully automatically, with no 'I don't know' responses. The PM's reasoning was that every 'I don't know' made the product look weak in demos.
>
> **Task.** I owned the assistant. I was concerned because some questions, like leave entitlement after maternity leave or notice-period rules, had legal consequences. A confident wrong answer could lead an employee to make a real decision based on it.
>
> **Action.** I asked the PM what she was worried about specifically. It was mainly demos and first impressions: prospects asked a few questions and judged the product on whether it answered them.
>
> I pulled data from our pilot. Of about 3,000 questions, the assistant answered around 78% with a supporting policy document. For the remaining 22%, when I tested forcing it to answer, I checked 100 of those answers by hand, and about 30% were wrong or made up details. Showing her ten of those wrong answers, including one that got gratuity eligibility wrong, made the risk concrete.
>
> I proposed a middle path. When the assistant couldn't find a supporting document, instead of 'I don't know', it would say what it did find, link the closest relevant policy, and offer to route the question to HR with one click. That kept the experience helpful without guessing. I also suggested we improve coverage directly: the top 50 unanswered questions mostly came from five missing policy documents, which customers could upload.
>
> **Result.** The PM agreed. The redesigned fallback tested better with pilot users than the old 'I don't know', and adding the missing documents raised answered questions to about 86%. We had no incidents of harmful wrong answers in the following quarter. I learned that the PM's real problem, weak demos, was valid, and solving that problem was more useful than arguing about the requirement."

## Likely follow-ups

1. **"What if the PM had insisted?"** "I'd make sure the risks were written down and agreed by someone with the authority to accept them, then build it as well as I could, with safeguards like monitoring and a quick way to turn it off."
2. **"How do you decide when to push back versus just build it?"** Cost, risk and reversibility. Small, reversible requests: build and learn. Expensive or risky: discuss first.
3. **"Have you pushed back and been wrong?"** Have an example. It shows you're open-minded.
4. **"How do you keep a good relationship with product while pushing back?"** Start with their goal, bring data, offer alternatives, give credit for the final idea.
5. **"What's your view on engineers' role in product decisions?"** Engineers should understand the why and contribute ideas, especially on cost and feasibility; product owns the final call on what to build.

## Practise it

1. List three requirements you questioned. Pick the one where your alternative clearly met the original goal.
2. Write down the requester's goal in their words. Your answer should show you respected it.
3. Write the STAR in under 350 words with at least one piece of data that supported your pushback.
4. Practise the "what if they'd insisted?" follow-up in under 30 seconds.
5. Prompt for your own version: *"What was the real goal behind the requirement? What did my data show? What alternative did I propose, and what did it save or prevent?"*
