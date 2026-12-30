# 14 · Tell me about a time you had to learn something new quickly

## What they're really asking

"When you're dropped into something unfamiliar, how do you get productive?" Tech changes constantly, and at SDE-2 you'll often take over code you didn't write, in languages or tools you don't know. For AI engineer roles, this question matters even more, because the field changes every few months.

They want to see your **learning method**: how you find what matters, how you check your understanding, and how fast you deliver something real.

**Leadership principles:** **Learn and Be Curious** (main), **Bias for Action**, **Deliver Results**, **Dive Deep**.

## What a strong answer shows

- A real need with time pressure: a deadline, an incident, an orphaned system
- A deliberate method: what you learned first, what you skipped, how you tested understanding
- Use of people as well as documents: asking experts, pairing, code reviews
- A real deliverable that shows you learned enough to be useful
- Awareness of what you didn't know, and how you managed that risk
- How you've reused the method since

## Red flags

- "I watched a course" with no applied result
- Learning something that wasn't really needed, out of curiosity only (fine, but not for this question)
- Shipping something risky without knowing it well enough, and no safeguards
- Exaggerating: "I mastered Kubernetes in a week"
- No method; it just happened

## STAR template

Total: about 2 minutes.

**Situation (about 20 seconds)**
> "At \_\_\_, we needed \_\_\_ (what), and it required \_\_\_ (technology, domain) that I had \_\_\_ (no / little) experience with. The time available was \_\_\_."

**Task (about 10 seconds)**
> "I was responsible for \_\_\_."

**Action (about 65 seconds)**
> "My approach was: first, \_\_\_ (find the 20% that matters: the core concepts, the existing code). Second, \_\_\_ (learn by doing: small prototype, reading tests). Third, \_\_\_ (check with experts: review, pairing). To manage the risk of gaps, I \_\_\_."

**Result (about 25 seconds)**
> "Within \_\_\_, I \_\_\_ (delivered what). \_\_\_ (outcome). The method I took from it is \_\_\_, and I used it again when \_\_\_."

### A learning method you can describe

| Step | What it looks like |
|---|---|
| Map the territory | Read the README, the architecture doc, the main data flow. Draw it. |
| Find the core | Identify the 3 to 5 concepts that everything depends on |
| Learn by changing | Make a tiny change end to end: run it, test it, deploy to staging |
| Read the tests | Tests show the intended behaviour more reliably than docs |
| Ask early | Book 30 minutes with someone who knows it, with a list of questions |
| Get reviewed | Ask an expert to review your first real change carefully |

## Example answer: backend SDE-2

*Made-up example to adapt.*

> **Situation.** "At my company, the engineer who owned our notification service, written in Go, left with two weeks' notice. Our team, which worked in Java, was asked to take it over. That same month, we needed to add WhatsApp as a notification channel for order updates, because the business had signed a contract with a WhatsApp Business API provider. I'd never written Go.
>
> **Task.** I volunteered to be the new owner and to build the WhatsApp channel within about four weeks.
>
> **Action.** In the outgoing engineer's last two weeks, I asked for three one-hour sessions. Before each one, I read the code and wrote down questions. In the first, I asked him to walk me through one notification from API call to delivery. I drew it as a diagram and checked it with him.
>
> For Go itself, I didn't try to learn the whole language. I did the official Go tour over a weekend, then focused on what the service used: goroutines and channels for the worker pool, the context package for timeouts, and the error-handling style. I read the existing tests first, because they showed how each part was supposed to behave.
>
> My first change was tiny: adding a field to a log line, deployed through the full pipeline. That taught me the build and deploy process before I touched anything important.
>
> For the WhatsApp channel, I copied the structure of the existing SMS channel, so my code followed the patterns already there. I asked a Go-experienced engineer from another team to review my first two pull requests carefully. He found a goroutine leak where I hadn't cancelled a context on timeout, which I would have missed.
>
> **Result.** The WhatsApp channel went live in three and a half weeks and now sends around 2 lakh messages a day. Since then, I've owned the service, and I've onboarded another engineer using the same three-session approach. The method I took from it: learn the system's patterns, not the whole language, and get an expert to review your first few changes."

## Example answer: AI engineer

*Made-up example to adapt.*

> **Situation.** "I was a backend engineer when our company decided to add an AI feature: answering customer questions from their help-centre articles. Our only ML engineer went on extended leave the week the project started, and the customer demo was in five weeks. I knew how to call an API, but I'd never built retrieval-augmented generation, called RAG, which means searching for relevant documents and passing them to the model as context.
>
> **Task.** I was asked to build the first version.
>
> **Action.** I gave myself three days to learn the core ideas before writing production code. I read two practical guides on RAG and the docs for pgvector, the Postgres extension for vector search, which we chose because we already ran Postgres. From those, I wrote down the five things I needed to understand: chunking, embeddings, similarity search, prompt construction, and evaluation.
>
> Then I built the simplest possible prototype in a notebook over one customer's 300 articles, and tested it with 30 real questions from their tickets. It answered about half correctly. Looking at the failures taught me more than the reading: most failures were chunks that cut a policy in half, so I learned chunking by heading.
>
> I joined two community forums and asked specific questions when stuck, and I booked a one-hour call with an ML engineer friend at another company, who reviewed my design and told me to build the evaluation set before tuning anything else. That advice saved me a lot of time.
>
> **Result.** We showed a working version at the demo in week five, answering about 80% of the test questions correctly with sources shown. It became the base for our production feature. Looking back, that project is how I moved into AI engineering. The method I still use for new AI topics: read for two or three days, build a tiny prototype on real data, and let the failures tell me what to learn next."

## Likely follow-ups

1. **"How do you keep up with new technology generally?"** Give specific habits: a couple of engineering blogs, papers or changelogs you follow, small weekend projects, internal tech talks. Don't name 20 sources.
2. **"What did you get wrong while learning?"** Show honesty: the goroutine leak, the chunking mistake. Every real learning story has one.
3. **"How did you know you'd learned enough to ship?"** Point to tests, expert review, a staged rollout, and evaluation results.
4. **"What are you learning right now?"** Have a real, current answer, with one sentence on what you've built with it.
5. **"How would you learn our stack?"** Describe your method applied to them: architecture walkthrough, small change end to end, read tests, pair with someone.

## Practise it

1. List times you had to become productive in something new: a language, a framework, a domain (payments, GST, logistics), an inherited service.
2. Pick the one with the shortest time and the clearest delivery.
3. Write the STAR in under 350 words. Make sure your learning method is described as steps someone else could copy.
4. Include one mistake you made while learning and how you caught it.
5. Prompt for your own version: *"What did I need to learn, and by when? What did I deliberately skip? Who did I ask? What did I ship, and what mistake did a reviewer catch?"*
