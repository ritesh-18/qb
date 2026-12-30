# 27 · Estimation: how many petrol pumps in Bangalore? (guesstimate method)

## The puzzle

"Estimate the number of petrol pumps in Bangalore."

You have no internet and no data. You have 10 to 15 minutes, a whiteboard, and your own common sense. The interviewer doesn't care about the exact number. They care about how you get there.

This kind of question is called a **Fermi problem** or a **guesstimate**, after the physicist Enrico Fermi, who was known for making good rough estimates from very little data.

## Hints

<details><summary>Hint 1</summary>

Pumps exist to meet demand. Start from demand: how many vehicles, and how often they fill up.

</details>

<details><summary>Hint 2</summary>

Then estimate supply: how many fills can one pump handle in a day?

</details>

<details><summary>Hint 3</summary>

Divide demand by supply per pump. Then sanity-check from a different angle (for example, litres per day).

</details>

## Solution

<details><summary>Show the solution</summary>

**Every number below is an assumption I'm making for the estimate, not a real statistic.** In the interview, say each one out loud and invite the interviewer to correct it.

**Answer: somewhere around 800 to 1,200 pumps, with about 1,000 as a central estimate.** The method matters far more than the final number.

### Step 1. Structure

Number of pumps = (fills needed per day in the city) ÷ (fills one pump can do per day)

```mermaid
flowchart LR
  A[Vehicles in city] --> B[Split by type]
  B --> C[Fills per vehicle per month]
  C --> D[Total fills per day]
  E[Nozzles per pump] --> F[Fills per pump per day]
  G[Hours open, utilisation] --> F
  D --> H[Pumps = D / F]
  F --> H
```

### Step 2. Demand

**Assumption:** about 1 crore (10 million) petrol and diesel vehicles in the city. Split:

| Type | Vehicles (assumed) | Fills per month (assumed) | Fills per day |
| --- | --- | --- | --- |
| Two-wheelers | 70 lakh | 4 (once a week) | 70 lakh × 4 ÷ 30 ≈ 9.3 lakh |
| Cars | 20 lakh | 3 (every 10 days) | 20 lakh × 3 ÷ 30 = 2 lakh |
| Others (autos, cabs, buses, trucks) | 10 lakh | 8 | 10 lakh × 8 ÷ 30 ≈ 2.7 lakh |
| **Total** | 1 crore | | **≈ 14 lakh fills per day** |

(Some autos and buses run on CNG or are electric. I've kept "others" rough to allow for that.)

### Step 3. Supply per pump

**Assumptions:**

- A typical pump has 8 nozzles.
- One fill takes about 3 minutes including payment, so a nozzle can do 20 fills an hour when busy.
- Open about 18 hours a day.
- Average utilisation of 60% (busy mornings and evenings, quiet afternoons and nights).

Fills per pump per day = 8 × 20 × 18 × 0.6 = **1,728**, call it about 1,700.

### Step 4. Divide

Pumps ≈ 14,00,000 ÷ 1,728 ≈ **810**.

### Step 5. Sanity check from a different angle: litres

| Type | Litres per fill (assumed) | Litres per day |
| --- | --- | --- |
| Two-wheelers | 4 | 9.3 lakh × 4 ≈ 37 lakh |
| Cars | 30 | 2 lakh × 30 = 60 lakh |
| Others | 30 | 2.7 lakh × 30 ≈ 80 lakh |
| **Total** | | **≈ 1.77 crore litres per day** |

If a typical pump sells about 15,000 litres a day (assumption), that's 1.77 crore ÷ 15,000 ≈ **1,180 pumps**.

Two independent routes give about 800 and about 1,200. So I'd say **around 1,000, likely between 800 and 1,200**.

I checked all the arithmetic in this file with a script: 14 lakh fills per day, 1,728 fills per pump, about 810 pumps, about 1.77 crore litres per day, about 1,180 pumps.

### Step 6. What would change the answer most

- **Utilisation.** If pumps are only 30% busy on average, the answer doubles.
- **Two-wheeler fill frequency.** These are the biggest group by count.
- **City boundary.** Does "Bangalore" include the outskirts and highways? Highway pumps serve trucks passing through, not city vehicles.

</details>

## Why it's asked, and what they look for

Guesstimates are common in product, consulting and some engineering interviews, and the same skill powers back-of-the-envelope estimates in system design ("how many QPS?", "how much storage?").

They look for:

- **Structure first.** Writing the formula before plugging in numbers.
- **Stated assumptions.** Every number is called an assumption, with a quick reason.
- **Clean arithmetic.** Round to easy numbers. Use lakh and crore or millions consistently.
- **A sanity check.** Estimating a second way, or comparing to something you know.
- **Sensitivity.** Knowing which assumption moves the answer most.

What they don't look for: the "right" number. A well-reasoned 1,000 and a well-reasoned 2,000 can both get full marks.

## How to talk through it in the interview

1. **Clarify scope.** "Bangalore city limits, or the metro area? Do CNG stations count?"
2. **Pick an approach.** "I'll go demand-side: vehicles and how often they fill, divided by what one pump can handle."
3. **Write the formula** on the board.
4. **Segment.** Two-wheelers, cars, others. Segmenting makes each guess easier to defend.
5. **Compute** with rounded numbers. Say "roughly" freely.
6. **Sanity check** with litres, or by thinking "how many pumps do I pass on a 10 km drive?" and scaling by area.
7. **Give a range** and name the biggest uncertainty.

Speak the whole time. Silent calculation for two minutes loses the interviewer.

## Variants

1. **How many ATMs in your city?** Demand side: adults × withdrawals per month ÷ withdrawals one ATM can do per day. Supply side: ATMs per bank branch × branches. Same structure.

2. **How many Swiggy or Zomato delivery partners are active in Bangalore at 8 pm?** Orders per hour at peak (households × share ordering × orders per evening ÷ hours) × time per delivery ÷ 60 minutes. Label everything as an assumption.

3. **How much storage does WhatsApp need per day for text messages in India?** Users × messages per user per day × bytes per message. This is exactly the estimation step in an HLD interview.

## Practise it

- Redo this estimate from scratch in 12 minutes with a timer, saying every step aloud.
- Try the supply-side approach: area of the city in km² and how many pumps per km² you see. Compare it to your demand estimate.
- Pick one variant and do it with a friend acting as the interviewer, who challenges two of your assumptions.
