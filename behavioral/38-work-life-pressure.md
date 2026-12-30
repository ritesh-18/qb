# 38 · How do you handle pressure and long hours?

## What they're really asking

They want to know if you stay effective and calm when things get hard, such as incidents, launches and deadlines, and whether you can keep a sustainable pace. Some companies also use this question to check if you'll accept a demanding culture. A good answer shows you can handle pressure when it comes, without pretending that working all night every week is normal or healthy.

**Amazon leadership principles:** Deliver Results; Ownership; Earn Trust; Strive to be Earth's Best Employer (sustainable work).

## What a strong answer shows

- A concrete example of high pressure where you stayed calm and did good work.
- Specific habits you use under pressure: breaking work down, communicating early, asking for help, focusing on the most important part.
- An honest view: occasional crunch is part of the job, but repeated crunch is a sign of a planning problem worth fixing.
- That you protect your health in ways that keep you effective over months.
- No complaining about past employers.

## Red flags

- "I love working 16 hours a day." Sounds unsustainable and can signal poor planning.
- "I don't work after 6 pm, ever." Might be fair for you, but sounds rigid for incident-heavy roles. Be honest about limits in a balanced way.
- Stories where pressure made you cut corners, like skipping tests or deploying without review.
- No method, just "I manage."
- Talking about burnout in a way that sounds unresolved and current.

## A short approach you can adapt (about 25 seconds)

"Under pressure, I slow down for a few minutes to plan, because rushing usually makes it worse. I break the work into the smallest pieces, decide what really has to be done now, and tell people early about risks. I'm fine putting in extra hours for a launch or an incident; that comes with the job. But if crunch keeps happening, I treat it as a problem to fix, usually by raising it in a retro with data. Outside work, I protect sleep and some exercise, because that's what lets me stay sharp in the busy weeks."

## STAR template (for the example)

**Situation (20 seconds).** "During \_\_\_, we faced \_\_\_ (deadline, incident) with \_\_\_ (stakes)."

**Task (10 seconds).** "My part was \_\_\_."

**Action (60 seconds).**
- "First I \_\_\_ (planned, split the work, cut scope)."
- "I communicated \_\_\_ to \_\_\_."
- "When \_\_\_ went wrong, I \_\_\_ (stayed calm, asked for help)."
- "I kept quality by \_\_\_ (still ran tests, peer review)."

**Result (20 seconds).** "We \_\_\_. Afterwards, I \_\_\_ (proposed a fix so it doesn't happen again, took time off)."

About 2 minutes including the approach.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "Last year, about ten days before our app's big festive sale, load testing showed our cart service failed at about three times normal traffic, while we expected five times on sale day. If cart failed, users couldn't buy anything."

**Task.** "I was one of two engineers on the cart service, and I owned the performance fixes."

**Action.** "The first evening, I felt the urge to start changing code immediately. Instead, I spent an hour with the profiling data and wrote a short list of suspects, ranked by likely impact. The top two were a database query that ran on every cart update and a lock on the cart row that made concurrent updates wait.

I shared the list and a plan with my manager and the other engineer the next morning: fix the query first, then the locking, load test after each change. I also said plainly that we might need to cut the 'save for later' feature on sale day if we ran out of time, so it wasn't a surprise later.

The query fix, adding an index and removing an unnecessary join, got us to about four times traffic. The locking change was harder. My first attempt caused a bug where two quick updates lost one item. I caught it with a concurrency test I'd written that day, so it never shipped. I asked a senior engineer from another team, who had worked on inventory locking, for 30 minutes of advice, and we moved to optimistic locking with a version number, retrying on conflict.

I did work a few late nights that week, but I made sure the other engineer and I didn't both stay late on the same night, so one of us was always fresh for the morning load test."

**Result.** "We reached about six times traffic in the final load test. On sale day, cart handled peak traffic with p99 latency under 250 ms and no outages. Afterwards, I took two days off, and in the retro I suggested we run load tests a month before sales instead of two weeks. The team adopted that, and the next sale prep was much calmer."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "Three days before we were due to launch an AI assistant to a large bank customer, their security team ran a review and found that, with certain prompts, our assistant would reveal parts of its system instructions and could be tricked into ignoring them. This is called prompt injection. The launch date was in a signed contract."

**Task.** "I was the lead AI engineer on the project. I had to fix it or recommend a delay, and either way give the account team an answer quickly."

**Action.** "I first asked the bank's security team for every prompt they'd used, about 40. I ran all of them against our system and grouped them: some tried to reveal instructions, some tried to make the assistant answer off-topic questions, and a few tried to get other customers' data. That last group mattered most, so I checked it first. Our retrieval was already filtered by customer ID at the database level, so those attacks failed. That calmed everyone down and I told the account team straight away.

For the rest, I added three layers: an input check that flagged likely injection attempts, a restructured prompt that clearly separated our instructions from user content, and an output check that blocked responses containing parts of the system prompt. I built a test suite from their 40 prompts plus about 60 more variations I wrote, and ran it after each change.

I gave the account manager a daily update with the pass rate, so they could manage the client without guessing."

**Result.** "By the second day, 97 of 100 test prompts were handled safely. The remaining three produced off-topic but harmless answers. We shared the full results with the bank's security team, and they approved launch with one follow-up item. We launched on time. I worked long days that week, and I said in the retro that security review should happen two weeks before launch, not three days. That's now in our launch checklist."

## Likely follow-ups

1. **"How many hours do you usually work?"** Be honest and balanced: normal hours most weeks, more during launches or incidents.
2. **"How do you deal with stress outside work?"** A short, genuine answer: exercise, sleep, family time. No need for detail.
3. **"What if crunch happened every month here?"** Say you'd raise it with data and help fix planning, because it isn't sustainable for anyone.
4. **"Tell me about a time pressure got to you."** Be honest about a time you made a mistake under pressure, and what you changed.
5. **"How do you support teammates under pressure?"** Splitting work, covering for each other, staggering late nights, calling out when someone needs a break.

## Practise it

1. Write your 25-second approach in your own words. Make it honest about your actual limits.
2. Pick a high-pressure moment where you stayed effective. Note one thing you did that kept you calm and one thing you did afterwards to prevent a repeat.
3. Make sure your story doesn't include cutting corners on quality.
4. Write your own version with the template and rehearse the full answer in under 2.5 minutes.
