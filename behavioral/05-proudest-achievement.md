# 05 · What are you most proud of?

## What they're really asking

"What do you value, and what does 'good work' look like to you?" The story you choose tells them as much as the story itself. If you pick a tough migration, they learn you value hard technical problems. If you pick helping a junior engineer get promoted, they learn you value people. If you pick a hackathon prize, they learn... less.

They also check whether your idea of an achievement matches SDE-2 level: impact beyond your own tasks, done with some independence.

**Leadership principles:** **Deliver Results**, **Think Big**, **Ownership**, and sometimes **Hire and Develop the Best** if you choose a people story.

## What a strong answer shows

- Clear impact on users, the business, or the team, with a number
- Something you drove, rather than something that happened around you
- A reason it matters *to you*, beyond the outcome. This is what makes it personal and memorable
- Some difficulty or risk you had to get through
- Humility: credit to others where it's due

## Red flags

- An achievement from college or school (unless you're very junior)
- Awards or ratings without the work behind them ("I got 'exceeds expectations'")
- Something tiny for SDE-2 level ("I fixed a CSS bug")
- Something where your role was minor
- No explanation of why it mattered
- Sounding arrogant ("nobody else could have done it")

## STAR template

Total: about 2 minutes. This is a STAR answer with an extra "why I'm proud" sentence at the end.

**Situation (about 20 seconds)**
> "At \_\_\_, \_\_\_ (the problem or opportunity). It mattered because \_\_\_ (impact on users, money, or team)."

**Task (about 10 seconds)**
> "I \_\_\_ (took on / was given) \_\_\_ (responsibility), even though \_\_\_ (what made it a stretch: new area, short time, nobody owned it)."

**Action (about 50 seconds)**
> "I \_\_\_ (three to four concrete steps). The hardest part was \_\_\_, and I handled it by \_\_\_."

**Result (about 20 seconds)**
> "\_\_\_ (measurable result). \_\_\_ (any recognition or lasting effect)."

**Why I'm proud (about 15 seconds)**
> "I'm most proud of it because \_\_\_ (what it says about how you work: you took a risk, it outlasted you, it helped others)."

Guidance: the last part is what makes this question different from "most complex project". Don't skip it.

### Choosing your story

| Type of story | Signals | Good for |
|---|---|---|
| Hard technical project | Depth, persistence | Backend, infra, AI engineer roles |
| Something you started without being asked | Ownership, initiative | Any role, especially startups |
| Helping a teammate or team grow | Leadership, empathy | Hiring manager rounds, SDE-2 to senior track |
| Turning around a failing project | Resilience, judgement | Bar raiser rounds |

If your "most complex project" (file 04) is also your proudest, that's fine, but tell it from a different angle here: focus on why it mattered to you.

## Example answer: backend SDE-2

*Made-up example to adapt. This uses a people-and-process story, deliberately different from the project deep dive.*

> **Situation.** "When I became an SDE-2, our team's on-call was painful. We got about 12 to 15 pages a week, many at night, most of them for alerts nobody acted on. Two engineers had left in six months, and both mentioned on-call in their exit conversations.
>
> **Task.** Nobody owned on-call quality as a project. I offered to my manager to take it on for one quarter, alongside my feature work.
>
> **Action.** First, I exported three months of pages and tagged each one: was it actionable, who fixed it, how long it took. About 60% of pages needed no action. Second, I deleted or downgraded those alerts, but only after agreeing each one with the service owner, so nobody felt their safety net was removed without asking. Third, for the real alerts, I wrote a runbook for each one: what it means, the dashboard to check, the usual fix. I set a rule that any new alert needs a runbook link before it's merged. Fourth, I paired with every new joiner on their first on-call shift.
>
> The hardest part was getting people to agree to delete alerts. Engineers worried that a removed alert would hide a real outage. I handled it by changing the deleted alerts to dashboard-only metrics for a month, so we could check none of them mattered before removing them fully.
>
> **Result.** Within the quarter, pages dropped to about 3 or 4 a week, and night-time pages fell by around 70%. The runbook rule is still in place a year later, and two other teams copied it.
>
> **Why I'm proud.** It wasn't technically hard, but it changed how it felt to work on the team. A new joiner told me her first on-call week was calm because the runbooks told her what to do. That mattered more to me than any feature I've shipped."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "When our company started building LLM features, every engineer was writing prompts inside application code, with no way to test changes. When someone 'improved' a prompt for one case, it often broke another, and we found out from customer complaints.
>
> **Task.** I wasn't on the AI team at the time; I was a backend engineer. But I'd seen three regressions in a month and thought it was solvable, so I proposed a small evaluation framework to my manager and asked for two sprints.
>
> **Action.** I moved prompts into versioned files and built a simple runner. You give it a prompt version and a test set, it calls the model, and it scores outputs with a mix of exact checks (does the reply include the order ID?) and an LLM grader for tone and correctness. I collected the first 150 test cases by going through real complaint tickets with the support lead. I added it to CI so any pull request that changed a prompt showed a score diff as a comment.
>
> The hardest part was trust in the LLM grader. Engineers didn't believe its scores. So I had two support agents grade 100 outputs by hand and compared them with the grader. Agreement was about 85%, and I published the cases where they disagreed, which made people trust it more, not less.
>
> **Result.** In the next quarter, we caught four prompt regressions in CI before release. The test set grew to over 400 cases because other engineers added to it. It's also why I was moved onto the AI team full-time.
>
> **Why I'm proud.** I started it without being asked, from outside the team that owned the problem, and it became the way everyone works. It also changed my career direction."

## Likely follow-ups

1. **"Why that over [other achievement on your resume]?"** Explain your values: "The migration was more technically complex, but this one changed how the whole team works."
2. **"What would you do differently?"** Always have one answer. Example: "I'd have measured the baseline more carefully before starting, so the before-and-after was cleaner."
3. **"How did others react?"** Show you brought people along. Mention any pushback and how you handled it.
4. **"Who else helped?"** Name roles generously: "The support lead spent hours helping me label cases."
5. **"What did your manager say?"** Share real feedback if you got it, briefly and without bragging.

## Practise it

1. List three candidate achievements. For each, write one sentence on why it matters to you. Pick the one with the most honest "why".
2. Write the STAR plus "why I'm proud" in under 350 words.
3. Make sure it doesn't repeat the angle of your file 04 story if you'll use both in the same interview.
4. Say it aloud and check the "why I'm proud" sentence sounds like you, not like a press release.
5. Prompt for your own version: *"Which piece of work would I describe to a friend outside tech? What did I do that wouldn't have happened without me? What does it say about how I like to work?"*
