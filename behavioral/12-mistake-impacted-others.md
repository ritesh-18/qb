# 12 · Tell me about a mistake that affected your team or customers

## What they're really asking

This is close to "biggest failure" (file 11), but with a sharper focus: **when your mistake hurts other people, how do you behave?** The interviewer wants to see:

- Do you tell people quickly and directly, or hope nobody notices?
- Do you fix the impact on others first, before protecting yourself?
- Do you apologise properly and take responsibility in front of others?
- Do you fix the system that allowed the mistake, so it doesn't happen to the next person?

This question is very common in bar raiser rounds because it tests integrity under pressure.

**Leadership principles:** **Earn Trust** (main), **Ownership**, **Customer Obsession**, **Success and Scale Bring Broad Responsibility**.

## What a strong answer shows

- A clear mistake that was yours, with real impact on customers or teammates
- Quick disclosure: you raised it yourself, ideally before anyone else noticed
- Priority on fixing the impact for affected people
- A blameless approach to the root cause, including fixing the process or tooling
- Respectful handling of the people affected (apology, help, follow-up)
- A specific change in your behaviour or the team's safeguards

## Red flags

- Someone else discovered the mistake and you only admitted it then
- Minimising the impact: "It was only a few customers"
- Spreading the blame: "The reviewer should have caught it"
- No mention of the people affected, only the technical fix
- No change to prevent it happening again

## STAR template

Total: about 2 minutes.

**Situation (about 15 seconds)**
> "At \_\_\_, I \_\_\_ (what you were doing: a deploy, a migration, a config change)."

**Task (about 10 seconds)**
> "I was responsible for \_\_\_."

**Action, part 1: the mistake and discovery (about 25 seconds)**
> "I \_\_\_ (the mistake, plainly). I noticed when \_\_\_. It affected \_\_\_ (who, how many, how)."

**Action, part 2: the response (about 45 seconds)**
> "Straight away, I \_\_\_ (told whom). To fix the impact, I \_\_\_. For the people affected, I \_\_\_ (apology, support, communication)."

**Result and learning (about 25 seconds)**
> "In the end, \_\_\_ (outcome). To make sure it can't happen again, I \_\_\_ (safeguard). Personally, I now \_\_\_."

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "At my fintech company, I was running a data migration to move merchants' settlement bank account details into a new, encrypted table as part of a compliance project.
>
> **Task.** I wrote and ran the migration script.
>
> **Mistake and discovery.** My script copied the account details correctly, but for merchants with more than one bank account, it kept only the most recent one and marked it as primary. I'd tested on a staging copy where almost no merchants had more than one account. In production, about 340 merchants had two accounts, and about 60 of them had deliberately chosen the older one as their primary for settlements.
>
> I noticed the next morning when I was checking my own post-migration report, which showed fewer account rows than I expected. That day's settlement run was scheduled for 2 p.m., and 60 merchants would have been paid into the wrong account.
>
> **Response.** I told my manager and the settlements team lead within 15 minutes, with the list of affected merchants. We agreed to hold settlements for those 60 merchants only, so everyone else was paid normally. I wrote a fix script from the backup table, had a teammate review it line by line, and ran it by noon. I then personally checked all 60 merchants against the original data.
>
> Settlements for those 60 went out about three hours late that day. I worked with the support team on a short message to those merchants explaining the delay, and I joined the calls for the two merchants who asked for an explanation.
>
> **Result and learning.** No money went to a wrong account, but 60 merchants were paid late, and I'd caused it. In the postmortem, I proposed and built two safeguards: every migration now runs a row-count and checksum comparison before it's marked complete, and staging data is now refreshed from an anonymised copy of production monthly, so edge cases like multiple accounts exist in testing. Personally, I now write down the data assumptions of any migration and check each one with a production query before I run it."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "I was improving the prompt for our AI reply suggestions to make them shorter, because agents said they were too long.
>
> **Task.** I owned the prompt change and its rollout.
>
> **Mistake and discovery.** My change worked on our eval set and I shipped it to all customers on a Thursday. What I'd missed was that one customer, a travel company, had a custom instruction in their configuration: always include the booking reference and the cancellation policy link. My new prompt template put the customer-specific instructions in a different place, and the model often ignored them. For about two days, that customer's agents got suggestions missing the policy link, and because they trusted the suggestions, they sent around 400 replies without it.
>
> Their support manager raised it with our account manager on the Saturday, which is how I found out.
>
> **Response.** I rolled back the prompt for that customer within an hour of hearing, and confirmed with them that new suggestions were correct. Then I checked every other customer with custom instructions. There were 11, and two more were affected in a smaller way. I rolled those back too.
>
> On Monday, I joined a call with the travel company's support manager and our account manager. I explained what happened in plain terms, apologised, and offered to generate a list of the 400 affected conversations so their team could send a follow-up with the policy link. They took us up on it, and I generated the list the same day.
>
> **Result and learning.** The customer stayed, and the account manager said the quick, honest explanation helped. I added customer-specific instructions to our eval: for every customer with custom instructions, five test cases that check those instructions are followed. Prompt changes now roll out to 10% of customers for a day before going wider. My personal lesson: our eval set tested the average customer, and my change broke the customers who were different. I now ask 'who is different?' before any rollout."

## Likely follow-ups

1. **"How did you feel when you realised?"** Be human: "My stomach dropped, honestly. But the most useful thing was to get the list of affected merchants and tell my manager quickly."
2. **"Did you consider not telling anyone?"** A clear no, with the reason: "The cost of someone else finding it later is much higher, and the people affected needed it fixed fast."
3. **"What did your manager say?"** Share honestly. Many managers say "thanks for raising it quickly", which you can mention without bragging.
4. **"Whose fault was it, really? Didn't someone review it?"** Take ownership, then talk about the process: "Yes, it was reviewed, but I wrote and ran it, and I'd made the assumption. We fixed the process so reviewers have a checklist for migrations."
5. **"How did the customer or team react?"** Be truthful. If someone was upset, say so and how you handled it.

## Practise it

1. Think of a mistake where someone other than you felt the impact: a customer, another team, an on-call teammate.
2. Write down the timeline: when you made the mistake, when you discovered it, when you told someone. The last two should be close.
3. Write the STAR in under 350 words. Make sure there's at least one sentence about the people affected, not only the system.
4. Check the safeguard: is it a change to the system or process, plus a change in your own habits?
5. Prompt for your own version: *"Who was hurt by my mistake, and how? How fast did I tell someone? What did I do for the people affected? What safeguard exists now that didn't before?"*
