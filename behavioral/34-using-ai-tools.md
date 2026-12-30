# 34 · How do you use AI coding tools, and how do you check their output?

## What they're really asking

Most companies now expect engineers to use AI coding assistants like Copilot, Cursor or Claude Code. Some interviews even include a round where you use AI to fix bugs. They want to know two things: that you get real speed from these tools, and that you stay responsible for what you ship. An engineer who pastes AI output without reading it is a risk. An engineer who refuses to use the tools may be slow.

This is partly an opinion question, so give a short approach first, then a concrete example.

**Amazon leadership principles:** Learn and Be Curious; Insist on the Highest Standards; Ownership; Bias for Action.

## What a strong answer shows

- You use AI tools for specific tasks where they help, and you can name them.
- You know where they tend to fail: made-up APIs, outdated library versions, subtle logic bugs, security issues, tests that only test the happy path, confident wrong explanations.
- You verify with the same tools you'd use for human code: reading it, running tests, type checks, small experiments, reading the docs.
- You give the tool good context: relevant files, the error, constraints.
- You never send secrets or confidential code to tools your company hasn't approved.
- You have an example where the tool was wrong and you caught it.

## Red flags

- "I don't trust AI, I write everything myself." Sounds out of date.
- "I use it for everything and it's always right." Sounds careless.
- No mention of tests or review.
- Pasting production data or API keys into a public chatbot.
- Unable to explain code you shipped because the AI wrote it.

## A short approach you can adapt (about 30 seconds)

"I use AI tools a lot, but I treat the output like code from a fast new teammate: helpful, often right, and never merged without review. I use them most for boilerplate, writing tests, exploring an unfamiliar codebase, and first drafts of scripts or SQL. I'm careful with anything involving security, concurrency, money or data migrations. To check output, I read every line, run the tests, ask the tool to explain parts I'm unsure of, and check library APIs against the official docs, because tools sometimes make up functions. I only use tools my company has approved for our code."

## Where AI tools help and where to be careful

| Usually helpful | Check extra carefully |
|---|---|
| Boilerplate (DTOs, API clients, config) | Security: auth, input validation, SQL building |
| First drafts of unit tests | Concurrency, locking, retries |
| Explaining unfamiliar code | Money, rounding, time zones (IST vs UTC) |
| Regex, SQL, shell one-liners | Database migrations and deletes |
| Refactoring with tests already in place | Library versions and APIs that may not exist |
| Reading stack traces and suggesting causes | Performance claims without a benchmark |

## STAR template (for the example)

**Situation (20 seconds).** "I was working on \_\_\_ and used \_\_\_ (tool) to \_\_\_."

**Task (10 seconds).** "The output needed to \_\_\_."

**Action (60 seconds).**
- "The tool produced \_\_\_. It looked right, but \_\_\_ made me check."
- "I verified by \_\_\_ (test, docs, experiment)."
- "I found \_\_\_ was wrong / risky."
- "I fixed it by \_\_\_, and changed how I use the tool: \_\_\_."

**Result (20 seconds).** "The outcome: \_\_\_. Time saved overall: \_\_\_."

About 2 minutes including the approach.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "I was adding a feature to our subscription billing service that calculates pro-rated charges when a user upgrades mid-month. I used our company-approved AI assistant to write the function and its tests."

**Task.** "It had to be exactly right, since it calculates money users pay."

**Action.** "The assistant produced a clean function and eight tests in about a minute, and all the tests passed. That actually made me more suspicious, because the tests were written by the same tool that wrote the code, so they could share the same wrong assumptions.

I read the function line by line. Two things stood out. It calculated days remaining using the server's local time zone, while our billing cycles were defined in IST and our servers ran in UTC. So an upgrade at 1 am IST would be counted on the previous day. And it rounded each daily amount before summing, instead of rounding once at the end, which could be off by a few paise over a month.

I wrote three extra tests myself: an upgrade at 12:30 am IST, an upgrade on the last day of a 31-day month, and a February leap-year case. Two failed. I fixed the time zone handling by converting explicitly to IST using our date library, and changed rounding to happen once, in paise, at the end. I then asked the assistant to review my fixed version and list edge cases I'd missed. It suggested a downgrade-then-upgrade on the same day, which was a fair case, so I added that test too."

**Result.** "The feature shipped with 12 tests, and we've had no billing disputes from pro-rating since. The AI saved me maybe two hours of typing, but the important part was the 40 minutes I spent checking it. Since then, for money or time logic, I write the edge-case tests myself before asking the tool for code."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I was building a streaming endpoint for our chat product, sending LLM tokens to the browser as they arrived using server-sent events. I hadn't used our backend framework's streaming API before, so I asked an AI assistant to write the handler."

**Task.** "It needed to stream reliably, and to stop the upstream LLM call when the user closed the tab, because otherwise we'd keep paying for tokens nobody would see."

**Action.** "The generated code streamed correctly in my first test. But when I checked the part that handled the user disconnecting, it called a method on the request object that I couldn't find in the framework's docs. I asked the tool where that method was documented, and it gave me a confident but wrong answer. The method had existed in an older major version and had been removed.

So I went to the official docs and found the correct way to listen for the connection closing. I passed an abort signal to the LLM client so the upstream call was cancelled. Then I tested it properly: I opened a stream, closed the tab after two seconds, and checked our LLM provider's usage logs to confirm token generation stopped. In the AI's version, it would have continued for the full answer, around 800 tokens each time."

**Result.** "The endpoint worked, and the cancellation fix saved, by my estimate, around 10 to 15 percent of token spend, since many users close or navigate away mid-answer. I now always check AI-suggested library calls against the docs for the exact version in our package.json, and I give the tool our version numbers in the prompt up front."

## Likely follow-ups

1. **"How much of your code is AI-written?"** Give an honest range and say it varies by task. Stress that you review and own all of it.
2. **"What about company code and privacy?"** Only approved tools, no secrets or customer data in prompts, follow company policy.
3. **"Do AI tools make juniors worse?"** A balanced view: they can skip learning fundamentals, so reviewers should ask juniors to explain their code.
4. **"How would you use AI to debug an unfamiliar codebase?"** Ask it to map the code paths, explain modules, suggest where a bug might be, then confirm by reading code and adding logs or tests.
5. **"Show me how you'd prompt it for this task."** Be ready to describe a good prompt: context files, the exact error, constraints, and the expected output format.

## Practise it

1. Write your 30-second approach in your own words, naming the tools you actually use.
2. Find one real case where an AI tool was wrong and you caught it. Note how you caught it.
3. Practise a live session: take a small buggy function, use an AI tool to fix it, and say your checks out loud as you go.
4. Write your own version with the template and rehearse the full answer in under 2.5 minutes.
