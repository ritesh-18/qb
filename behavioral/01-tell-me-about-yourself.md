# 01 · Tell me about yourself

## What they're really asking

This is almost always the first question, and it sets the tone for the whole round. The interviewer is asking: "Give me a quick map of who you are professionally, so I know where to dig." They are also checking communication: can you summarise three years of work in 90 seconds without rambling?

It isn't a STAR question, but it borrows the same discipline: structure, specifics, and a clear ending.

**Leadership principles it touches:** none directly. But a good answer quietly signals **Ownership** (what you owned), **Deliver Results** (what you shipped) and **Learn and Be Curious** (how you've grown).

## What a strong answer shows

- A clear present-past-future structure, in about 90 seconds
- Your current role and scope in one or two sentences, with the domain and scale
- Two or three highlights with a number each, chosen to match the job you're interviewing for
- A logical thread: why your past leads naturally to this role
- A clean ending that hands the conversation back: "That's me in brief. Happy to go deeper into any of it."

## Red flags

- Reciting your resume line by line, starting from school
- Personal life details (hometown, hobbies, family) taking up more than one sentence, unless asked
- Going over 3 minutes
- No numbers, no specifics: "I've worked on many backend projects using many technologies"
- Ending with "...and yeah, that's it" with no link to this role
- A version that doesn't match your resume (interviewers have it open)

## STAR template

For this question, use **Present, Past, Future** instead of STAR. Total: about 90 seconds.

**Present (about 30 seconds)**
> "I'm a \_\_\_ (role) at \_\_\_ (company), where I work on \_\_\_ (team or product). We handle \_\_\_ (scale: users, requests, transactions). My main area is \_\_\_ (what you own)."

Guidance: pick the scale number that sounds most relevant to the target company. One sentence on tech stack is enough.

**Past (about 40 seconds)**
> "Over the last \_\_\_ years, a couple of things I'm proud of: first, \_\_\_ (highlight 1 with a number). Second, \_\_\_ (highlight 2 with a number). Before that, I \_\_\_ (one line on earlier role or how you started)."

Guidance: choose highlights that match the job description. Backend role: performance, reliability, design. AI role: shipped LLM features, evaluation, cost.

**Future (about 20 seconds)**
> "I'm now looking for \_\_\_ (what you want next), which is why this role at \_\_\_ interested me: \_\_\_ (one specific reason)."

Guidance: the "why" should be specific to them, not generic. Then stop.

## Example answer: backend SDE-2

*Made-up example to adapt. Replace every detail with your own.*

> "I'm a backend engineer with about three and a half years of experience, currently an SDE-2 at a mid-sized fintech in Bengaluru. I'm on the payments platform team. We process around 8 to 10 lakh UPI and card transactions a day for merchants, and I own the reconciliation and refunds services, which are written in Java with Spring Boot, Postgres and Kafka.
>
> Two things from the last couple of years I'm proud of. First, I led the move of our reconciliation from a nightly batch job to an event-driven pipeline. Merchants used to see mismatches the next morning; now they see them within about five minutes, and the support tickets on that topic dropped by roughly 40%. Second, I found and fixed a race condition that was causing occasional duplicate refunds. It took two weeks to track down, and it taught me a lot about database isolation levels.
>
> I started as an SDE-1 in the same company, working on merchant onboarding APIs, which is where I learned to write services that other teams depend on.
>
> Now I'm looking for a role where I can own a larger system with more scale and more design decisions. Your team's work on the order platform, especially handling sale-day traffic, is exactly the kind of problem I want to spend the next few years on. That's me in brief. Happy to go deeper into any part."

Why it works: one clear role, a scale number, two highlights each with an outcome, a short "how I started", and a specific reason for this role. About 85 seconds spoken.

## Example answer: AI engineer

*Made-up example to adapt.*

> "I'm a software engineer with two years of experience, the last year of it focused on LLM applications. I work at a B2B SaaS startup that builds customer-support software. I'm on a team of four that builds the AI features: mainly a reply-suggestion system for support agents and a retrieval layer over each customer's help-centre articles. It's TypeScript and Python, with OpenAI and Anthropic models, and Postgres with pgvector for search.
>
> The thing I'm proudest of is the evaluation setup. When I joined the AI team, we changed prompts based on a few manual checks. I built a test set of about 400 real, anonymised tickets with graded answers, and an automated eval that runs on every prompt change. That caught two regressions before release and gave us the confidence to move to a cheaper model for about 60% of traffic, which cut our model costs by roughly a third.
>
> Before that I spent a year as a backend engineer on the same product, building the ticket-routing APIs, so I'm comfortable with the plumbing around the model too: queues, retries, rate limits and caching.
>
> I'm now looking for a role where AI is the core of the product and where I can work on harder retrieval and agent problems. Your work on the document-understanding agent is the reason I applied. Happy to go into any of this in more detail."

## Likely follow-ups

1. **"Tell me more about [highlight]."** This is the point of the question. Have a full STAR version of each highlight ready (see file 04). Expect them to pick the one with the biggest number.
2. **"Why did you move from backend to AI?" (or similar career-change question).** Give a genuine, forward-looking reason: "I got pulled into the first LLM feature because I'd built the API it plugged into, and I found the evaluation problem more interesting than anything else I'd worked on."
3. **"What exactly was your role in that?"** They're checking "I vs we". Be precise: "I designed it and wrote the producer and the reconciliation logic; a teammate built the dashboard."
4. **"What's the tech stack?"** Answer in one breath, then stop. Don't list every library.
5. **"Why are you looking to leave?"** See file 02. Keep it forward-looking and short.

## Variations of this question

- "Walk me through your resume." Same structure, but go slightly more chronologically, still under 2 minutes.
- "Introduce yourself." Same as above.
- "Tell me something not on your resume." Pick one thing that shows curiosity or ownership: a side project, a talk you gave, an internal tool you built.

## Practise it

1. Write your Present, Past, Future version in under 220 words. Count them.
2. Read it aloud with a timer. If it's over 100 seconds, cut the Past section first.
3. Make two versions: one for backend roles, one for AI roles. Change the highlights, not the facts.
4. Record yourself on video. Check that you don't start with your hometown or college unless you have under a year of experience.
5. Prompt for your own version: *"In one sentence, what do I do today and at what scale? Which two achievements, with numbers, best match the job description I'm applying to? What is one specific thing about this company that connects to what I want next?"*
