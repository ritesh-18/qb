# 26 · Tell me about a time you raised the quality bar

## What they're really asking

Do you hold yourself and your team to high standards, and can you lift others' standards without being a pain? "Quality" could be testing, reliability, code review, observability, documentation, latency or user experience. At SDE-2 level they want to see that you improved quality for the team, not only in your own code.

**Amazon leadership principles:** Insist on the Highest Standards; Ownership; Invent and Simplify; Hire and Develop the Best (if you taught others).

## What a strong answer shows

- You noticed a quality gap, usually from evidence: incidents, bugs escaping, flaky tests, slow pages.
- You fixed it in a way that lasts: a check, a tool, a standard, a template, not a single heroic clean-up.
- You brought the team along. People adopted the higher bar because it helped them.
- You were practical. You didn't demand 100 percent coverage or block every PR.
- There is a measurable result.

## Red flags

- "I'm a perfectionist and I rejected lots of PRs." This sounds like a bottleneck, not a leader.
- Quality for its own sake, with no link to customer or team impact.
- Only your own work improved.
- The bar was raised, but delivery slowed a lot and you don't acknowledge it.
- Vague results like "code quality improved."

## STAR template

**Situation (20 seconds).** "On my team, \_\_\_ (quality gap) was causing \_\_\_ (bugs, incidents, slow reviews) at a rate of \_\_\_."

**Task (10 seconds).** "I decided to \_\_\_ because \_\_\_."

**Action (60 to 70 seconds).**
- "I measured the gap: \_\_\_."
- "I introduced \_\_\_ (tool, check, standard)."
- "I made it easy to adopt by \_\_\_."
- "I got buy-in by \_\_\_."

**Result (20 seconds).** "Bugs / incidents / review time went from \_\_\_ to \_\_\_. The practice is still used: \_\_\_."

About 2 minutes in total.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "Our team of six owned the booking APIs for a travel app. We deployed about 15 times a week, and in one quarter, seven bugs reached production that our tests should have caught. Looking at them, five were in API contract changes: a field renamed, a type changed from number to string, or a required field added. The mobile app would then crash or show blank screens."

**Task.** "Nobody had asked me to fix this, but I had been on call for two of those incidents. I wanted contract-breaking changes to be caught before merge, without adding a lot of manual work."

**Action.** "I looked at options. Full end-to-end tests with the mobile app were too slow and flaky. Instead I proposed contract tests: we already had an OpenAPI spec, a file that describes each endpoint's request and response shape, but it was out of date and nobody trusted it.

I did it in three steps. First, I generated the spec from our TypeScript types so it could never go stale. Second, I added a CI step that compared the new spec to the one on the main branch and failed the build on breaking changes, like a removed field or changed type, unless the PR had a label saying the mobile team had agreed. Third, I wrote a short page on how to make non-breaking changes: add new fields, keep old ones for two releases, then remove.

I demoed it in our team meeting using one of the real past incidents, showing that the check would have blocked it. One senior engineer worried about false alarms. I agreed to keep it as a warning, not a blocker, for two weeks and share how often it fired. It fired four times; three were real breaks."

**Result.** "We switched it to blocking. In the next two quarters we had zero contract-related production bugs, against five in the quarter before. The mobile team said their crash rate from API changes went to near zero. Two other teams copied the CI step."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I worked on an AI team that built features using LLMs, like email drafting and meeting summaries. Our 'testing' was each engineer trying a few examples by hand. Users kept reporting the same kinds of issues: summaries that invented action items, and drafts in the wrong tone. Each fix seemed to cause a different problem somewhere else."

**Task.** "I wanted us to stop shipping prompt and model changes on gut feeling, and to make this practical for a team of four engineers."

**Action.** "I started small with my own feature, meeting summaries. I collected 150 real meetings with permission, and wrote down for each the correct action items, reviewed by two people. I wrote three automatic checks: does every action item appear in the transcript (to catch made-up items), is the summary under the length limit, and an LLM-graded score for coverage that I calibrated against my own ratings on 50 examples until they agreed about 85 percent of the time.

Then I made it a standard. I wrote a template so any feature could plug in its own dataset and checks, and added a CI job that posted a score table on every pull request that touched prompts. I didn't make it block merges at first. I just made the numbers visible. Within a month, people started asking 'what did the eval say?' in reviews on their own."

**Result.** "Made-up action items in summaries dropped from about 1 in 8 summaries to about 1 in 40. All four features had eval sets within two months. Our team lead later made 'eval score in the PR' part of our definition of done. Making the numbers visible did more than any rule I could have written."

## Likely follow-ups

1. **"How did you avoid slowing the team down?"** Mention warnings before blockers, automation over manual steps, and keeping CI time low.
2. **"Did anyone push back?"** Describe a real concern and how you handled it with data or a trial period.
3. **"How do you decide what 'high quality' means?"** Tie it to customer impact and incident data, not personal taste.
4. **"How do you raise the bar in code review without being difficult?"** Explain the reason in comments, separate must-fix from nice-to-have, and praise good patterns.
5. **"What's a standard you think is overrated?"** A thoughtful answer, like strict 100 percent coverage, shows judgement.

## Practise it

1. List one quality problem in your team that you fixed in a lasting way: a check, tool or practice.
2. Find the before and after numbers. Bugs escaped, incidents, review time, flaky test rate.
3. Include how you got others to adopt it.
4. Write your own version with the template and rehearse in 2 minutes.
