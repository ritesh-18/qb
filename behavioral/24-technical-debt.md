# 24 · How do you handle technical debt? Give an example

## What they're really asking

Technical debt means shortcuts in code or design that make future work slower or riskier. Every team has it. The question tests whether you can balance shipping features with keeping the codebase healthy, and whether you can make the case for debt work in business terms rather than "the code is ugly."

This question has two parts: your general approach, and a specific example. Answer both. Start with a short approach (20 to 30 seconds), then tell the story.

**Amazon leadership principles:** Ownership (long-term thinking); Insist on the Highest Standards; Deliver Results; Frugality.

## What a strong answer shows

- You accept that some debt is a valid choice, taken on knowingly to ship faster.
- You track debt and decide which debt is worth paying down, based on impact.
- You explain debt in terms the business cares about: incidents, slower delivery, on-call load, cost.
- You pay it down in small steps alongside feature work, not in a big-bang rewrite that stops everything.
- You have an example with numbers.

## Red flags

- "I always fix tech debt immediately." Not believable, and not wise.
- "Product never gives us time for it." Blaming others, with no attempt to make the case.
- Wanting a full rewrite as the answer to all debt.
- Only talking about code style or naming. Real debt has real cost.
- No example, only philosophy.

## A short approach you can adapt (about 25 seconds)

"I treat tech debt like financial debt. Some of it is fine if it bought us speed when we needed it. I keep a list, and for each item I note the cost it causes: incidents, slower changes, on-call pages. I pay down the items that hurt most, usually by attaching the fix to feature work in the same area, or by asking for a fixed share of each sprint, something like 15 to 20 percent. When I need bigger time, I make the case with numbers."

## STAR template (for the example)

**Situation (20 seconds).** "In \_\_\_, we had debt: \_\_\_. It caused \_\_\_ (incidents, slow delivery, pages) at a rate of \_\_\_."

**Task (10 seconds).** "I wanted to fix it, but \_\_\_ (roadmap pressure, no owner)."

**Action (60 seconds).**
- "I measured the cost: \_\_\_."
- "I proposed \_\_\_ (plan), sized at \_\_\_."
- "I made the case to \_\_\_ by \_\_\_."
- "We did it in steps: \_\_\_, without stopping feature work."

**Result (20 seconds).** "After: \_\_\_. Feature work in that area went from \_\_\_ to \_\_\_."

About 2 minutes including the approach.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Approach.** (Use the short approach above, in your own words.)

**Situation.** "At my company, the pricing service, which calculates delivery fees and discounts for an e-commerce app, had one 2,000-line function with nested conditions for every offer type. It had been written under deadline pressure two years earlier and had almost no unit tests. Every new offer type meant editing that function. In one quarter we had four incidents where adding an offer broke an existing one, including one where a coupon stacked with a bank offer and gave about ₹6 lakh in extra discounts over a weekend before we caught it."

**Task.** "I was the most experienced engineer on that service. The roadmap had six more offer types planned for the festive season, and I didn't believe we could add them safely."

**Action.** "I gathered numbers before asking for anything. From our tickets, offer changes took about 5 days each on average, with 2 of those days spent on manual testing. Four incidents in a quarter, with the coupon one costing real money.

I proposed a plan in three steps, each shippable on its own. First, write characterisation tests: tests that capture what the current code actually does, right or wrong, using 300 real cart examples from production logs. Second, pull each offer type into its own small rule class with a common interface, one at a time, with the tests running on every change. Third, add a simple check that rejects rule combinations not explicitly allowed.

I took this to my manager and the product manager as: 'Two sprints of 40 percent of my time. In return, the six festive offers should take about 2 days each instead of 5, and we cut the risk of another stacking incident.' They agreed, mostly because of the ₹6 lakh incident."

**Result.** "The refactor took about five weeks alongside other work. The six festive offers took an average of 2.5 days each. We had no offer-related incidents that festive season. The characterisation tests also found two existing bugs that we had been living with, which we fixed with product's sign-off."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Approach.** "In AI systems I see two extra kinds of debt: prompts scattered across code with no versioning, and no evaluation set, so nobody knows if a change made things better or worse. I treat missing evaluation as the most expensive debt, because it makes every other change risky."

**Situation.** "At my last job, we had an AI assistant for internal sales teams. Prompts were hard-coded strings in about 15 files, often duplicated with small differences. There were no automated evals. When someone changed a prompt, they tried five questions by hand and shipped. Twice in two months, a prompt change for one feature quietly broke another, and sales reps reported it days later."

**Task.** "I was asked to add a new 'summarise this account' feature. I didn't want to add a sixteenth file of prompts."

**Action.** "I spent the first three days of the feature work on the debt, and told my manager up front. I moved all prompts into a single folder with one file per prompt, each with a version number, and a small loader. Then I built a basic eval harness: 120 question-and-answer pairs collected from sales reps, plus a script that ran them and scored with a mix of exact checks and an LLM grader, which I spot-checked by hand. I wired it into CI so any prompt change showed a score before merge.

I then built the new feature on top of this, which took less time than I estimated because I could see its score straight away."

**Result.** "Over the next quarter, the team made about 30 prompt changes. The CI eval caught three regressions before they reached users. Nobody had to remember which of the 15 files to edit. The total extra time was about three days, which I think paid for itself in the first month."

## Likely follow-ups

1. **"How do you decide which debt to pay first?"** Impact times frequency: what hurts most often, and how badly. Mention incidents, change frequency and on-call load.
2. **"What if product says no?"** Make the case smaller: attach the fix to feature work, or show one number that matters to them. Escalate respectfully if the risk is real.
3. **"Have you ever deliberately taken on debt?"** Yes, and say why. For example, hard-coding a config for a launch, with a ticket to fix it next sprint, which you then did.
4. **"How do you prevent new debt?"** Code review standards, tests as part of done, short design docs, and a debt list that is reviewed monthly.
5. **"Have you ever regretted paying off debt?"** A thoughtful answer: refactoring a module that was deleted three months later. Lesson: check the roadmap before investing.

## Practise it

1. Write your 25-second approach in your own words. Practise it until it sounds natural, not memorised.
2. Pick one debt story and write down the cost in numbers before and after.
3. Practise turning "the code was messy" into a business sentence: "changes took 5 days and caused 4 incidents."
4. Rehearse the full answer, approach plus story, in under 2.5 minutes.
