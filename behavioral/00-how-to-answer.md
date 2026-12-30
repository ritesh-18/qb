# 00 · How to answer behavioural, managerial and HR questions

This guide covers the rounds where nobody asks you to write code, and where good engineers often lose offers they had already earned in the technical rounds. Read it once fully, build your story bank, then use files 01 onwards to practise individual questions.

## Why these rounds matter at SDE-2

At SDE-1 (fresher to about 2 years) interviewers mostly check that you can code and that you are pleasant to work with. At SDE-2 (roughly 2 to 5 years) the question changes to: **can we give this person a fuzzy problem and trust them to deliver it without hand-holding?** The technical rounds test whether you can. The behavioural rounds test whether you have, in the past.

That is the core idea behind every behavioural question: **past behaviour is the best predictor of future behaviour.** So the interviewer wants real stories with real details, not opinions about what you would do.

A typical SDE-2 loop at a product company in India looks like this:

| Round | Who | Length | What they decide |
|---|---|---|---|
| DSA / coding (1 to 2) | Engineers | 45 to 60 min | Can you code cleanly under time pressure |
| LLD / machine coding | Senior engineer | 60 to 90 min | Can you design classes and write working, extensible code |
| HLD / system design | Senior or staff engineer | 45 to 60 min | Can you design a service end to end |
| Hiring manager / managerial | Your future manager | 45 to 60 min | Will this person work well on my team, at this level |
| Bar raiser (Amazon) or culture round | Someone from another team | 45 to 60 min | Does this person raise the average of the company |
| HR | Recruiter or HR partner | 20 to 30 min | Logistics, motivation, salary, notice period, red flags |

## How the rounds differ

### Hiring manager (managerial) round

The person you would report to. They are asking themselves: "Would I want this person on my team next Monday?"

- **Mix of technical and behavioural.** Expect 15 to 20 minutes on your current project (architecture, your role, trade-offs), then 3 to 5 behavioural questions.
- **Level calibration.** They check whether your stories show SDE-2 scope: owning a feature end to end, handling ambiguity, helping juniors, talking to product managers.
- **Team fit.** They may describe their team's problems and ask how you would approach them.
- **Tip:** prepare a crisp 2-minute version of your current project with one diagram you could draw on a whiteboard.

### Bar raiser round (Amazon) and culture rounds elsewhere

At Amazon, the bar raiser is a trained interviewer from a different team who has veto power. Other companies have similar rounds under names like "culture fit", "values" or "leadership".

- **Deep, slow digging.** They may spend 15 minutes on a single story, asking "why?" and "what exactly did you do?" five times.
- **They look for specifics** that only someone who lived the story would know: the error message, the number of users affected, what your manager said.
- **They test consistency.** If a number changes between your first telling and a follow-up, they notice.
- **Tip:** fewer stories told deeply beat many stories told thinly. Know every story at three levels of detail.

### Behavioural round with an engineer

Sometimes an engineer adds 10 to 15 minutes of behavioural questions at the end of a coding round. These are shorter. Give a tight 90-second answer and let them dig.

### HR round

Usually the shortest and the most underestimated.

- **Motivation:** why are you leaving, why us, where do you see yourself.
- **Logistics:** notice period, location, relocation, joining date.
- **Money:** current compensation, expectations, other offers.
- **Red-flag screening:** frequent job switches, gaps, negativity about past employers.
- **Tip:** HR can't usually pass you on technical merit, but they can block you for a careless answer about your current company or salary.

## The STAR method

STAR is a structure for telling a work story so that a stranger can follow it and judge it.

| Part | What it covers | Share of time | Typical length |
|---|---|---|---|
| **S**ituation | Where you were, what the system or team was, why it mattered | ~15% | 15 to 20 seconds |
| **T**ask | What you specifically were responsible for, and the constraint (deadline, scale, risk) | ~10% | 10 to 15 seconds |
| **A**ction | What *you* did, step by step, with the reasoning behind each choice | ~55% | 60 to 70 seconds |
| **R**esult | What changed, with numbers, and what you learned | ~20% | 20 to 30 seconds |

Total: about 2 minutes. Then stop and let them ask follow-ups.

### The most common STAR mistakes

1. **Situation takes 90 seconds.** The interviewer doesn't need the company's history. Two or three sentences of context is enough.
2. **Action is vague.** "We worked hard and fixed it" tells them nothing. Say what you did: "I added a trace ID to every log line, which showed the duplicate request came from the retry in the payment SDK."
3. **No result, or no number.** Even a modest number helps: "p99 latency went from 1.8 seconds to 400 milliseconds", "we cut on-call pages from about 12 a week to 3."
4. **No reflection.** Add one sentence on what you learned or what you would do differently. This is what separates SDE-2 answers from SDE-1 answers.

### STAR+L: add a learning

Many interviewers (especially for failure and conflict questions) want an explicit **L**earning at the end: "What I took from this is ... and since then I ..." The second half matters most. A learning you have acted on since is far more convincing than one you only thought about.

## The "I vs we" rule

Interviewers are hiring *you*, not your team. If every sentence starts with "we", they can't tell what you did.

- Use **"we"** for the team's context and shared outcomes: "We were migrating the order service to Kafka."
- Use **"I"** for your decisions and actions: "I wrote the design doc, I proposed the outbox pattern, I paired with the junior engineer on the consumer."
- Be honest about the split. Saying "my teammate built the consumer; I built the producer and the reconciliation job" sounds more senior than claiming everything.

A quick test: read your answer aloud and count the "I" sentences in the Action part. If there are fewer than four, rewrite it.

## How much detail to give

Think of every story at three zoom levels:

| Level | Length | When to use |
|---|---|---|
| Headline | 1 sentence | When listing examples, or in "tell me about yourself" |
| Standard STAR | About 2 minutes | The default answer to any behavioural question |
| Deep dive | 10 to 15 minutes | When a bar raiser or manager keeps digging |

Start at the standard level. Watch the interviewer. If they are writing and nodding, continue. If they look lost, simplify. If they interrupt with a question, answer it directly, then pause. Never go to the deep-dive level unprompted.

**Technical depth:** in a hiring manager round you can mention specific tech (Redis, Kafka, Postgres row locks). In an HR round, translate: "a caching layer that made the checkout page about four times faster."

## Building a story bank

You don't need 40 stories for 40 questions. You need **6 to 8 strong, flexible stories** that each answer several questions. Each one should be real, recent (last 2 to 3 years), and something you can describe deeply.

### Step 1: list your raw material

Spend 30 minutes writing down, without filtering:

- Projects you shipped, and the hardest part of each
- Incidents and outages you were part of
- Bugs that took more than a day
- Times you disagreed with someone
- Times something went wrong because of you
- Times you helped someone, or someone helped you
- Feedback you received in reviews
- Things you changed that nobody asked you to change

### Step 2: pick 6 to 8 stories that cover different competencies

A good bank has variety: at least one failure, one conflict, one with a customer impact, one where you led without authority, and one technical deep dive.

### Step 3: write each story in STAR form

Write it out, around 250 to 350 words. Note the numbers. Note who else was involved. Note what you would do differently.

### Step 4: map stories to questions

Here is an example bank for a backend SDE-2 with 3 years of experience. Replace the stories with your own.

| # | Story (one-line headline) | Main competencies |
|---|---|---|
| A | Led the migration of the payments reconciliation job from a nightly cron to an event-driven pipeline | Complex project, ownership, trade-offs, cross-team work |
| B | Handled a Diwali-sale outage where the order service ran out of database connections | Production incident, pressure, customer impact |
| C | Found a race condition causing duplicate refunds, after two weeks of intermittent reports | Hardest bug, persistence, quality |
| D | Shipped a feature late because I underestimated a third-party integration | Missed deadline, failure, learning |
| E | Disagreed with my manager about rewriting a service versus refactoring it | Disagreement, influence, data-driven argument |
| F | Pushed back on a PM's request to show "real-time" stock counts on every product page | Pushing back, stakeholder management, saying no |
| G | Mentored a new joiner through their first on-call rotation | Mentoring, team process, leadership |
| H | Learned Go in three weeks to take over an orphaned service | Learning fast, ownership beyond role |

And the mapping of questions in this track to stories:

| Question | First choice | Backup |
|---|---|---|
| 01 Tell me about yourself | Headlines of A, B, G | |
| 02 Why leaving | (motivation, no story needed) | |
| 03 Why this company | (research, no story needed) | |
| 04 Most complex project | A | C |
| 05 Proudest achievement | A | G |
| 06 Ownership beyond role | H | B |
| 07 Tight deadline | B | A |
| 08 Missed deadline | D | |
| 09 Production incident | B | C |
| 10 Hardest bug | C | |
| 11 Biggest failure | D | |
| 12 Mistake that affected others | D | C |
| 13 Critical feedback | G (feedback on delegation) | D |
| 14 Learn something fast | H | |
| 15 Disagree with manager | E | |
| 16 Conflict with teammate | E (variant) | A |
| 17 Difficult stakeholder | F | |
| 18 Another team blocked you | A | |
| 19 Pushed back on requirement | F | |
| 20 Unclear requirements | A | F |
| 21 Hard technical trade-off | A | E |
| 22 Decision without data | B | E |
| 23 Simplified something | A | |
| 24 Technical debt | E | A |
| 25 Customer obsession | C | B |
| 26 Raised the quality bar | C | G |
| 27 Said no | F | |
| 28 Mentored someone | G | |
| 29 Influence without authority | A | E |
| 30 Improved team process | G | B |
| 31 Code review disagreement | G (variant) | E |
| 32 to 34 AI-specific | Build an AI story (see below) | |
| 35 to 40 Managerial and HR | Mostly opinion, backed by headlines | |

If you are interviewing for an **AI engineer** role, add two AI stories: one about shipping an LLM feature (with evaluation), and one about an AI feature that failed or behaved unexpectedly in production.

### Step 5: don't reuse a story in the same round

If you used story A for "most complex project", use the backup for "unclear requirements" in the same interview. Across different rounds, reuse is fine, but interviewers do compare notes, so tell it consistently.

## Amazon leadership principles mapping

Many Indian product companies (not only Amazon) borrow from Amazon's 16 leadership principles (LPs). Knowing them helps you understand what a question is really probing.

| Leadership principle | What it means in plain words | Questions in this track |
|---|---|---|
| Customer Obsession | Start from what the user needs, work backwards | 17, 19, 25 |
| Ownership | Act for the long term; "that's not my job" isn't in your vocabulary | 06, 09, 24 |
| Invent and Simplify | Find simpler ways; don't add complexity for its own sake | 04, 23 |
| Are Right, A Lot | Good judgement; seek other views to disprove your own | 15, 21, 22 |
| Learn and Be Curious | Keep learning, explore new areas | 13, 14 |
| Hire and Develop the Best | Raise others' skills, coach | 28 |
| Insist on the Highest Standards | Keep raising the bar on quality | 10, 26 |
| Think Big | Bold direction that inspires | 05, 36 |
| Bias for Action | Speed matters; many decisions are reversible | 07, 22 |
| Frugality | Do more with less | 07, 23 |
| Earn Trust | Listen, be candid, admit mistakes | 11, 12, 13, 16 |
| Dive Deep | Know the details; metrics and anecdotes differ, dig in | 04, 09, 10 |
| Have Backbone; Disagree and Commit | Challenge decisions respectfully, then commit fully | 15, 19, 27, 31 |
| Deliver Results | Focus on the key inputs and deliver with quality and on time | 07, 08, 18 |
| Strive to be Earth's Best Employer | Create a safe, growing environment for others | 28, 30 |
| Success and Scale Bring Broad Responsibility | Think about the wider effects of your work | 12, 33 |

At Amazon, each interviewer is assigned 2 or 3 LPs to probe. If you hear two questions in a row about disagreement, the interviewer owns "Have Backbone".

## What interviewers write down

After the round, interviewers write notes in a template. Knowing roughly what goes in it helps you give them material.

- **Scope:** individual task, feature, project, or multi-team effort? SDE-2 should show at least feature and project scope.
- **Complexity:** was the problem actually hard, or just long?
- **Independence:** did the candidate drive it, or follow instructions?
- **Influence:** did they change anyone's mind, or help others?
- **Self-awareness:** can they name their own mistakes and gaps?
- **Evidence:** numbers, names of systems, specific decisions.

## Red flags that sink candidates

| Red flag | What it sounds like | Fix |
|---|---|---|
| Blaming others | "The PM gave bad requirements", "QA missed it" | Describe what *you* could have done differently |
| No failures | "I can't think of a time I failed" | Everyone has failures. Pick a real, moderate one |
| All "we" | "We decided, we built, we shipped" | Separate your actions from the team's |
| Hypotheticals | "I would talk to the stakeholder..." | Answer with a past example. Say "In my last project, I did..." |
| Fake or polished stories | Perfect outcome, no friction, vague details | Include the messy parts; they make it believable |
| Badmouthing employers | "My company is terrible at engineering" | Talk about what you want next, not what you hate |
| Rambling | 5 minutes on Situation | Practise with a timer |
| Arrogance | "I was the only one who understood the system" | Credit others; show respect for different views |
| Defensive about feedback | "The feedback wasn't really fair" | Accept it, show what you changed |

## Handling questions you have no story for

It happens. Maybe you've never mentored anyone formally, or never had a real conflict.

1. **Take a moment.** "Let me think about the best example for a second" is completely fine. Ten seconds of silence is better than a weak story.
2. **Widen the frame.** No formal mentoring? You probably helped an intern set up their environment, or explained the codebase to a new joiner. Small but real beats big but invented.
3. **Use a non-work example carefully.** A college project or open-source contribution works if it genuinely fits. Say where it's from.
4. **Be honest and show the thinking.** "I haven't had a serious conflict with a teammate. The closest was a disagreement in code review about error handling. Here's what happened." Then tell it.
5. **Don't invent.** A bar raiser will dig, and invented stories collapse under the third "why". The example answers in this track are made-up examples to *adapt to your own experience*, not to recite.

## Answering the opinion questions

Some questions (weaknesses, five years, salary, why us) aren't STAR questions. For these:

- **Be specific.** "I want to grow into a senior role" is generic. "I want to own a service end to end, including its on-call and roadmap, within 18 months" is specific.
- **Back opinions with a one-line example.** "I prioritise by customer impact. Last quarter, for example, I moved a refund bug ahead of a feature because it affected about 200 orders a day."
- **Keep it short.** 60 to 90 seconds.

## Body language and delivery (video calls included)

- Look at the camera when you speak, not at your own video.
- Keep notes of your story headlines nearby, but don't read from them.
- Pause after the Result. Silence is fine; it invites follow-ups.
- If you're interrupted, stop immediately and answer the new question.
- If you're asked something you don't understand, ask: "Do you mean a time I disagreed on a technical decision, or on priorities?"

## A one-week preparation plan

| Day | Task | Time |
|---|---|---|
| 1 | Brainstorm raw material (Step 1 above) | 45 min |
| 2 | Pick 6 to 8 stories, write each in STAR form | 90 min |
| 3 | Fill in the mapping table for all 40 questions | 45 min |
| 4 | Record yourself answering 10 questions; watch the recording | 60 min |
| 5 | Trim stories to 2 minutes; add numbers and learnings | 60 min |
| 6 | Mock interview with a friend who asks follow-ups | 60 min |
| 7 | Prepare "why us", salary, and your questions for them | 45 min |

## How to use the files in this track

Each file from 01 onwards has:

1. What the question is really testing, and which leadership principles it maps to
2. What a strong answer shows, and the red flags
3. A fill-in-the-blank STAR template with timings
4. Two example answers, one for a backend SDE-2 and one for an AI engineer. **These are made-up examples.** Use them to see the shape and level of detail, then replace every detail with your own.
5. Likely follow-up questions and how to handle them
6. A practice routine

## Practise it

1. Write down your 6 to 8 stories today, each as a one-line headline, and fill in your own version of the mapping table.
2. Pick the three questions you dread most from the list. Write a STAR answer for each in under 300 words.
3. Record yourself answering them with a 2-minute timer. Watch the recording and count: how many seconds on Situation, how many "I" sentences in Action, and is there a number in the Result?
4. Ask a friend to play bar raiser: they must ask "why?" or "what exactly did you do?" at least three times per story. If any story falls apart, replace it.
5. Repeat the recording a week before the interview, and again the day before.
