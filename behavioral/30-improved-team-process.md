# 30 · Tell me about a process you improved for your team

## What they're really asking

Do you notice friction in how your team works, and do you fix it? Processes include deployments, on-call, code review, sprint planning, incident reviews, onboarding and release testing. They want an engineer who improves the system the team works in, not only the code.

**Amazon leadership principles:** Invent and Simplify; Ownership; Frugality (saving time); Deliver Results; Earn Trust (getting buy-in).

## What a strong answer shows

- You measured the pain before changing anything: hours lost, wait times, error rates.
- You understood why the process existed, so you didn't remove a safety step by accident.
- You involved the team and tried the change on a small scale first.
- The new process is simpler or more automatic, not just more rules.
- You measured the result and the change stuck.

## Red flags

- Adding process for its own sake: more meetings, more approvals, more documents.
- "I told everyone to follow the new process." No buy-in.
- A tool you introduced that nobody uses now.
- No numbers.
- The change helped you but annoyed everyone else.

## STAR template

**Situation (20 seconds).** "Our team's \_\_\_ process worked like this: \_\_\_. The problem was \_\_\_ (in numbers)."

**Task (10 seconds).** "I took this on because \_\_\_."

**Action (60 to 70 seconds).**
- "I measured: \_\_\_."
- "I found the root cause: \_\_\_."
- "I proposed \_\_\_, and tried it for \_\_\_ with \_\_\_."
- "I adjusted based on feedback: \_\_\_."
- "I made it stick by \_\_\_ (automation, docs, checklist)."

**Result (20 seconds).** "\_\_\_ went from \_\_\_ to \_\_\_. Still in use: \_\_\_."

About 2 minutes in total.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "On my team of seven, on-call was painful. Whoever was on call got around 35 alerts a week, many at night. People dreaded their week, and two engineers had mentioned it in their one-on-ones as a reason they were thinking of leaving. When I looked at a month of alerts, about 70 percent needed no action: they were noisy thresholds or alerts that resolved themselves within minutes."

**Task.** "I was due to be on call next and decided to fix the alerting process, not just survive my week. I told my manager I'd spend some of my on-call time on it."

**Action.** "I exported a month of alerts into a spreadsheet and added a column: 'what did the on-call person actually do?' I asked the last four on-call engineers to fill it in for their weeks, which took each of them about 15 minutes. That gave me data instead of opinions.

The patterns were clear. Some alerts fired on CPU above 70 percent, which happened every evening at peak and was normal. Some fired on a single failed health check. Some were duplicates: three alerts for the same database issue.

I proposed three rules for the team: every alert must link to a runbook step, alert on user impact like error rate and latency rather than on CPU, and an alert must fire for at least five minutes before paging. I didn't change everything at once. I sent the proposal, the team discussed it in one meeting, and we agreed to try it for two weeks. A teammate pointed out that one 'noisy' disk alert had once caught a real problem, so we kept it but made it a daytime ticket instead of a page.

I also added a 15-minute review at the end of each on-call week: go through the pages, and for each one decide to fix, tune or delete."

**Result.** "Pages per week dropped from about 35 to about 8, and night pages from around 10 to 2. Our time to respond to real incidents improved because people trusted the pages. The weekly review is still running a year later. Neither of the engineers who had complained left."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "Our AI team shipped prompt changes in a messy way. An engineer edited a prompt, tried it in a notebook, and pasted it into the code. There was no record of which prompt version was live, and when quality dropped, nobody could tell which change caused it. Releases also needed a product person to manually try 20 examples, which often took two or three days."

**Task.** "I proposed fixing the release process for prompts, since I was the one who'd spent two days tracking down a bad prompt change the previous month."

**Action.** "I spoke to the three other engineers and the product manager to understand what each needed. The engineers wanted speed. The product manager wanted confidence that nothing would break for users. Both were fair.

I set up three things. Prompts moved into versioned files in the repo, so every change went through a pull request with a diff. A CI job ran our evaluation set, about 200 examples, and posted a score table on the pull request, with a comparison to the live version. And instead of the product manager testing 20 examples by hand, the CI table highlighted the ten examples where outputs changed the most, so she only reviewed those.

We tried it on one feature for three weeks. The product manager asked for the ten changed examples to be shown side by side, old and new, which I added. Then we rolled it out to all features."

**Result.** "Prompt release time went from two or three days to usually the same day. When a regression did slip through two months later, we found the cause in about 20 minutes by looking at the prompt history. The product manager said she was more confident than before, while spending about a quarter of the time."

## Likely follow-ups

1. **"How did you get buy-in?"** Data from the team, a trial period, and including their suggestions.
2. **"What if the team had rejected your change?"** Accept it, ask what problem they'd prefer to solve, and try a smaller step.
3. **"How did you know it would stick?"** Automation, a recurring review, or making it part of the definition of done.
4. **"Did any part of your change fail?"** Be honest about an element you dropped.
5. **"What process would you improve in your current team today?"** Have a real, specific answer ready.

## Practise it

1. List three things about how your team works that waste time. Pick one you actually improved.
2. Find a before-and-after number. If you didn't measure, estimate and say so.
3. Check that your change made things simpler or more automatic, not heavier.
4. Write your own version with the template and rehearse it in 2 minutes.
