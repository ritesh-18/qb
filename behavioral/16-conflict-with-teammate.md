# 16 · Tell me about a conflict with a teammate

## What they're really asking

"Can you work through friction with peers without damaging the relationship or the work?" Conflict between peers is different from disagreeing with a manager: there's no one with authority to decide, so you need to resolve it together.

Interviewers want to see:

- You address conflict directly and early, rather than avoiding it or complaining to others
- You separate the person from the problem
- You try to understand their view before pushing yours
- You reach a resolution that's good for the work, and the relationship survives

**Leadership principles:** **Earn Trust** (main), **Have Backbone; Disagree and Commit**, **Are Right, A Lot** (seeking diverse views).

## What a strong answer shows

- A real conflict with some tension: technical approach, ownership, working style, quality standards
- Empathy: you understood what the teammate cared about and why
- A direct, private, respectful conversation
- A resolution based on shared goals or data, not on who's louder
- A healthy working relationship afterwards
- Reflection on your own part in the conflict

## Red flags

- The teammate is described as lazy, difficult or incompetent
- You went to the manager first, before talking to the teammate
- The conflict was "resolved" by one of you giving up resentfully
- You claim you had no part in the conflict at all
- No conflict: "I get along with everyone" (avoids the question)
- A conflict that was really about personality, with no work content

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, a teammate and I were working on \_\_\_. We disagreed about \_\_\_ / there was friction because \_\_\_."

**Task (about 10 seconds)**
> "It was affecting \_\_\_ (the project, the team, the timeline), so I needed to \_\_\_."

**Action (about 60 seconds)**
> "First, I \_\_\_ (asked to talk privately). I asked about \_\_\_ (their concerns) and learned \_\_\_. I explained \_\_\_ (my concern). We found \_\_\_ (common goal). We agreed to \_\_\_ (resolution mechanism: data, prototype, trial, third opinion)."

**Result (about 30 seconds)**
> "We ended up \_\_\_. The working relationship \_\_\_. What I learned about myself is \_\_\_."

### Useful phrases for the actual conversation

These show interviewers how you handle conflict in practice. You can quote one in your answer.

- "Can we grab 20 minutes? I feel like we're talking past each other on X, and I'd like to understand your view properly."
- "What's the outcome you're most worried about?"
- "Here's what I'm worried about. Does that concern make sense to you?"
- "What would convince you either way? Could we test it?"

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "On my team, a senior teammate and I were both working on the new checkout flow. I owned the payment step, and he owned the cart and pricing. He kept changing the shape of the API response that my code depended on, without telling me. Three times in two weeks, my integration tests broke after his merges. I was getting frustrated, and I could tell he was too, because he felt I was slowing him down with my review comments.
>
> **Task.** We had a launch in three weeks. If we kept going like this, we'd lose days to broken builds and the friction would get worse.
>
> **Action.** I asked him for a 20-minute chat, just the two of us. I started by saying I thought we were stepping on each other and wanted to fix it, not blame anyone. I asked what was going on from his side.
>
> I learned two things. First, the PM was giving him pricing changes almost daily, so his API really was changing. Second, he saw my review comments as blocking him, because I'd been leaving long comments on his PRs about naming and structure, which he felt were nitpicks while he was under pressure. He had a point. I'd been reviewing with a 'perfect code' mindset when the priority was stability of the interface.
>
> I explained my side: every time the response shape changed, I lost half a day fixing tests. We agreed on three things. First, we'd write down the API contract between cart and payment as a TypeScript type in a shared package, so any change would show up as a compile error and a visible PR. Second, he'd tag me on any change to that contract. Third, I'd limit my reviews of his code to correctness and the contract, and save style comments for after launch.
>
> **Result.** We had no more surprise breakages in the remaining three weeks, and we launched on time. Our working relationship improved a lot; he later asked me to review his design for a promotions engine. What I learned about myself is that I'd been applying the same review standard regardless of context, and that it was part of the problem."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "On our AI team, a teammate and I disagreed about how to evaluate a new summarisation feature. She wanted to rely on an LLM-as-judge, a model scoring each summary, so we could evaluate thousands of examples quickly. I believed we needed human-graded examples first, because I'd seen LLM judges favour longer answers. The discussion got tense in a team meeting, and we ended up talking over each other.
>
> **Task.** We needed one evaluation approach before the feature could ship, and the meeting had left things awkward between us.
>
> **Action.** After the meeting, I messaged her and said I thought we both had a fair point and that I hadn't listened well. We met the next morning. I asked what worried her about human grading. Her concern was speed: getting support agents to grade hundreds of summaries would take weeks, and we'd be stuck. My concern was trust in the scores.
>
> Once we wrote both concerns down, they weren't actually in conflict. We agreed on a test: we'd have two support agents grade 100 summaries, and compare those grades with the LLM judge. If agreement was high, we'd use the judge at scale. If not, we'd improve the judge's rubric until it was.
>
> The first comparison showed about 72% agreement, and the judge did favour longer summaries, which was my worry. She then rewrote the judge prompt with a stricter rubric and explicit length guidance, which brought agreement to about 87%. That was her contribution, and it was the key one.
>
> **Result.** We shipped with an LLM judge validated against human grades, and we re-check agreement every month on 50 fresh samples. We work together well now, and we co-presented the approach at an internal tech talk. What I learned: in the meeting, I was arguing to win. When I asked about her concern instead, the solution came quickly."

## Likely follow-ups

1. **"What would you have done if the conversation didn't work?"** "I'd suggest bringing in a neutral third person, like our tech lead, framed as 'help us decide', not 'tell them they're wrong'."
2. **"Did you involve your manager?"** Ideally not until after you'd tried directly. If you did, explain how you framed it.
3. **"What was your part in the conflict?"** Always have an honest answer. This is the most important follow-up.
4. **"How do you deal with a teammate who doesn't pull their weight?"** Talk to them privately first, understand if something is going on, then agree on clear expectations. Escalate only if it continues.
5. **"Tell me about a conflict you didn't resolve well."** Have a shorter, honest example and what you'd do differently.

## Practise it

1. List three conflicts with peers: technical, process, or working style.
2. For each, write your teammate's view in their own words, as fairly as you can.
3. Pick the one where you can show a direct conversation and a good relationship afterwards. Write the STAR in under 350 words.
4. Include one sentence where you admit your own part.
5. Prompt for your own version: *"What was the friction? What did my teammate care about that I didn't see at first? What did we agree, and what was my contribution to the problem?"*
