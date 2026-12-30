# 29 · Tell me about a time you influenced people without authority

## What they're really asking

Can you get things done when you aren't the boss? Most important work at SDE-2 needs other people: another team to change their API, peers to adopt a practice, a product manager to change a priority. They want to see that you persuade with data, empathy and patience, rather than complaining or escalating at the first hurdle.

**Amazon leadership principles:** Earn Trust; Have Backbone; Disagree and Commit; Think Big; Ownership.

## What a strong answer shows

- You understood what the other people cared about, and framed your idea in their terms.
- You used evidence: data, a prototype, a past incident.
- You made it easy to say yes: you offered to do part of the work, started small, or ran a trial.
- You built allies before the big meeting.
- You were willing to change your idea based on their feedback.
- The idea was adopted, and you can show the result.

## Red flags

- You escalated to managers immediately to force it.
- "I explained it and they agreed." No resistance means no influence was needed.
- You treated the other side as obstacles rather than people with their own pressures.
- You won, but relationships were damaged.
- The influence was over someone junior to you, which is not "without authority."

## STAR template

**Situation (20 seconds).** "I needed \_\_\_ (team or people) to \_\_\_. I had no authority over them because \_\_\_."

**Task (10 seconds).** "Why it mattered: \_\_\_. Their initial reaction: \_\_\_."

**Action (60 to 70 seconds).**
- "I learned what they cared about: \_\_\_."
- "I gathered evidence: \_\_\_."
- "I made it easy by \_\_\_ (prototype, doing the first part, a small trial)."
- "I got support from \_\_\_ before \_\_\_."
- "I changed my proposal when \_\_\_ pointed out \_\_\_."

**Result (20 seconds).** "They \_\_\_. The impact was \_\_\_. What I learned about persuading: \_\_\_."

About 2 minutes in total.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "At my company, five backend teams each logged in their own format. Some used plain text, some JSON, and there was no shared request ID. When an order failed, tracing it across services meant searching five log formats by timestamp. During one incident, it took us about 90 minutes just to find which service failed."

**Task.** "I wanted all teams to adopt structured JSON logging with a shared request ID passed between services. I was an engineer on one of those five teams, with no say over the other four. When I raised it in the backend guild meeting, the response was polite but flat: everyone agreed it was a good idea, and nobody had time."

**Action.** "I realised 'good idea, no time' meant the cost to them was too high. So I worked on lowering the cost.

First, I built a small shared logging library for our Node services. It added the request ID from the incoming header, logged in JSON, and kept the same function names as the logger most teams already used, so switching was mostly changing an import. I used it in my own team's services first.

Second, I gathered evidence. I took the last three cross-service incidents and wrote how long tracing took, and then showed the same trace in our dashboard using the new logs, where it took under two minutes.

Third, I talked to each team's tech lead separately, before any group meeting, and asked what would stop them. One team was worried about log volume costs. I measured it: JSON logs were about 15 percent bigger. I added a sampling option for debug logs, which more than covered that. Another team used Python, so I wrote a small equivalent with their help.

Then I offered to pair with one engineer from each team for an hour to make the switch."

**Result.** "Within two months, four of the five teams had switched. The fifth did it the following quarter when they rewrote their service. In the next cross-service incident, we found the failing service in about 10 minutes. I learned that when people agree in principle but don't act, the fix is usually to make the first step tiny."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I was the AI engineer on a product squad building a resume-screening helper for recruiters. The product manager and the design lead wanted to show recruiters an AI 'fit score' from 1 to 100 for each candidate. I was worried about this, and I didn't have authority over the product decision."

**Task.** "My concern was that a single precise-looking number would make recruiters trust it too much, and in testing it was not stable: the same resume could score 62 one run and 74 the next. There were also fairness risks if the score drifted based on college names or gaps in employment."

**Action.** "I knew arguing in the abstract wouldn't work. The product manager cared about recruiter speed, and the design lead cared about a clean interface.

So I ran an experiment. I took 40 resumes and scored each five times. I showed a chart where the same candidate moved by up to 15 points between runs. Then I changed resume details that should not matter, like swapping college names between two similar resumes, and showed the score moved by an average of 6 points. That made the risk concrete.

Then I offered an alternative that served their goals. Instead of a number, the AI would list which of the job's must-have skills it found in the resume, with the quoted line as evidence, and flag missing ones. I built a rough prototype in two days so they could see it. The design lead suggested showing it as checkmarks, which was better than my version."

**Result.** "We shipped the evidence-based checklist. In a pilot with 12 recruiters, screening time per resume dropped by about 30 percent, which was the product manager's real goal. Recruiters said they trusted it because they could see the evidence. The product manager later asked me to review other AI feature specs early. I learned to bring a demo, not only a concern."

## Likely follow-ups

1. **"What if they had still said no?"** Say you'd accept it, record your concern, and find ways to reduce the risk inside their decision.
2. **"Did you ever escalate?"** If you did, explain it was a last step, done openly, with the other person aware.
3. **"How did you find out what they cared about?"** One-on-one conversations, their team's goals, their past complaints.
4. **"Who was the hardest person to convince, and why?"** Show empathy for their position.
5. **"How long did it take?"** Influence is often slow. It's fine to say months.

## Practise it

1. Think of a change you got others to adopt: a tool, a practice, a design decision, a priority change.
2. Write down who resisted and why, in their words. If nobody resisted, choose a different story.
3. Make sure your actions include lowering their cost and using evidence.
4. Write your own version with the template and rehearse in 2 minutes.
