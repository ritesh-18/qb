# 15 · Tell me about a time you disagreed with your manager

## What they're really asking

"Will you speak up when you think something is wrong, and can you do it in a way that keeps trust?" Managers don't want yes-people. They also don't want someone who argues about everything or goes around them. They're looking for:

- **Backbone:** you raised a concern when it mattered
- **Respect:** you did it privately, with data, and listened to their reasons
- **Judgement:** you picked a disagreement worth having
- **Commitment:** once a decision was made, you supported it fully, even if it went against you

**Leadership principles:** **Have Backbone; Disagree and Commit** (main), **Are Right, A Lot**, **Earn Trust**, **Dive Deep**.

## What a strong answer shows

- A meaningful disagreement about a technical approach, priority, timeline or process
- You understood your manager's point of view and constraints
- You argued with evidence, not emotion: data, prototypes, risks
- You proposed options rather than just saying no
- The outcome, whichever way it went, and how you committed
- What you learned about disagreeing well

## Red flags

- The manager is the villain: "My manager didn't understand engineering"
- You won by escalating over their head without telling them
- You disagreed but quietly did it your own way anyway
- A trivial disagreement (code formatting, meeting times)
- You "disagreed and committed" but kept complaining to the team
- You always win in your stories; sometimes the manager was right

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, my manager wanted to \_\_\_ (decision). I thought \_\_\_ (your view), because \_\_\_."

**Task (about 10 seconds)**
> "It mattered because \_\_\_ (risk, cost, impact on users or team)."

**Action (about 60 seconds)**
> "First, I tried to understand their reasoning by \_\_\_. Their main concern was \_\_\_. Then I \_\_\_ (gathered data, built a prototype, wrote a short doc). I raised it \_\_\_ (privately, in a one-on-one) and proposed \_\_\_ (options). We \_\_\_ (how the discussion went)."

**Result (about 30 seconds)**
> "We decided \_\_\_. I \_\_\_ (how you committed). The outcome was \_\_\_. Looking back, \_\_\_ (what you learned, including if your manager was right)."

### Two shapes for this story

| Shape | When the outcome was... | Emphasise |
|---|---|---|
| You persuaded them | Your view was adopted, at least partly | How you used data and respected their concerns |
| Disagree and commit | Their view won | How you committed fully and what you learned |

Both are good. Having a "disagree and commit" story shows maturity, and it's harder to fake.

## Example answer: backend SDE-2

*Made-up example to adapt. This one is a "you persuaded them" story.*

> **Situation.** "Our order service had grown messy over four years. My manager proposed a full rewrite in a new framework, over two quarters, with the team mostly stopping feature work. I disagreed. I thought a rewrite was too risky, and that we could get most of the benefit by refactoring the worst parts step by step.
>
> **Task.** It mattered a lot. Two quarters with no features would hurt the business, and big rewrites often run late and reintroduce old bugs.
>
> **Action.** First, I asked my manager in a one-on-one what problems the rewrite needed to solve. His main concerns were slow onboarding, frequent bugs in the pricing module, and deploys that took 40 minutes. That helped, because those were specific.
>
> I then spent two evenings looking at data. Of the last 30 production bugs, 21 were in the pricing and promotions code, which was about 15% of the codebase. Deploys were slow mostly because of a test suite that ran everything sequentially, not because of the framework.
>
> I wrote a two-page document with three options: full rewrite; extract pricing into its own module with a clean interface and fix the test suite; or do nothing. For each, I estimated effort, risk and which of his three problems it solved. I shared it with him privately first, not in the team meeting, so it wouldn't feel like I was challenging him in public.
>
> He pushed back on my estimates and said the extraction would just move the mess. Fair point. So I suggested a two-week trial: I'd extract one part of pricing, and we'd judge from the result.
>
> **Result.** After the trial, he agreed to the incremental plan. Over the next quarter, we extracted pricing and parallelised the tests. Deploys went from about 40 minutes to 12, and pricing bugs dropped noticeably, from around seven a month to two. We kept shipping features throughout. What I learned: asking 'what problem are we solving?' turned an argument about solutions into a discussion about goals, and that made it much easier to agree."

## Example answer: AI engineer

*Made-up example to adapt. This one is a "disagree and commit" story.*

> **Situation.** "My manager wanted to fine-tune an open-source model for our ticket classification feature, to reduce API costs and keep data in-house. I thought it was too early. Our prompt-based approach with a hosted model was working at about 91% accuracy, costs were around 40,000 rupees a month, and we had only about 2,000 labelled examples.
>
> **Task.** Fine-tuning would take most of my time for six to eight weeks, and I worried we'd end up with lower accuracy and a model we had to host and maintain ourselves.
>
> **Action.** I asked him about the reasons. Cost was part of it, but the bigger reason was that two enterprise prospects had asked whether their data was sent to third-party model providers, and sales believed a self-hosted model would help close those deals. I hadn't known that.
>
> I still thought there were cheaper ways to address both concerns, so I wrote down an alternative: use a smaller hosted model for easy tickets, and check whether the model provider's data agreements satisfied the prospects. I presented the numbers in our one-on-one.
>
> He listened, and agreed to check the data agreement question with sales. But sales came back saying one prospect required self-hosting in their contract. With that, his decision was to go ahead with fine-tuning. I disagreed with the timing, but I understood the reason.
>
> **Result.** Once decided, I committed fully. I proposed that I lead the evaluation side, so we'd know quickly if fine-tuning was working. I built the comparison harness first, and we hit 89% accuracy on the fine-tuned model after five weeks, slightly below the hosted model but acceptable for the enterprise customer. We kept the hosted model for other customers. Looking back, my manager had context I didn't have. I learned to ask about business constraints first, before forming a strong technical opinion."

## Likely follow-ups

1. **"What if your manager had still said no?"** "I'd commit, and make sure my concerns and the risks were written down, so if they happened, we'd recognise them early, not to say 'I told you so'."
2. **"Did you consider escalating?"** "Only for something like a security, legal or ethical issue. For a technical or priority call, it's my manager's decision, and going around them would damage trust."
3. **"How did your relationship with your manager change?"** Ideally it improved: "He started asking me for written options on other decisions."
4. **"When did your manager turn out to be right?"** Have a ready example. This shows humility.
5. **"How do you decide which disagreements are worth raising?"** Impact and reversibility: "If it's hard to undo or affects users, I raise it. If it's a reversible preference, I usually let it go."

## Practise it

1. Think of two disagreements with a manager or tech lead: one you won, one you lost.
2. For each, write the manager's best argument in one sentence. If you can't, you don't understand the story well enough yet.
3. Write the STAR for the stronger one in under 350 words. Check that the manager isn't painted as foolish.
4. Prepare a 30-second version of the other story for when they ask "tell me about one that didn't go your way".
5. Prompt for your own version: *"What did my manager want, and why? What evidence did I bring? Where and how did I raise it? What was decided, and how did I act afterwards?"*
