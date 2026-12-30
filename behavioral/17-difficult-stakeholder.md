# 17 · Tell me about working with a difficult stakeholder

## What they're really asking

A stakeholder is anyone outside your engineering team who depends on your work or influences it: a product manager, a business or ops team, a sales head, a customer, compliance. At SDE-2, you deal with stakeholders directly instead of through your manager.

The interviewer wants to see:

- Can you understand what the stakeholder actually needs, behind their demands?
- Can you manage expectations honestly, including saying "not now" or "not like that"?
- Do you stay professional when they're frustrated, pushy or changing their mind?
- Do you build a better working relationship over time?

**Leadership principles:** **Customer Obsession** (internal customers count), **Earn Trust**, **Have Backbone; Disagree and Commit**, **Deliver Results**.

## What a strong answer shows

- A stakeholder who was genuinely hard to work with, described fairly
- Effort to understand the pressure *they* were under
- Clear, regular communication: written updates, trade-offs explained in their terms
- Setting boundaries without being defensive
- A result that served the business need, and an improved relationship
- What you'd do earlier next time

## Red flags

- Describing the stakeholder as stupid or as "not understanding tech"
- Doing whatever they asked to avoid conflict, even when it was wrong
- Escalating immediately to your manager
- No attempt to understand their goals
- Winning the argument but losing the relationship

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, I worked with \_\_\_ (role) on \_\_\_. They were difficult because \_\_\_ (specific behaviour: changing requirements, unrealistic timelines, escalating, not responding)."

**Task (about 10 seconds)**
> "I needed to \_\_\_ (deliver X, keep the relationship, manage expectations)."

**Action (about 60 seconds)**
> "First, I tried to understand \_\_\_ (what was driving them). I learned \_\_\_. Then I \_\_\_ (changed how I communicated, proposed a process, offered options). When they \_\_\_ (pushed back), I \_\_\_."

**Result (about 30 seconds)**
> "In the end, \_\_\_ (outcome). Our relationship \_\_\_. Next time, I'd \_\_\_."

### Why stakeholders seem difficult (and what to do)

| Behaviour | Usual cause | What helps |
|---|---|---|
| Keeps changing requirements | Their own goals are unclear or under pressure from above | Ask for the goal, not the feature; agree on a change process |
| Demands unrealistic dates | Has promised something to their boss or a customer | Give options: scope, date, or quality; make trade-offs visible |
| Escalates quickly | Doesn't trust they're being heard | More frequent, short written updates |
| Doesn't respond | Too busy, or doesn't see the importance | Short, specific questions with a default: "If I don't hear by Friday, I'll go with option A" |
| Dismisses technical concerns | Concerns are framed in engineering terms | Translate risk into money, users or time |

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "At an e-commerce company, I built internal tools for the category management team, who decide which products are shown and promoted. The team's head was known for escalating. In my first month working with her, she emailed my director twice about delays, including once for a request my team hadn't even received.
>
> **Task.** I was the main engineer for her team's tools, so I needed to deliver her requests and fix a relationship that was making everyone defensive.
>
> **Action.** I asked for a 30-minute meeting and went in to listen, not to defend. I asked her what a good month looked like for her. She explained that her team was measured on sell-through for promoted products, and every day a promotion went live late cost her revenue that her boss tracked weekly. Our tool for scheduling promotions needed an engineer for many changes, so she felt completely dependent on us with no visibility.
>
> That changed how I saw it. Her escalations were about visibility and control, not about me. I made three changes. First, I created a simple shared tracker of her team's requests with status and expected dates, updated twice a week. Second, I sent a short written update every Monday: what shipped, what's next, any risks. Third, I looked at the last two months of her requests and found that about 60% were the same kind of change: adjusting promotion start and end times. I built a small self-service screen so her team could do that themselves, which took about a week.
>
> There was still one difficult moment: she asked for a large new feature to be done in a week, before a sale. I explained the options in her terms: a smaller version in one week that covered her top three categories, or the full version in three weeks. She chose the smaller version.
>
> **Result.** Escalations to my director stopped. Engineering requests from her team dropped by more than half because of the self-service screen. A few months later, she asked my manager for me to be included in her team's quarterly planning. Next time, I'd ask for that first listening meeting in week one, not after a month of friction."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "I worked with our sales head on an AI feature that drafted responses to RFPs, the long questionnaires enterprise customers send during procurement. He'd shown an early demo to a large prospect and promised it would 'answer the whole RFP automatically'. Every week, he asked why it still made mistakes, and he forwarded wrong answers to the whole team with comments in capital letters.
>
> **Task.** I owned the feature. I needed to set realistic expectations about what the AI could do, while still helping him close deals.
>
> **Action.** I met him and asked what success looked like for him in the next quarter. His real goal was reducing the time his team spent on each RFP, which was about three days for a large one. He didn't need the AI to be perfect. He needed his team to be faster, and he was worried about looking bad in front of the prospect he'd made the promise to.
>
> So I reframed the goal with him: from 'AI answers everything' to 'AI drafts answers with sources, and a person checks them'. I measured the time his team took on two RFPs with and without the tool. With the tool, it dropped from about three days to just over one day, even with checking.
>
> I also changed how wrong answers were handled. Instead of emails to everyone, I added a 'flag' button in the tool and committed to reviewing flagged answers every Wednesday. I sent him a short weekly note listing what we'd fixed. When he asked for fully automatic answers again, I showed him three real examples where the draft was confidently wrong about compliance certifications and explained what that could cost us in a contract. He agreed that human review should stay.
>
> **Result.** His team used the tool on every large RFP that quarter, and he started describing it to prospects as 'AI-assisted with expert review', which was accurate. The all-team emails stopped. Next time, I'd be involved before demos to prospects, so promises match what the system can do."

## Likely follow-ups

1. **"What if they'd escalated to your manager anyway?"** "I'd make sure my manager had the full picture from me first, with the tracker and updates, and ask for help only on the specific decision that needed their authority."
2. **"How do you say no to a senior stakeholder?"** Give options rather than a flat no: "We can do X by that date, or the full version by this date. Which matters more?"
3. **"Did you ever just give in?"** Honest answer: sometimes on small things, to build goodwill. Never on correctness, security or data issues.
4. **"How do you handle requirements that keep changing?"** Ask for the underlying goal, agree on a regular change window, and make the cost of each change visible.
5. **"What do you do when a stakeholder is rude?"** Stay calm, don't respond in kind in writing, address it privately and focus on the work.

## Practise it

1. List the non-engineers you've worked closely with: PMs, ops, sales, finance, support, customers. Pick the hardest relationship.
2. Write down, in one sentence, what that person was measured on. If you don't know, that may be the lesson.
3. Write the STAR in under 350 words. Read it as if the stakeholder were listening. Rewrite anything unfair.
4. Prepare a 30-second answer for "how do you say no to a senior person?"
5. Prompt for your own version: *"What pressure was this stakeholder under? What did I change about how I communicated? What did I build or offer that addressed their real need? What would I do earlier next time?"*
