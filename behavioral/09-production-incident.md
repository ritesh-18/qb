# 09 · Tell me about a production incident you handled

## What they're really asking

"When things break at 2 a.m., are you calm, methodical and useful?" At SDE-2, you're expected to be a solid on-call engineer: mitigate first, communicate clearly, find the root cause, and make sure it doesn't happen again.

They're watching for:

- **Priorities:** do you stop the bleeding before investigating?
- **Method:** dashboards, logs, recent deploys, hypotheses
- **Communication:** status updates to stakeholders during the incident
- **Follow-through:** blameless postmortem, action items, and whether they got done

**Leadership principles:** **Ownership**, **Dive Deep**, **Bias for Action**, **Customer Obsession**, **Earn Trust**.

## What a strong answer shows

- Clear impact: what users saw, how many, for how long
- Mitigation before root cause (rollback, scale up, disable a feature, failover)
- A structured investigation, with the hypothesis that turned out right and the ones that didn't
- Calm communication during the incident
- A postmortem with concrete actions, some of which you did
- Numbers: time to detect, time to mitigate, users affected

## Red flags

- Spending an hour debugging while users were down, when a rollback was available
- Blaming the person who deployed the change
- Nobody told stakeholders what was happening
- "We fixed it" with no root cause or follow-up
- Your role was watching someone else fix it
- Exaggerating the drama

## STAR template

Total: about 2 to 2.5 minutes. Incidents have a natural timeline, so use it.

**Situation (about 20 seconds)**
> "At \_\_\_, during \_\_\_ (time, event), \_\_\_ (symptom: errors, latency, failed payments) started affecting \_\_\_ (users, percentage, money)."

**Task (about 10 seconds)**
> "I was \_\_\_ (on call / the owner / the incident lead)."

**Action (about 75 seconds)**
> "Detection: \_\_\_. First, to mitigate, I \_\_\_. That brought \_\_\_ back in \_\_\_ minutes. Then, to find the cause, I \_\_\_ (checked X, ruled out Y). The root cause was \_\_\_. During this, I \_\_\_ (communication: updates every N minutes to whom)."

**Result (about 25 seconds)**
> "Total impact: \_\_\_ (duration, users, orders). In the postmortem, we agreed \_\_\_ (actions). I owned \_\_\_, which I did by \_\_\_. Since then, \_\_\_."

### A useful timeline to rehearse

| Time | Event |
|---|---|
| T+0 | Alert fires or user reports |
| T+5 min | Acknowledged, incident channel opened |
| T+15 min | Mitigation applied |
| T+20 min | Metrics recovering, status update sent |
| T+hours or days | Root cause confirmed |
| T+1 week | Postmortem and action items |

Know these times for your story. Interviewers often ask "how long did it take to...?"

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "During the first evening of a festive sale at an e-commerce company, around 8 p.m., our order service started returning errors for about 30% of checkout requests. That was a few thousand failed orders in the first few minutes, at the busiest time of the year.
>
> **Task.** I was the on-call engineer for the order service that week, so I was the first responder and acted as incident lead until my manager joined.
>
> **Action.** The alert on error rate fired at 8:04. I opened the incident channel and posted the first update to the sale war room: 'Checkout errors at 30%, investigating, next update in 10 minutes.'
>
> The dashboards showed the errors were database connection timeouts. Traffic was about 6 times normal, which we'd expected, and we had scaled the service from 20 to 60 pods for the sale. My first hypothesis was the database itself, but its CPU was at 45% and query latency was normal. So the database wasn't overloaded; we simply couldn't get connections.
>
> Then the arithmetic clicked. Each pod had a connection pool of 20, so 60 pods wanted 1,200 connections, but the database was configured for a maximum of 800. Pods were waiting for connections and timing out.
>
> To mitigate, I had two choices: scale pods down, which would reduce capacity, or reduce the pool size per pod. I reduced the pool to 12 per pod through a config change and rolling restart, which took about 8 minutes. Error rates fell below 1% by 8:21. I posted that in the war room with the next steps.
>
> The deeper cause was that our scaling plan for the sale only looked at pod CPU, not at shared resources downstream.
>
> **Result.** Total impact was about 17 minutes of elevated errors. I wrote the blameless postmortem. We agreed three actions: put a connection proxy, PgBouncer, in front of the database so pods share a fixed pool; add a pre-sale checklist that calculates connection totals for the planned pod count; and alert at 80% of max connections. I did the checklist and the alert in the following week, and a teammate rolled out PgBouncer. At the next sale, we scaled to 80 pods with no connection issues."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "One Monday morning, our AI reply-suggestion feature started returning suggestions that ignored the customer's question. Agents saw generic replies like 'Thank you for reaching out, how can I help?' for about 40% of tickets. It wasn't an outage, so no error alert fired; a support lead reported it in our Slack channel at around 10:30.
>
> **Task.** I was the engineer on call for the AI features.
>
> **Action.** First, I checked whether it was everyone. Our feedback dashboard showed thumbs-down rates had jumped from about 8% to 35% since roughly 9 a.m. I posted in the support channel that we were investigating and suggested agents ignore suggestions for now.
>
> I checked our recent deploys. There was no code deploy since Friday. But a prompt change had gone out on Friday evening through our prompt configuration system, which didn't go through the same release process as code. It added instructions about tone, and it moved the ticket text to after a long block of policy text. With long tickets, the context was being truncated, and the ticket text was the part being cut.
>
> To mitigate, I rolled the prompt back to the previous version through the config system. That took about 5 minutes, and within 15 minutes thumbs-down rates were back to normal. I confirmed it by running our eval set on both versions: the new prompt scored 71% against 88% for the old one. The eval had never been run on the change because prompt config changes skipped CI.
>
> **Result.** Impact was about an hour and a half of poor suggestions for roughly 40% of tickets. No customer data was exposed, but agents lost trust for a while. In the postmortem, we agreed that prompt changes would go through the same pull request and CI eval as code, with a minimum score to merge. I built that check. We also added an alert on the thumbs-down rate, so we'd detect quality problems without waiting for a person to notice. It caught a smaller regression two months later within 20 minutes."

## Likely follow-ups

1. **"Why did you choose that mitigation over [alternative]?"** Explain the trade-off: speed, risk, capacity. Rollback first is almost always right if available.
2. **"How did you communicate during the incident?"** Who, how often, what you said. Mention a fixed update rhythm.
3. **"Who caused it? How did you handle that?"** Keep it blameless: "The process allowed it. The person who made the change was in the postmortem and helped design the fix."
4. **"What would have caught it earlier?"** Name the monitoring or test gap you closed afterwards.
5. **"Were all the action items done?"** Be honest. If one is still open, say why.
6. **"What's the worst incident you've seen?"** Have a second, shorter story ready.

## Practise it

1. Write the incident as a timeline first: times, symptoms, actions, recovery. Then turn it into STAR.
2. Make sure mitigation comes before root cause in your Action section.
3. Count the numbers in your answer: duration, users affected, before and after metrics. Aim for at least four.
4. Practise drawing the system involved in under a minute; interviewers often ask.
5. Prompt for your own version: *"What did users see, and for how long? What was the first thing I did to stop the damage? What's different in our system or process now because of this incident?"*
