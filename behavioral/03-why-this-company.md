# 03 · Why do you want to join us?

## What they're really asking

"Have you done any homework, and do your reasons for joining match what we can actually offer?" Interviewers hear "great culture and great products" all day. They are filtering for:

- **Genuine interest.** Candidates who researched the company are more likely to accept, stay and be motivated.
- **Fit.** Does what you want (scale, domain, ownership, AI focus) match what the team does?
- **Seriousness.** Are you applying to 50 companies with the same answer?

It's asked by HR, the hiring manager, and sometimes at the end of a technical round.

**Leadership principles it touches:** **Customer Obsession** (do you understand their users?), **Learn and Be Curious** (did you dig?), **Think Big** (do you see where the company is going?).

## What a strong answer shows

- Specific knowledge of the product, the users and the engineering challenges
- A connection between your experience and their problems
- A personal reason that sounds true (you use the product, you've hit their kind of problem before)
- Awareness of the team or role, not just the brand
- About 60 to 90 seconds

## Red flags

- Generic praise: "It's a great company with a great culture"
- Only talking about brand, perks or pay
- Facts copied from the "About us" page with no point of view
- Getting basic facts wrong (wrong product, wrong business model)
- "I'm open to anything" (suggests you'll leave for anything too)
- Overly flattering, rehearsed-sounding answers

## STAR template

Use a three-reason structure: **product, problem, people (or growth)**. Total: about 75 seconds.

**Reason 1: the product or mission (about 20 seconds)**
> "First, the product. I \_\_\_ (use it / have seen it used / studied it), and what stands out is \_\_\_ (specific feature, user, or decision)."

Guidance: show you understand who the customer is and what problem the company solves for them.

**Reason 2: the engineering problem (about 30 seconds)**
> "Second, the engineering. From \_\_\_ (engineering blog, talk, job description, open-source repo), I understand your team works on \_\_\_ (specific challenge). I've worked on \_\_\_ (related experience), and I'd like to go deeper into \_\_\_."

Guidance: this is the most important part for an engineering interview. It shows you can contribute, not just admire.

**Reason 3: growth, team or stage (about 20 seconds)**
> "Third, \_\_\_ (stage of company, team size, ownership, learning culture). That matters to me because \_\_\_."

Guidance: tie this to what you said in "why are you leaving" (file 02). They should match.

### Where to find specifics (do this research the day before)

| Source | What to look for |
|---|---|
| Company engineering blog | Their stack, recent migrations, scale numbers they've published |
| Job description | The team's current project and the problems they mention |
| Conference talks (YouTube) | Architecture decisions and lessons |
| GitHub | Open-source projects; read a README |
| The product itself | Use it for 20 minutes; note one thing you like and one thing you'd improve |
| Recent news | Funding, launches, new markets (mention carefully, without speculation) |
| LinkedIn | Your interviewer's background, the team's size and seniority |

## Example answer: backend SDE-2

*Made-up example to adapt. Imagine the company is a quick-commerce grocery delivery app.*

> "Three reasons.
>
> First, the product. I've used it at home for about a year, and what I notice is how accurate the delivery time estimate is. That tells me there's serious engineering behind inventory and rider assignment, not just a nice app.
>
> Second, the engineering problem. I read your blog post about moving inventory reservation from a single Postgres database to a sharded setup per dark store. In my current team, I own refunds and reconciliation, which is about money correctness, so consistency under concurrency is something I care about. But our traffic is steady. Your traffic changes with the time of day and spikes during events like cricket matches, and I want to work on correctness at that kind of scale.
>
> Third, the stage. You're big enough to have real scale, but the platform team is still small enough, from what I see on LinkedIn about 15 engineers, that an SDE-2 owns whole services. That's what I'm looking for after three years in a more mature system."

## Example answer: AI engineer

*Made-up example to adapt. Imagine the company builds an AI assistant for chartered accountants and finance teams.*

> "First, the users. Finance teams spend hours matching invoices against ledgers and reading GST notices. I spoke to a friend who's a CA and she told me she spends most of the month-end on exactly this. Your product targets a real, painful workflow that people already spend hours on.
>
> Second, the technical problem. From your engineering talk at a meetup last year, I understand you combine document extraction with an agent that calls accounting software APIs, and that you've built your own evaluation harness because the output has to be exactly right. Evaluation is the part of AI engineering I've spent most of my time on: I built our eval set of 400 graded tickets and the automated checks that run on every prompt change. I'd like to apply that to a domain where mistakes have a real cost.
>
> Third, I want AI to be the core of the product. At my current company, AI is one feature among many. Here, the AI is the product, so the engineering bar on reliability and evaluation will be higher, and that's where I'll learn fastest."

## Likely follow-ups

1. **"What do you know about our product?"** Use what you learned from 20 minutes of using it. Name a feature, the user it serves, and one improvement idea (said humbly: "I'm sure there are reasons, but I wondered why...").
2. **"Who are our competitors? Why us over them?"** Name one or two competitors honestly and give one genuine difference: technical approach, customer segment, or team. Never badmouth the competitor.
3. **"What would you change about our product?"** Have one thoughtful, small idea. Frame it as a question: "I noticed the order-tracking page polls every few seconds. I wondered if server-sent events had been considered, or whether polling was simpler at your scale."
4. **"Which other companies are you interviewing with?"** Be honest at a high level: "A couple of other product companies in fintech and commerce. This role is my top choice because..." You don't need to name them.
5. **"Why this team specifically?"** Link to the job description and to what you said about the engineering problem.

## Practise it

1. Before each interview, spend 45 minutes on the research table above. Write down one fact from each source.
2. Write the three-reason answer in under 200 words. Replace any sentence that could apply to any company.
3. Test it: swap the company name for a competitor. If the answer still works, it's too generic.
4. Make sure your "why us" matches your "why leaving" (file 02). If you say you want scale when leaving, say they offer scale here.
5. Prompt for your own version: *"What did I personally notice using this product? Which specific engineering challenge of theirs have I seen a smaller version of? What about their stage or team gives me what I'm missing today?"*
