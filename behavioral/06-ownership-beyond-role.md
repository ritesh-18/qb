# 06 · Tell me about a time you took ownership of something outside your role

## What they're really asking

"When you see a problem that isn't officially yours, do you walk past it or fix it?" At SDE-2, companies expect you to look beyond your ticket queue: an orphaned service, a flaky deploy pipeline, a broken onboarding doc, a customer issue that falls between two teams.

They also check judgement. Good ownership means you fix the problem *and* bring the right people along. Bad ownership means you quietly change another team's service, or drop your own commitments to chase something interesting.

**Leadership principles:** **Ownership** (the main one: "leaders never say 'that's not my job'"), **Bias for Action**, **Earn Trust**, **Success and Scale Bring Broad Responsibility**.

## What a strong answer shows

- A real gap: something that mattered and that nobody owned
- Initiative: you noticed and acted without being told
- Good judgement about boundaries: you informed or involved the owners
- You didn't let your own work suffer, or you openly negotiated the trade-off
- A lasting fix (process, tool, documentation), not just a one-time patch
- Clear impact with a number

## Red flags

- The "outside your role" task was actually your job
- You acted behind someone's back, or changed another team's code without telling them
- Heroics that created a single point of failure: you fixed it, but only you understand it
- Your own deliverables slipped and you didn't tell anyone
- A story where you complain that others weren't doing their job

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, there was \_\_\_ (problem) in \_\_\_ (area), which belonged to \_\_\_ (another team / nobody). It was causing \_\_\_ (impact)."

**Task (about 15 seconds)**
> "It wasn't my responsibility because \_\_\_. But I decided to take it on because \_\_\_ (why it mattered, why nobody else would)."

Guidance: make the "outside my role" boundary explicit. That's the point of the question.

**Action (about 60 seconds)**
> "First, I \_\_\_ (told the owner / manager, got agreement). Then I \_\_\_ (fix). To make sure it lasted, I \_\_\_ (handover, documentation, process). Meanwhile, for my own work, I \_\_\_ (how you protected your commitments)."

**Result (about 25 seconds)**
> "\_\_\_ (measurable outcome). \_\_\_ (who owns it now). I learned \_\_\_."

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "On our payments team, we depended on a small Go service that generated invoice PDFs for merchants. The engineer who wrote it had left, and the team that officially owned it had moved to a new product. It was failing for roughly 2% of invoices, usually large ones, and merchants were raising tickets asking for invoices every week. Support forwarded those tickets to whoever was on call, which was often my team.
>
> **Task.** It wasn't our service and I didn't know Go. But we were losing about four to five engineer-hours a week manually regenerating invoices, and merchants needed invoices for their GST filings, so it had a real cost for them.
>
> **Action.** First, I spoke to the owning team's manager. They agreed it was neglected but had no capacity for a quarter. I proposed that I fix the immediate bug and that we then formally decide who owns it. My manager agreed I could spend about 20% of my time on it for three weeks, and I moved one of my smaller tickets to the next sprint with the PM's agreement.
>
> I learned enough Go over a weekend to read the code. Using the logs, I found that the service loaded every line item into memory to render the PDF, and was killed by its 256 MB memory limit for invoices with more than about 3,000 lines. I changed it to stream line items in pages of 500 and render incrementally. I had the original team's tech lead review the pull request, so they knew exactly what changed.
>
> To make it last, I wrote a README covering how to run it locally, the main failure modes, and the alerts. I added an alert on the failure rate. Then I raised ownership in our platform sync, and we agreed my team would own it, since we were its main user.
>
> **Result.** The failure rate went from about 2% to under 0.05%, and the manual regeneration work stopped. The service now has a named owner and a runbook. What I learned: fixing the bug was the easy part. The ownership conversation is what stopped it from rotting again."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "Our AI team's features called OpenAI and Anthropic through a shared API key that the platform team managed. There was no per-feature tracking of cost or usage. One month, the bill came in about 70% higher than expected, and finance asked engineering to explain it. Nobody could, because no team owned model usage as a whole.
>
> **Task.** I was an engineer on the reply-suggestion feature, not on the platform team. But I'd been looking at our own usage logs and suspected I could find the cause, and I didn't want the answer to be 'turn off AI features'.
>
> **Action.** I told my manager and the platform lead that I'd like to investigate, and they were happy for me to. I added a small middleware in our shared LLM client library that tagged every model call with the feature name, the model, and token counts, and wrote them to our analytics warehouse. I made it a pull request to the platform team's repo, and they reviewed and merged it.
>
> Within two days of data, the cause was clear: a summarisation job, written by another team, was re-summarising entire ticket histories every time a new message arrived, instead of only the new message. It accounted for about 55% of spend. I didn't change their code. I shared the data with that team's lead and suggested an incremental approach, and they fixed it within a week.
>
> I then built a simple daily cost dashboard per feature, and proposed a monthly budget alert per feature. The platform team agreed to own the dashboard going forward.
>
> **Result.** The next month's spend came in about 45% lower than the spike, and every feature now has a visible cost line. Finance stopped needing to ask. The lesson I took: I could find the problem from outside, but the fix belonged to the team that owned the code, and treating it that way kept everyone on side."

## Likely follow-ups

1. **"How did you balance this with your own work?"** Be specific: "I agreed 20% of my time with my manager and moved one ticket with the PM's agreement." Never say your own work silently slipped.
2. **"How did the owning team react?"** Show you respected their ownership: you asked first, had them review, shared credit.
3. **"What if your manager had said no?"** "I'd have written up what I'd found and the cost, and raised it in the platform sync so it got prioritised by the right team."
4. **"Do you still own it?"** If ownership moved, say so. If you still own it, explain how it fits into your role now.
5. **"Have you ever taken ownership and regretted it?"** A thoughtful answer: a time you took on too much and had to hand something back. Shows self-awareness.

## Practise it

1. Think of things you fixed that weren't on your sprint board: documentation, alerts, flaky tests, CI pipelines, an orphaned service, a cost problem.
2. Pick the one with the clearest impact and the clearest "it wasn't mine" boundary.
3. Write it in STAR form in under 350 words. Make sure the Action includes how you involved the real owner.
4. Check for heroics: does your story end with a process or owner, or with "and I still fix it every month"?
5. Prompt for your own version: *"What problem did I notice that nobody owned? Who did I talk to before I acted? What did I leave behind so the fix outlasted me?"*
