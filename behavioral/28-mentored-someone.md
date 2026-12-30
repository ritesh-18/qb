# 28 · Tell me about a time you mentored or helped someone grow

## What they're really asking

SDE-2 is the level where you are expected to make other people better, not only ship your own work. They want to see that you can teach, give feedback, and help a junior engineer or intern become independent, without doing their work for them.

**Amazon leadership principles:** Hire and Develop the Best; Learn and Be Curious; Earn Trust; Ownership (of the team's output).

## What a strong answer shows

- You noticed what the person needed, which may differ from what they asked for.
- You helped them learn to do it, rather than solving their problems for them.
- You adjusted your style to the person: some need structure, some need confidence, some need context.
- You gave honest feedback, kindly.
- There is a visible result: the person did something on their own they couldn't do before.

## Red flags

- "I answered their questions whenever they asked." That's helpfulness, not mentoring.
- You took over their task when it was late.
- The story is about how smart you are compared to the junior.
- No result for the other person.
- Speaking about the mentee in a dismissive way.

## STAR template

**Situation (20 seconds).** "\_\_\_ (who: intern, new hire, junior) joined/was struggling with \_\_\_."

**Task (10 seconds).** "I was asked to / I chose to help them because \_\_\_."

**Action (60 to 70 seconds).**
- "I figured out what they needed by \_\_\_."
- "I set up \_\_\_ (regular 1:1s, pairing, a plan)."
- "Instead of giving answers, I \_\_\_ (asked questions, reviewed their approach before code)."
- "I gave feedback on \_\_\_, in this way: \_\_\_."
- "I gradually stepped back by \_\_\_."

**Result (20 seconds).** "After \_\_\_ weeks, they \_\_\_ (shipped, led, were promoted). What I learned about mentoring: \_\_\_."

About 2 minutes in total.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "A new graduate, I'll call him Rahul, joined our team that runs the order and inventory services. He was strong at algorithms, but in his first month his pull requests kept getting large review comment threads, around 30 comments each, and they took a week to merge. He was getting quiet in standups, and I could see he was losing confidence."

**Task.** "My manager asked me to be his onboarding buddy. I wanted him to be shipping independently within his first quarter."

**Action.** "I first read through his last three PRs and their comments. The problems weren't about his coding skill. They were about context he didn't have: our error-handling conventions, how we write migrations safely, and when to add metrics. Nobody had told him; reviewers were just correcting him.

I set up 30 minutes, twice a week. In the first sessions, I didn't review code. I walked him through one past incident and why we now follow certain rules. Then I changed how he worked: before writing code for any task, he wrote a short plan, a few lines, and we discussed it for 10 minutes. That caught most design issues before the code existed.

When he asked me a question, I usually asked back: 'Where would you look first?' Sometimes that was slower, but he learned to find answers in our code and runbooks. I also gave him one piece of direct feedback: his PRs were too big. I suggested he split them into steps under 300 lines. I said it plainly, and explained that it was about reviewers, not his ability.

After six weeks I stopped reviewing his plans unless he asked, and suggested he pick up an on-call shadow shift."

**Result.** "By the end of the quarter, his PRs averaged around 5 review comments and merged in a day or two. In his fourth month he built and shipped a stock reservation timeout feature on his own, and later he onboarded the next new hire himself. What I learned: most new engineers are missing context, not ability, and the plan-before-code habit is the cheapest way to give it."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "An intern, Sneha, joined our AI team for six months. She'd done courses on machine learning but had never shipped an LLM feature to real users. Her project was a classifier that tagged incoming support tickets by topic."

**Task.** "I was her mentor. The goal was a working feature in production, and for her to understand how to evaluate it, not only build it."

**Action.** "In the first week, she had a prompt that 'worked well' on 10 examples she had written herself. I didn't tell her it wasn't enough. I asked her to pull 100 real tickets and label them herself, then run her prompt on them. Accuracy was 64 percent. That taught her more than any lecture about evaluation.

Then I helped her set up a small loop: labelled data, a script that ran the classifier and showed a confusion table (which topics got confused with which), and a log of every prompt change with its score. When she got stuck, I'd ask: 'Which category is worst, and what do those tickets have in common?' She found that 'refund' and 'cancellation' were being mixed up, and fixed it by adding clear definitions and two examples each.

I also coached her on communication. Before her mid-term demo, she had planned a 20-minute walkthrough of the code. I suggested she start with the business result and the confusion table, and keep code for questions. I sat through two practice runs with her."

**Result.** "Her classifier reached 89 percent accuracy on a held-out set of 300 tickets and went live, routing about 3,000 tickets a day. Her demo was praised by the support director. She got a full-time offer, and the evaluation loop she built became the template for our next two classifiers. I learned that letting someone discover the problem with their own data is more powerful than warning them in advance."

## Likely follow-ups

1. **"What did you do when they made a mistake?"** Show you let small mistakes happen in safe places and discussed them without blame.
2. **"How did you balance mentoring with your own work?"** Fixed time slots, written plans, and the fact that it paid back as they became independent.
3. **"Have you mentored someone who didn't improve?"** Be honest. Talk about what you tried, and when you involved the manager.
4. **"How do you give critical feedback to a junior?"** Specific, private, about the work not the person, with a clear suggestion.
5. **"What have you learned from someone junior?"** A good answer shows humility: a new tool, a fresh view on a confusing doc.

## Practise it

1. Think of anyone you have helped grow: intern, new hire, a peer learning a new area, even a college junior.
2. Write what they could do at the end that they couldn't at the start. That is your Result.
3. Make sure your actions are about teaching, not doing.
4. Write your own version with the template and rehearse it in 2 minutes.
