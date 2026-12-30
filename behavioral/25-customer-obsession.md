# 25 · Tell me about a time you went out of your way for a customer

## What they're really asking

Do you care about the people who use what you build, and do you act on it? For engineers, "customer" can mean an end user, a merchant, an internal team that calls your API, or the support team. They want to see that you start from the customer's problem and work backwards, and that you did more than the ticket asked.

**Amazon leadership principles:** Customer Obsession (the first and most important one at Amazon); Ownership; Dive Deep; Earn Trust.

## What a strong answer shows

- You understood the customer's real problem, not just the request as written.
- You did something beyond your normal duty: talked to users, read support tickets, fixed a root cause, followed up.
- You balanced the customer's need with engineering sense. Going out of your way does not mean shipping a risky hack.
- The outcome improved something for the customer in a measurable way.
- Bonus: you fixed it for all customers, not just the one who complained.

## Red flags

- The "customer" never appears in the story; it's only about code.
- You bypassed process or security to please someone ("I gave them direct DB access").
- A heroic all-nighter as the only action, with no lasting fix.
- You can't say who the customer was or what they actually needed.
- Disrespect for customers ("they didn't know how to use it").

## STAR template

**Situation (20 seconds).** "Our customer \_\_\_ (who) was facing \_\_\_. It mattered because \_\_\_."

**Task (10 seconds).** "My normal job was \_\_\_. This was outside that because \_\_\_."

**Action (60 to 70 seconds).**
- "I found the real problem by \_\_\_ (calling them, reading tickets, logs)."
- "It turned out \_\_\_."
- "I \_\_\_ (fix), and also \_\_\_ (extra step beyond the ask)."
- "I closed the loop by \_\_\_."

**Result (20 seconds).** "For the customer: \_\_\_. For others: \_\_\_. What I learned: \_\_\_."

About 2 minutes in total.

## Example answer: backend SDE-2

*Made-up example. Adapt the details to your own work.*

**Situation.** "I work on the merchant platform of a payments company. Small merchants, mostly kirana stores, use our app to see daily settlements. Support had a recurring ticket: merchants said their settlement amount was 'wrong'. Support kept replying with a standard message explaining fees, and closing the ticket. It was about 40 tickets a week."

**Task.** "This wasn't my area. I work on the settlement backend, and the tickets went to support. But I saw the ticket count in a weekly dashboard and it bothered me that we were closing the same complaint every week."

**Action.** "I asked the support lead if I could listen in on a few calls. On the third call, a merchant in Pune explained it clearly: he had received ₹12,400 in UPI payments on his sound box, but the app showed a settlement of ₹11,950, and he could not tell which payments were missing. Nothing was actually wrong. The difference was a refund from the previous day being adjusted, plus a small fee on credit-card-on-UPI payments. But our app only showed one total number, so it looked like we were taking his money.

I wrote a one-page note to my manager and the product manager suggesting a breakdown view: gross received, minus refunds adjusted, minus fees, equals settled, with each line tappable. The backend already had all this data; it just wasn't exposed. I built the API in about four days, and worked with the app team, who added the screen in their next release. I also wrote the help text in simple Hindi and English with the support lead.

After launch, I called back two of the merchants who had raised tickets, with the support lead, to check if the new screen made sense. One said the word 'adjustment' confused him, so we changed it to 'refund from earlier'."

**Result.** "Settlement-related tickets fell from about 40 a week to under 10 within a month. Support told us they saved several hours a week. What I learned is to treat a repeated ticket as a product bug, even when the system is technically correct."

## Example answer: AI engineer

*Made-up example. Adapt the details to your own work.*

**Situation.** "I built an AI tool that summarised long customer calls for a bank's collections team. Agents used it to see a quick summary before calling a customer again. One team lead in the Chennai office told us her team had stopped using it."

**Task.** "Adoption was the metric I was measured on, but more than that, a team had tried the tool and found it not useful. I wanted to know why."

**Action.** "I asked to sit with her team for a morning, which was not part of my usual work. I saw the problem in an hour. Many of their calls switched between Tamil and English. Our speech-to-text was set to English only, so Tamil parts came out as garbage, and the summary simply left out the most important part: what the customer had promised to pay and when.

I did two things. Short term, I added a clear warning on summaries where the transcript confidence was low, so agents knew not to trust them. That shipped in two days. Longer term, I tested two speech models that supported code-mixed Tamil-English on 40 recorded calls, with the team lead checking the outputs. One did noticeably better. I also changed the summary prompt to always pull out three fields: promised amount, promised date, and reason for delay, and to write 'not mentioned' if missing, rather than guessing."

**Result.** "After the switch, the Chennai team's weekly usage went from almost zero to about 70 percent of calls. The three-field format turned out to help every team, and summary usage overall went up by around 20 percent. I learned that sitting next to users for one morning told me more than weeks of dashboards."

## Likely follow-ups

1. **"Who is your customer as a backend engineer?"** Mention end users, plus internal customers: other teams calling your APIs, support, operations.
2. **"How did you balance this with your planned work?"** Say how you made time: a small scope, a conversation with your manager, or doing the investigation in slack time.
3. **"What if the customer asks for something bad for them or for the business?"** Explain that you'd understand the real need and offer a better way, not just say yes.
4. **"How do you stay close to customers normally?"** Reading support tickets, product analytics, joining user calls, dogfooding (using your own product).
5. **"Tell me about a time you disappointed a customer."** Have a short honest story with what you changed afterwards.

## Practise it

1. Think of the "customers" of your work, including internal ones. Pick a moment where you did more than the ticket asked.
2. Make sure the customer's voice appears in your story: something they said or did.
3. Add the "fixed it for everyone" part if you have it.
4. Write your own version using the template and rehearse it in 2 minutes.
